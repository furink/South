import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Pool, PoolClient, PoolConfig } from 'pg';
import type sql from 'mssql';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdapterRegistry } from '../src/main/adapters/adapterRegistry';
import { MssqlAdapter } from '../src/main/adapters/mssqlAdapter';
import { PostgresAdapter } from '../src/main/adapters/postgresAdapter';
import { ConnectionManager } from '../src/main/connections/connectionManager';
import { ConnectionRepository } from '../src/main/connections/connectionRepository';
import { SecretStore, type CipherBackend } from '../src/main/security/secretStore';
import type { TunnelOpener } from '../src/main/ssh/sshTunnelManager';
import { useQueryTabsStore } from '../src/renderer/stores/useQueryTabsStore';
import { computeAutocompletePopupPosition } from '../src/renderer/utils/caretPosition';
import {
  analyzeSqlAtCursor,
  buildTableColumnsCacheKey,
  extractReferencedTablesForAutocomplete,
  fuzzyScore,
  getAutocompleteResult,
  getAutocompleteSuggestions,
  type AutocompleteContextFilter,
  type AutocompleteItem,
} from '../src/renderer/utils/sqlTools';
import type { ColumnMetadata, ConnectionConfig, DatabaseAdapter } from '../src/shared/database';
import type { SouthApi } from '../src/shared/ipc';

/**
 * Helper orientado a marcador de cursor (`|`) para cenários de regressão de autocomplete.
 */
function parseCursorFixture(sqlWithMarker: string): { sql: string; cursorPos: number } {
  const cursorPos = sqlWithMarker.indexOf('|');
  if (cursorPos === -1) {
    throw new Error('Fixture de autocomplete deve conter exatamente um marcador |.');
  }
  const sql = `${sqlWithMarker.slice(0, cursorPos)}${sqlWithMarker.slice(cursorPos + 1)}`;
  return { sql, cursorPos };
}

const CLIENTES_COLUMNS: ColumnMetadata[] = [
  {
    name: 'id',
    dataType: 'integer',
    nullable: false,
    defaultValue: "nextval('clientes_id_seq')",
    isPrimaryKey: true,
    isForeignKey: false,
  },
  {
    name: 'nome',
    dataType: 'varchar(120)',
    nullable: false,
    defaultValue: null,
    isPrimaryKey: false,
    isForeignKey: false,
  },
  {
    name: 'ativo',
    dataType: 'boolean',
    nullable: false,
    defaultValue: 'true',
    isPrimaryKey: false,
    isForeignKey: false,
  },
];

const PEDIDOS_COLUMNS: ColumnMetadata[] = [
  {
    name: 'id',
    dataType: 'integer',
    nullable: false,
    defaultValue: null,
    isPrimaryKey: true,
    isForeignKey: false,
  },
  {
    name: 'cliente_id',
    dataType: 'integer',
    nullable: false,
    defaultValue: null,
    isPrimaryKey: false,
    isForeignKey: true,
    foreignKeyTarget: 'public.clientes.id',
  },
  {
    name: 'valor_total',
    dataType: 'numeric(12,2)',
    nullable: false,
    defaultValue: '0',
    isPrimaryKey: false,
    isForeignKey: false,
  },
];

const ZCB010_COLUMNS: ColumnMetadata[] = [
  {
    name: 'ZCB_FILIAL',
    dataType: 'varchar(4)',
    nullable: false,
    defaultValue: "''",
    isPrimaryKey: true,
    isForeignKey: false,
  },
  {
    name: 'ZCB_CODIGO',
    dataType: 'varchar(12)',
    nullable: false,
    defaultValue: null,
    isPrimaryKey: true,
    isForeignKey: false,
  },
  {
    name: 'ZCB_DESC',
    dataType: 'varchar(80)',
    nullable: true,
    defaultValue: null,
    isPrimaryKey: false,
    isForeignKey: false,
  },
];

const BASE_CONTEXT_ITEMS: AutocompleteItem[] = [
  { label: 'public', kind: 'schema', detail: 'Esquema', database: 'app_db', schema: 'public' },
  { label: 'dbo', kind: 'schema', detail: 'Esquema', database: 'erp_db', schema: 'dbo' },
  { label: 'financeiro', kind: 'schema', detail: 'Esquema', database: 'app_db', schema: 'financeiro' },
  { label: 'clientes', kind: 'table', detail: 'public', database: 'app_db', schema: 'public' },
  { label: 'pedidos', kind: 'table', detail: 'public', database: 'app_db', schema: 'public' },
  { label: 'vw_resumo_vendas', kind: 'view', detail: 'public', database: 'app_db', schema: 'public' },
  { label: 'lancamentos', kind: 'table', detail: 'financeiro', database: 'app_db', schema: 'financeiro' },
  { label: 'ZCB010', kind: 'table', detail: 'dbo', database: 'erp_db', schema: 'dbo' },
];

const BASE_COLUMN_CACHE: Record<string, ColumnMetadata[]> = {
  [buildTableColumnsCacheKey({
    connectionId: 'conn-pg',
    database: 'app_db',
    schema: 'public',
    table: 'clientes',
  })]: CLIENTES_COLUMNS,
  [buildTableColumnsCacheKey({
    connectionId: 'conn-pg',
    database: 'app_db',
    schema: 'public',
    table: 'pedidos',
  })]: PEDIDOS_COLUMNS,
  [buildTableColumnsCacheKey({
    connectionId: 'conn-ms',
    database: 'erp_db',
    schema: 'dbo',
    table: 'ZCB010',
  })]: ZCB010_COLUMNS,
};

const PG_CTX: AutocompleteContextFilter = {
  connectionId: 'conn-pg',
  activeDatabase: 'app_db',
  activeSchema: 'public',
  columnsByTableKey: BASE_COLUMN_CACHE,
};

const MSSQL_CTX: AutocompleteContextFilter = {
  connectionId: 'conn-ms',
  activeDatabase: 'erp_db',
  activeSchema: 'dbo',
  columnsByTableKey: BASE_COLUMN_CACHE,
};

describe('REC-016 — Autocomplete Contextual Inteligente no Editor SQL', () => {
  describe('Sugestões sensíveis à cláusula na posição exata do cursor (|)', () => {
    it('sugere palavras-chave de abertura no início de instrução sem vazar tabelas ou colunas', () => {
      const empty = parseCursorFixture('|');
      const startItems = getAutocompleteSuggestions(empty.sql, empty.cursorPos, BASE_CONTEXT_ITEMS, PG_CTX);
      expect(startItems.every((i) => i.kind === 'keyword')).toBe(true);
      expect(startItems.map((i) => i.label)).toContain('SELECT');
      expect(startItems.map((i) => i.label)).toContain('WITH');

      const partial = parseCursorFixture('sel|');
      const partialItems = getAutocompleteSuggestions(
        partial.sql,
        partial.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      expect(partialItems.map((i) => i.label)).toEqual(['SELECT']);
    });

    it('sugere funções e modificadores no SELECT sem FROM (sem despejar tabelas aleatórias)', () => {
      const fix = parseCursorFixture('SELECT |');
      const items = getAutocompleteSuggestions(fix.sql, fix.cursorPos, BASE_CONTEXT_ITEMS, PG_CTX);
      expect(items.some((i) => i.kind === 'table' || i.kind === 'view')).toBe(false);
      expect(items.map((i) => i.label)).toContain('COUNT');
      expect(items.map((i) => i.label)).toContain('COALESCE');
      expect(items.map((i) => i.label)).toContain('DISTINCT');
    });

    it('sugere colunas das tabelas em escopo em SELECT | FROM, WHERE |, GROUP BY |, ORDER BY | e SET |', () => {
      const selectWithFrom = parseCursorFixture('SELECT | FROM clientes c');
      const selectItems = getAutocompleteSuggestions(
        selectWithFrom.sql,
        selectWithFrom.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      const selectCols = selectItems.filter((i) => i.kind === 'column');
      expect(selectCols.map((i) => i.label)).toEqual(['id', 'ativo', 'nome']);
      expect(selectCols.find((i) => i.label === 'nome')?.detail).toBe('varchar(120)');
      expect(selectItems.some((i) => i.kind === 'table')).toBe(false);

      const whereFix = parseCursorFixture('SELECT * FROM clientes WHERE |');
      const whereItems = getAutocompleteSuggestions(
        whereFix.sql,
        whereFix.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      expect(whereItems.filter((i) => i.kind === 'column').map((i) => i.label)).toContain('ativo');

      const orderFix = parseCursorFixture('SELECT * FROM clientes ORDER BY |');
      const orderItems = getAutocompleteSuggestions(
        orderFix.sql,
        orderFix.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      expect(orderItems.filter((i) => i.kind === 'column').map((i) => i.label)).toContain('nome');
      expect(orderItems.map((i) => i.label)).toContain('DESC');

      const setFix = parseCursorFixture('UPDATE clientes SET |');
      const setItems = getAutocompleteSuggestions(
        setFix.sql,
        setFix.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      expect(setItems.filter((i) => i.kind === 'column').map((i) => i.label)).toContain('nome');
    });

    it('sugere exclusivamente tabelas, views e esquemas em FROM |, JOIN |, UPDATE | e INSERT INTO |', () => {
      const fixtures = [
        'SELECT * FROM |',
        'SELECT * FROM clientes c INNER JOIN |',
        'UPDATE |',
        'INSERT INTO |',
      ];

      for (const raw of fixtures) {
        const { sql, cursorPos } = parseCursorFixture(raw);
        const items = getAutocompleteSuggestions(sql, cursorPos, BASE_CONTEXT_ITEMS, PG_CTX);
        expect(items.some((i) => i.kind === 'column'), `Não esperava colunas em: ${raw}`).toBe(false);
        expect(items.map((i) => i.label), `Esperava tabela clientes em: ${raw}`).toContain('clientes');
      }
    });
  });

  describe('Resolução de aliases (<alias>.), metadados de coluna, CTEs e condição ON por FK', () => {
    it('resolve <alias>. e <tabela>. exibindo apenas colunas daquele objeto com tipo e replaceStart exato', () => {
      const aliasDot = parseCursorFixture(
        'SELECT p.| FROM clientes c INNER JOIN pedidos p ON p.cliente_id = c.id',
      );
      const res = getAutocompleteResult(aliasDot.sql, aliasDot.cursorPos, BASE_CONTEXT_ITEMS, PG_CTX);
      expect(res.analysis.replaceStart).toBe(aliasDot.cursorPos);
      expect(res.items.map((i) => i.label)).toEqual(['id', 'cliente_id', 'valor_total']);
      expect(res.items.find((i) => i.label === 'valor_total')?.detail).toBe('numeric(12,2)');
      expect(res.items.find((i) => i.label === 'cliente_id')?.columnMeta).toEqual(
        expect.objectContaining({
          dataType: 'integer',
          nullable: false,
          isForeignKey: true,
          foreignKeyTarget: 'public.clientes.id',
          tableName: 'pedidos',
          tableAlias: 'p',
        }),
      );

      const aliasPrefix = parseCursorFixture('SELECT c.no| FROM clientes c');
      const resPrefix = getAutocompleteResult(
        aliasPrefix.sql,
        aliasPrefix.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      expect(resPrefix.items.map((i) => i.label)).toEqual(['nome']);
      expect(resPrefix.analysis.replaceStart).toBe(aliasPrefix.cursorPos - 2);

      const tableDot = parseCursorFixture('SELECT clientes.| FROM clientes');
      const resTable = getAutocompleteSuggestions(
        tableDot.sql,
        tableDot.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      expect(resTable.map((i) => i.label)).toEqual(['id', 'ativo', 'nome']);
    });

    it('sugere condição ON automática baseada em chave estrangeira (FK) no topo da lista', () => {
      const onFix = parseCursorFixture('SELECT * FROM clientes c INNER JOIN pedidos p ON |');
      const items = getAutocompleteSuggestions(onFix.sql, onFix.cursorPos, BASE_CONTEXT_ITEMS, PG_CTX);
      expect(items[0]).toEqual(
        expect.objectContaining({
          label: 'p.cliente_id = c.id',
          kind: 'join_condition',
          detail: 'FK → clientes.id',
        }),
      );
    });

    it('suporta CTEs (WITH) e tabelas derivadas sugerindo nome em FROM e colunas inferidas em <alias>.', () => {
      const cteFrom = parseCursorFixture(
        'WITH ativos AS (SELECT c.id, c.nome FROM clientes c WHERE c.ativo = 1) SELECT * FROM |',
      );
      const fromItems = getAutocompleteSuggestions(
        cteFrom.sql,
        cteFrom.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      expect(fromItems[0]).toEqual(expect.objectContaining({ label: 'ativos', kind: 'cte' }));

      const cteAlias = parseCursorFixture(
        'WITH ativos AS (SELECT c.id, c.nome AS razao_social FROM clientes c) SELECT a.| FROM ativos a',
      );
      const cteCols = getAutocompleteSuggestions(
        cteAlias.sql,
        cteAlias.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      expect(cteCols.map((i) => i.label)).toEqual(['id', 'razao_social']);
      expect(cteCols.find((i) => i.label === 'razao_social')?.detail).toBe('varchar(120)');

      const derived = parseCursorFixture(
        'SELECT sub.| FROM (SELECT p.id, p.valor_total AS total FROM pedidos p) sub',
      );
      const derivedCols = getAutocompleteSuggestions(
        derived.sql,
        derived.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      expect(derivedCols.map((i) => i.label)).toEqual(['id', 'total']);
      expect(derivedCols.find((i) => i.label === 'total')?.detail).toBe('numeric(12,2)');
    });
  });

  describe('Blindagem estrutural de cursor', () => {
    it('isola múltiplas consultas sem ponto e vírgula sem vazar tabelas nem aliases entre instruções', () => {
      const multiSelect = parseCursorFixture(
        'SELECT * FROM clientes c\nSELECT | FROM pedidos p',
      );
      const items = getAutocompleteSuggestions(
        multiSelect.sql,
        multiSelect.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      const colNames = items.filter((i) => i.kind === 'column').map((i) => i.label);
      expect(colNames).toContain('valor_total');
      expect(colNames).toContain('cliente_id');
      expect(colNames).not.toContain('nome');
      expect(colNames).not.toContain('ativo');

      // Alias 'c' da 1ª query não vaza na 2ª query
      const leakedAlias = parseCursorFixture(
        'SELECT * FROM clientes c\nSELECT c.| FROM pedidos p',
      );
      const leakedItems = getAutocompleteSuggestions(
        leakedAlias.sql,
        leakedAlias.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      expect(leakedItems).toEqual([]);

      // Ramo de UNION ALL isola escopo próprio
      const unionBranch = parseCursorFixture(
        'SELECT c.id FROM clientes c\nUNION ALL\nSELECT | FROM pedidos p',
      );
      const unionCols = getAutocompleteSuggestions(
        unionBranch.sql,
        unionBranch.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      )
        .filter((i) => i.kind === 'column')
        .map((i) => i.label);
      expect(unionCols).toContain('valor_total');
      expect(unionCols).not.toContain('nome');
    });

    it('bloqueia NOLOCK, table hints e palavras reservadas como alias e suporta identificadores delimitados', () => {
      const withNoLock = parseCursorFixture('SELECT | FROM ZCB010 WITH (NOLOCK)');
      const analysisWith = analyzeSqlAtCursor(
        withNoLock.sql,
        withNoLock.cursorPos,
        BASE_CONTEXT_ITEMS,
        MSSQL_CTX,
      );
      expect(analysisWith.tablesInScope).toHaveLength(1);
      expect(analysisWith.tablesInScope[0]?.table).toBe('ZCB010');
      expect(analysisWith.tablesInScope[0]?.alias).toBeUndefined();
      const itemsWith = getAutocompleteSuggestions(
        withNoLock.sql,
        withNoLock.cursorPos,
        BASE_CONTEXT_ITEMS,
        MSSQL_CTX,
      );
      expect(itemsWith.filter((i) => i.kind === 'column').map((i) => i.label)).toContain('ZCB_CODIGO');

      const legacyNoLock = parseCursorFixture('SELECT | FROM ZCB010 (NOLOCK) WHERE ZCB_FILIAL = 1');
      const analysisLegacy = analyzeSqlAtCursor(
        legacyNoLock.sql,
        legacyNoLock.cursorPos,
        BASE_CONTEXT_ITEMS,
        MSSQL_CTX,
      );
      expect(analysisLegacy.tablesInScope[0]?.table).toBe('ZCB010');
      expect(analysisLegacy.tablesInScope[0]?.alias).toBeUndefined();

      // Alias real antes de WITH (NOLOCK) + delimitadores [dbo].[ZCB010]
      const delimitedHint = parseCursorFixture(
        'SELECT z.| FROM [dbo].[ZCB010] z WITH (NOLOCK, READUNCOMMITTED)',
      );
      const itemsDelim = getAutocompleteSuggestions(
        delimitedHint.sql,
        delimitedHint.cursorPos,
        BASE_CONTEXT_ITEMS,
        MSSQL_CTX,
      );
      expect(itemsDelim.map((i) => i.label)).toEqual(['ZCB_CODIGO', 'ZCB_FILIAL', 'ZCB_DESC']);

      // Schema delimitado em FROM [dbo].|
      const schemaDot = parseCursorFixture('SELECT * FROM [dbo].|');
      const schemaItems = getAutocompleteSuggestions(
        schemaDot.sql,
        schemaDot.cursorPos,
        BASE_CONTEXT_ITEMS,
        MSSQL_CTX,
      );
      expect(schemaItems.map((i) => i.label)).toEqual(['ZCB010']);

      // Delimitadores PostgreSQL ("...") e MySQL (`...`)
      const pgQuoted = parseCursorFixture('SELECT u.| FROM "public"."clientes" AS "u"');
      expect(
        getAutocompleteSuggestions(pgQuoted.sql, pgQuoted.cursorPos, BASE_CONTEXT_ITEMS, PG_CTX).map(
          (i) => i.label,
        ),
      ).toEqual(['id', 'ativo', 'nome']);

      const mysqlQuoted = parseCursorFixture('SELECT p.| FROM `public`.`pedidos` p');
      expect(
        getAutocompleteSuggestions(
          mysqlQuoted.sql,
          mysqlQuoted.cursorPos,
          BASE_CONTEXT_ITEMS,
          PG_CTX,
        ).map((i) => i.label),
      ).toEqual(['id', 'cliente_id', 'valor_total']);

      // Delimitador aberto no prefixo
      const openBracket = parseCursorFixture('SELECT z.[ZCB_| FROM [dbo].[ZCB010] z WITH (NOLOCK)');
      const openRes = getAutocompleteResult(
        openBracket.sql,
        openBracket.cursorPos,
        BASE_CONTEXT_ITEMS,
        MSSQL_CTX,
      );
      expect(openRes.analysis.openDelimiter).toBe('[');
      expect(openRes.analysis.prefix).toBe('zcb_');
      expect(openRes.items.map((i) => i.label)).toContain('ZCB_CODIGO');
    });

    it('ignora comentários e strings na extração de escopo e suprime sugestões dentro deles', () => {
      const commentBefore = parseCursorFixture(
        "-- FROM tabela_fantasma f\n/* FROM outra o */\nSELECT 'FROM literal l', | FROM clientes c",
      );
      const analysis = analyzeSqlAtCursor(
        commentBefore.sql,
        commentBefore.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      expect(analysis.tablesInScope.map((t) => t.table)).toEqual(['clientes']);

      const insideString = parseCursorFixture("SELECT 'valor | dentro' FROM clientes");
      expect(
        getAutocompleteSuggestions(
          insideString.sql,
          insideString.cursorPos,
          BASE_CONTEXT_ITEMS,
          PG_CTX,
        ),
      ).toEqual([]);

      const insideLineComment = parseCursorFixture('SELECT * FROM clientes -- coment | aqui');
      expect(
        getAutocompleteSuggestions(
          insideLineComment.sql,
          insideLineComment.cursorPos,
          BASE_CONTEXT_ITEMS,
          PG_CTX,
        ),
      ).toEqual([]);

      const insideBlockComment = parseCursorFixture('SELECT /* bloco | aberto */ * FROM clientes');
      expect(
        getAutocompleteSuggestions(
          insideBlockComment.sql,
          insideBlockComment.cursorPos,
          BASE_CONTEXT_ITEMS,
          PG_CTX,
        ),
      ).toEqual([]);
    });

    it('resolve escopo interno de subqueries primeiro e recorre ao escopo pai em correlacionadas', () => {
      const innerSubquery = parseCursorFixture(
        'SELECT * FROM clientes c WHERE c.id IN (SELECT | FROM pedidos p)',
      );
      const innerRes = getAutocompleteResult(
        innerSubquery.sql,
        innerSubquery.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      expect(innerRes.analysis.tablesInScope.map((t) => t.table)).toEqual(['pedidos']);
      expect(innerRes.analysis.parentTablesInScope.map((t) => t.table)).toEqual(['clientes']);
      const innerCols = innerRes.items.filter((i) => i.kind === 'column');
      expect(innerCols.map((i) => i.label)).toContain('valor_total');

      // Subquery correlacionada acessando alias do escopo pai (`c.`)
      const correlated = parseCursorFixture(
        'SELECT * FROM clientes c WHERE EXISTS (SELECT 1 FROM pedidos p WHERE p.cliente_id = c.|)',
      );
      const corrItems = getAutocompleteSuggestions(
        correlated.sql,
        correlated.cursorPos,
        BASE_CONTEXT_ITEMS,
        PG_CTX,
      );
      expect(corrItems.map((i) => i.label)).toEqual(['id', 'ativo', 'nome']);
    });

    it('aplica fallback previsível e seguro em SQL severamente truncado ou ambíguo', () => {
      const truncated = parseCursorFixture('((( FROM (( cli|');
      expect(() =>
        getAutocompleteSuggestions(truncated.sql, truncated.cursorPos, BASE_CONTEXT_ITEMS, PG_CTX),
      ).not.toThrow();
    });

    it('extrai tabelas referenciadas reais ignorando CTEs e derivadas para carga sob demanda', () => {
      const fix = parseCursorFixture(
        'WITH resumo AS (SELECT id FROM clientes) SELECT r.| FROM resumo r JOIN pedidos p ON p.cliente_id = r.id',
      );
      const refs = extractReferencedTablesForAutocomplete(fix.sql, fix.cursorPos, {
        activeDatabase: 'app_db',
        activeSchema: 'public',
      });
      expect(refs).toEqual([{ database: 'app_db', schema: 'public', table: 'pedidos' }]);
    });
  });

  describe('Cache sob demanda por (connectionId, database, schema, table) integrado ao REC-013 e IPC', () => {
    beforeEach(() => {
      useQueryTabsStore.setState({
        tabs: [],
        activeTabId: null,
        databasesByConnection: {},
        loadingDatabasesByConnection: {},
        databaseListErrorByConnection: {},
        schemasByScope: {},
        loadingSchemasByScope: {},
        objectsByScope: {},
        loadingObjectsByScope: {},
        columnsByTableKey: {},
        loadingColumnsByTableKey: {},
      });
    });

    afterEach(() => {
      delete (globalThis as { window?: unknown }).window;
    });

    it('cacheia colunas por chave segura, deduplica requisições concorrentes e limpa ao desconectar', async () => {
      const getTableColumns = vi.fn().mockImplementation(async ({ database, table }) => {
        if (database === 'analytics_db' && table === 'eventos') {
          return [
            {
              name: 'evento_id',
              dataType: 'bigint',
              nullable: false,
              defaultValue: null,
              isPrimaryKey: true,
              isForeignKey: false,
            },
          ] satisfies ColumnMetadata[];
        }
        return CLIENTES_COLUMNS;
      });

      Object.defineProperty(globalThis, 'window', {
        value: {
          southApi: {
            getTableColumns,
          } satisfies Partial<SouthApi>,
        },
        configurable: true,
        writable: true,
      });

      // Duas chamadas concorrentes para a mesma tabela devem disparar apenas 1 IPC
      const [first, second] = await Promise.all([
        useQueryTabsStore.getState().loadTableColumnsForAutocomplete({
          connectionId: 'conn-1',
          engine: 'postgresql',
          database: 'app_db',
          schema: 'public',
          table: 'clientes',
        }),
        useQueryTabsStore.getState().loadTableColumnsForAutocomplete({
          connectionId: 'conn-1',
          engine: 'postgresql',
          database: 'app_db',
          schema: 'public',
          table: 'clientes',
        }),
      ]);

      expect(first).toEqual(CLIENTES_COLUMNS);
      expect(second).toEqual(CLIENTES_COLUMNS);
      expect(getTableColumns).toHaveBeenCalledTimes(1);

      // Troca de base ativa (REC-013) usa outra chave isolada
      const analyticsCols = await useQueryTabsStore.getState().loadTableColumnsForAutocomplete({
        connectionId: 'conn-1',
        engine: 'postgresql',
        database: 'analytics_db',
        schema: 'dw',
        table: 'eventos',
      });
      expect(analyticsCols[0]?.name).toBe('evento_id');
      expect(getTableColumns).toHaveBeenCalledTimes(2);

      // Leitura subsequente vem 100% do cache sem novo IPC
      await useQueryTabsStore.getState().loadTableColumnsForAutocomplete({
        connectionId: 'conn-1',
        engine: 'postgresql',
        database: 'analytics_db',
        schema: 'dw',
        table: 'eventos',
      });
      expect(getTableColumns).toHaveBeenCalledTimes(2);

      // Desconexão limpa o cache da conexão
      useQueryTabsStore.getState().closeTabsForConnection('conn-1');
      expect(Object.keys(useQueryTabsStore.getState().columnsByTableKey)).toHaveLength(0);
    });

    it('repassa database e schema em ConnectionManager.getTableColumns e nos adaptadores PG/MSSQL', async () => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'south-rec016-test-'));
      try {
        const cipher: CipherBackend = {
          isAvailable: () => true,
          encrypt: (plain) => Buffer.from(plain, 'utf8').toString('base64'),
          decrypt: (enc) => Buffer.from(enc, 'base64').toString('utf8'),
        };
        const repo = new ConnectionRepository(tempDir, new SecretStore(tempDir, cipher));
        const mockAdapter: DatabaseAdapter = {
          engine: 'postgresql',
          testConnection: vi.fn(),
          listDatabases: vi.fn(),
          connect: vi.fn().mockResolvedValue(undefined),
          disconnect: vi.fn().mockResolvedValue(undefined),
          listObjects: vi.fn(),
          getObjectDetails: vi.fn(),
          getTableColumns: vi.fn().mockResolvedValue(CLIENTES_COLUMNS),
          executeQuery: vi.fn(),
        };
        const manager = new ConnectionManager(repo, new AdapterRegistry([mockAdapter]), {
          openTunnel: vi.fn(),
        } as TunnelOpener);

        const saved = manager.saveConnection({
          name: 'PG REC016',
          engine: 'postgresql',
          environment: 'development',
          host: 'localhost',
          port: 5432,
          database: 'app_db',
          username: 'postgres',
          password: 'pw',
          ssl: { enabled: false, rejectUnauthorized: true },
          ssh: { enabled: false, host: '', port: 22, username: '', authMethod: 'password' },
        });
        await manager.connect(saved.id);

        const cols = await manager.getTableColumns({
          connectionId: saved.id,
          database: 'analytics_db',
          schema: 'dw',
          table: 'clientes',
        });
        expect(cols).toEqual(CLIENTES_COLUMNS);
        expect(mockAdapter.getTableColumns).toHaveBeenCalledWith(saved.id, {
          table: 'clientes',
          schema: 'dw',
          database: 'analytics_db',
        });
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }

      // Valida PostgresAdapter.getTableColumns usando pool dedicado da base ativa (REC-013)
      const pgPools: string[] = [];
      const pgAdapter = new PostgresAdapter((cfg: PoolConfig): Pool => {
        pgPools.push(String(cfg.database ?? ''));
        const mockClient: Partial<PoolClient> = { release: vi.fn() };
        const mockPool: Partial<Pool> = {
          connect: vi.fn().mockResolvedValue(mockClient),
          query: vi.fn().mockImplementation(async (text: string) => {
            if (text.includes('information_schema.columns')) {
              return {
                rows: [
                  {
                    column_name: 'id',
                    data_type: 'integer',
                    udt_name: 'int4',
                    is_nullable: 'NO',
                    column_default: null,
                    character_maximum_length: null,
                    numeric_precision: null,
                    numeric_scale: null,
                  },
                ],
              };
            }
            return { rows: [] };
          }) as unknown as Pool['query'],
          end: vi.fn().mockResolvedValue(undefined),
        };
        return mockPool as Pool;
      });

      const pgConfig: ConnectionConfig = {
        id: 'pg-col-test',
        name: 'PG',
        engine: 'postgresql',
        environment: 'development',
        host: '127.0.0.1',
        port: 5432,
        database: 'app_db',
        username: 'postgres',
        ssl: { enabled: false, rejectUnauthorized: true },
        ssh: { enabled: false, host: '', port: 22, username: '', authMethod: 'password' },
        hasPassword: true,
        hasSshSecret: false,
        createdAt: '2026-12-18T00:00:00.000Z',
        updatedAt: '2026-12-18T00:00:00.000Z',
      };
      await pgAdapter.connect(pgConfig, { host: '127.0.0.1', port: 5432 }, 'pw');
      const pgCols = await pgAdapter.getTableColumns('pg-col-test', {
        database: 'analytics_db',
        schema: 'dw',
        table: 'eventos',
      });
      expect(pgCols).toHaveLength(1);
      expect(pgCols[0]?.name).toBe('id');
      expect(pgPools).toEqual(['app_db', 'analytics_db']);
      await pgAdapter.disconnect('pg-col-test');

      // Valida MssqlAdapter.getTableColumns usando pool dedicado da base ativa (REC-013)
      const msPools: string[] = [];
      const msAdapter = new MssqlAdapter((cfg: sql.config): sql.ConnectionPool => {
        msPools.push(String(cfg.database ?? ''));
        const mockPool = {
          connect: vi.fn().mockResolvedValue(undefined),
          close: vi.fn().mockResolvedValue(undefined),
          request: vi.fn().mockImplementation(() => {
            const req = {
              input: vi.fn().mockReturnThis(),
              query: vi.fn().mockImplementation(async (text: string) => {
                if (text.includes('FROM sys.columns')) {
                  return {
                    recordset: [
                      {
                        column_name: 'ZCB_CODIGO',
                        data_type: 'varchar',
                        max_length: 12,
                        precision: 0,
                        scale: 0,
                        is_nullable: false,
                        default_definition: null,
                      },
                    ],
                  };
                }
                return { recordset: [] };
              }),
            };
            return req;
          }),
        };
        return mockPool as unknown as sql.ConnectionPool;
      });
      await msAdapter.connect(
        { ...pgConfig, id: 'ms-col-test', engine: 'mssql', port: 1433, database: 'ERP_Main' },
        { host: '127.0.0.1', port: 1433 },
        'pw',
      );
      const msCols = await msAdapter.getTableColumns('ms-col-test', {
        database: 'ERP_Audit',
        schema: 'dbo',
        table: 'ZCB010',
      });
      expect(msCols).toHaveLength(1);
      expect(msCols[0]?.dataType).toBe('varchar(12)');
      expect(msPools).toEqual(['ERP_Main', 'ERP_Audit']);
      await msAdapter.disconnect('ms-col-test');
    });
  });

  describe('BUG-001 — Posicionamento dinâmico do dropdown no cursor e conformidade visual', () => {
    it('ancora logo abaixo da linha do cursor quando há espaço disponível', () => {
      const pos = computeAutocompletePopupPosition({
        caret: { top: 120, left: 260, lineHeight: 21 },
        viewport: { width: 1360, height: 860 },
        popup: { width: 312, height: 240 },
        gap: 4,
        padding: 10,
      });
      expect(pos.placement).toBe('bottom');
      expect(pos.top).toBe(145);
      expect(pos.left).toBe(260);
    });

    it('inverte automaticamente para cima (flip) quando o cursor está próximo da borda inferior', () => {
      const pos = computeAutocompletePopupPosition({
        caret: { top: 720, left: 300, lineHeight: 21 },
        viewport: { width: 1360, height: 800 },
        popup: { width: 312, height: 240 },
        gap: 4,
        padding: 10,
      });
      expect(pos.placement).toBe('top');
      expect(pos.top).toBe(720 - 240 - 4);
      expect(pos.left).toBe(300);
    });

    it('desloca horizontalmente quando o cursor está próximo da borda direita com painel de detalhes', () => {
      const pos = computeAutocompletePopupPosition({
        caret: { top: 200, left: 1180, lineHeight: 21 },
        viewport: { width: 1360, height: 860 },
        popup: { width: 532, height: 256 },
        gap: 4,
        padding: 10,
      });
      expect(pos.left).toBe(1360 - 532 - 10);
      expect(pos.top).toBe(225);
    });

    it('remove posicionamento estático antigo do CSS, usa apenas tokens e respeita regras de UI', () => {
      const cssSource = fs.readFileSync(
        path.resolve(__dirname, '../src/renderer/styles/global.css'),
        'utf-8',
      );
      const acStart = cssSource.indexOf('.south-autocomplete-menu {');
      const acEnd = cssSource.indexOf('/* Grade de Resultados */');
      expect(acStart).toBeGreaterThan(-1);
      expect(acEnd).toBeGreaterThan(acStart);

      const acCss = cssSource.slice(acStart, acEnd);
      expect(acCss).toContain('position: fixed;');
      expect(acCss).not.toContain('bottom: var(--space-3);');
      expect(acCss).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/);
      expect(acCss).not.toMatch(/\brgba?\s*\(/i);
      expect(acCss).not.toMatch(/\bhsla?\s*\(/i);

      const editorSource = fs.readFileSync(
        path.resolve(__dirname, '../src/renderer/components/SqlEditorPane.tsx'),
        'utf-8',
      );
      expect(editorSource).not.toMatch(/\btitle=/);
      // Garante ausência da duplicação de south-tx-controls dentro da área de código
      const txControlMatches = editorSource.match(/className="south-tx-controls"/g) ?? [];
      expect(txControlMatches).toHaveLength(1);
    });
  });

  describe('REC-021 — Adaptação da caixa de palavras-chave e funções ao padrão de formatação', () => {
    it('sugere palavras-chave e funções nativas em minúsculas no modo South e em maiúsculas no modo Clássico', () => {
      const { sql, cursorPos } = parseCursorFixture('SELECT c| FROM clientes');
      const items: AutocompleteItem[] = [
        { label: 'clientes', kind: 'table', schema: 'public', database: 'app' },
      ];
      const columnsByTableKey = {
        [buildTableColumnsCacheKey({ database: 'app', schema: 'public', table: 'clientes' })]: [
          {
            name: 'CodigoCliente',
            dataType: 'integer',
            nullable: false,
            defaultValue: null,
            isPrimaryKey: true,
            isForeignKey: false,
          },
        ],
      };

      const southResult = getAutocompleteSuggestions(sql, cursorPos, items, {
        activeDatabase: 'app',
        activeSchema: 'public',
        columnsByTableKey,
        keywordCase: 'lower',
      });
      const southCount = southResult.find((i) => i.kind === 'function' && i.label.toLowerCase() === 'count');
      const southCast = southResult.find((i) => i.kind === 'function' && i.label.toLowerCase() === 'cast');
      const southCol = southResult.find((i) => i.kind === 'column');
      expect(southCount?.label).toBe('count');
      expect(southCast?.label).toBe('cast');
      // Identificador preserva grafia original
      expect(southCol?.label).toBe('CodigoCliente');

      const classicResult = getAutocompleteSuggestions(sql, cursorPos, items, {
        activeDatabase: 'app',
        activeSchema: 'public',
        columnsByTableKey,
        keywordCase: 'upper',
      });
      const classicCount = classicResult.find((i) => i.kind === 'function' && i.label.toLowerCase() === 'count');
      const classicCol = classicResult.find((i) => i.kind === 'column');
      expect(classicCount?.label).toBe('COUNT');
      expect(classicCol?.label).toBe('CodigoCliente');
    });

    it('mantém busca case-insensitive e não cria exceção quando o usuário digita em caixa alta no modo South', () => {
      const { sql, cursorPos } = parseCursorFixture('SEL|');
      const southItems = getAutocompleteSuggestions(sql, cursorPos, [], { keywordCase: 'lower' });
      expect(southItems.some((i) => i.kind === 'keyword' && i.label === 'select')).toBe(true);
      expect(southItems.some((i) => i.kind === 'keyword' && i.label === 'SELECT')).toBe(false);

      const classicItems = getAutocompleteSuggestions('sel', 3, [], { keywordCase: 'upper' });
      expect(classicItems.some((i) => i.kind === 'keyword' && i.label === 'SELECT')).toBe(true);
    });
  });

  describe('REC-022 — Busca parcial e difusa (fuzzyScore) no autocomplete SQL', () => {
    it('classifica corretamente os 5 níveis de pontuação (exata > prefixo > segmento > contains > difusa)', () => {
      const exact = fuzzyScore('filial', 'filial');
      const prefix = fuzzyScore('filial', 'filial_id');
      const segment = fuzzyScore('filial', 'zc3_filial');
      const contains = fuzzyScore('filial', 'myfilialcode');
      const fuzzy = fuzzyScore('dele', 'D_E_L_E_T_');
      const miss = fuzzyScore('xyz', 'zc3_filial');

      expect(exact?.rank).toBe(0);
      expect(prefix?.rank).toBe(1);
      expect(segment?.rank).toBe(2);
      expect(contains?.rank).toBe(3);
      expect(fuzzy?.rank).toBe(4);
      expect(miss).toBeNull();

      expect(exact!.score).toBeGreaterThan(prefix!.score);
      expect(prefix!.score).toBeGreaterThan(segment!.score);
      expect(segment!.score).toBeGreaterThan(contains!.score);
      expect(contains!.score).toBeGreaterThan(fuzzy!.score);
    });

    it('reconhece transição camelCase como início de segmento e prioriza subsequência mais compacta', () => {
      const camel = fuzzyScore('nome', 'clienteNomeCompleto');
      expect(camel?.rank).toBe(2);
      expect(camel?.matches).toEqual([7, 8, 9, 10]);

      const compact = fuzzyScore('cd', 'zc3_acomde');
      expect(compact?.rank).toBe(4);
      // Prefere `c` em `acom` (índice 5) em vez de `c` em `zc3` (índice 1) por menor distância até `d` (índice 8)
      expect(compact?.matches).toEqual([5, 8]);
    });

    it('encontra D_E_L_E_T_, zc3_filial e zc3_cd_* / zc3_acomde com destaque dos caracteres casados', () => {
      const cols: ColumnMetadata[] = [
        { name: 'D_E_L_E_T_', dataType: 'char(1)', nullable: false, defaultValue: null, isPrimaryKey: false, isForeignKey: false },
        { name: 'zc3_filial', dataType: 'varchar(4)', nullable: false, defaultValue: null, isPrimaryKey: false, isForeignKey: false },
        { name: 'zc3_cd_2f', dataType: 'varchar(10)', nullable: true, defaultValue: null, isPrimaryKey: false, isForeignKey: false },
        { name: 'zc3_cd_3a', dataType: 'varchar(10)', nullable: true, defaultValue: null, isPrimaryKey: false, isForeignKey: false },
        { name: 'zc3_acomde', dataType: 'varchar(20)', nullable: true, defaultValue: null, isPrimaryKey: false, isForeignKey: false },
      ];
      const ctx: AutocompleteContextFilter = {
        activeDatabase: 'erp',
        activeSchema: 'dbo',
        columnsByTableKey: {
          [buildTableColumnsCacheKey({ database: 'erp', schema: 'dbo', table: 'zc3010' })]: cols,
        },
      };

      const deleFix = parseCursorFixture('SELECT z.dele| FROM zc3010 z');
      const deleRes = getAutocompleteSuggestions(deleFix.sql, deleFix.cursorPos, [], ctx);
      expect(deleRes.map((i) => i.label)).toEqual(['D_E_L_E_T_']);
      expect(deleRes[0].matchedIndices).toEqual([0, 2, 4, 6]);

      const filialFix = parseCursorFixture('SELECT z.filial| FROM zc3010 z');
      const filialRes = getAutocompleteSuggestions(filialFix.sql, filialFix.cursorPos, [], ctx);
      expect(filialRes[0].label).toBe('zc3_filial');
      expect(filialRes[0].matchedIndices).toEqual([4, 5, 6, 7, 8, 9]);

      const cdFix = parseCursorFixture('SELECT z.cd| FROM zc3010 z');
      const cdRes = getAutocompleteSuggestions(cdFix.sql, cdFix.cursorPos, [], ctx);
      expect(cdRes.map((i) => i.label)).toEqual(['zc3_cd_2f', 'zc3_cd_3a', 'zc3_acomde']);
    });

    it('mantém correspondência estrita (prefixo/contíguo) para palavras-chave SQL sem difusa', () => {
      const { sql, cursorPos } = parseCursorFixture('slc|');
      const items = getAutocompleteSuggestions(sql, cursorPos, []);
      expect(items.some((i) => i.kind === 'keyword' && i.label === 'SELECT')).toBe(false);
    });
  });
});
