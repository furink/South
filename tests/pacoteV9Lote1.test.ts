import { describe, expect, it } from 'vitest';
import type { ColumnMetadata } from '../src/shared/database';
import {
  DEFAULT_SYSTEM_SETTINGS,
  sanitizeSettings,
} from '../src/renderer/stores/useSettingsStore';
import { filterSettingsCatalog } from '../src/renderer/utils/settingsSearch';
import {
  analyzeSqlAtCursor,
  buildTableColumnsCacheKey,
  computeAutocompleteInsertion,
  computePendingJoinOnInsertion,
  generateTableAlias,
  getAutocompleteResult,
  getPostJoinOnAutocompleteResult,
  type AutocompleteItem,
} from '../src/renderer/utils/sqlAutocomplete';
import {
  createSqlHistoryStack,
  pushSqlHistoryEntry,
  redoSqlHistory,
  undoSqlHistory,
} from '../src/renderer/utils/sqlEditorHistory';

describe('Pacote v9 Lote 1 — REC-036 (Auto-Alias) e REC-037 (Auto-ON em JOIN)', () => {
  describe('generateTableAlias', () => {
    it('gera iniciais para tabelas em snake_case e camelCase', () => {
      expect(generateTableAlias('ordens_de_servico')).toBe('ods');
      expect(generateTableAlias('clientes')).toBe('c');
      expect(generateTableAlias('OrderItems')).toBe('oi');
      expect(generateTableAlias('public.ordens_de_servico')).toBe('ods');
      expect(generateTableAlias('[dbo].[ordens_de_servico]')).toBe('ods');
      expect(generateTableAlias('`loja`.`itens_pedido`')).toBe('ip');
    });

    it('gera prefixo curto de até 3 caracteres no modo prefix', () => {
      expect(generateTableAlias('ordens_de_servico', [], { style: 'prefix' })).toBe('ord');
      expect(generateTableAlias('clientes', [], { style: 'prefix' })).toBe('cli');
      expect(generateTableAlias('uf', [], { style: 'prefix' })).toBe('uf');
    });

    it('desambigua colisões com aliases existentes usando sufixo numérico', () => {
      expect(generateTableAlias('ordens_de_servico', ['ods'])).toBe('ods2');
      expect(generateTableAlias('ordens_de_servico', ['ods', 'ods2'])).toBe('ods3');
      expect(generateTableAlias('clientes', ['C'])).toBe('c2');
    });

    it('evita palavras reservadas SQL adicionando sufixo numérico a partir de 1', () => {
      expect(generateTableAlias('ofertas_nacionais')).toBe('on1');
      expect(generateTableAlias('ofertas_nacionais', ['on1'])).toBe('on2');
      expect(generateTableAlias('area_sistema')).toBe('as1');
      expect(generateTableAlias('itens_novos')).toBe('in1');
      expect(generateTableAlias('ordens_recebidas')).toBe('or1');
      expect(generateTableAlias('itens_servico')).toBe('is1');
    });
  });

  describe('computeAutocompleteInsertion — auto-alias e reabertura após ON', () => {
    it('insere alias e devolve seleção exata sobre o alias em cláusula FROM', () => {
      const sql = 'select * from ord';
      const analysis = analyzeSqlAtCursor(sql, sql.length);
      const result = computeAutocompleteInsertion({
        sql,
        cursorPos: sql.length,
        replaceStart: analysis.replaceStart,
        openDelimiter: analysis.openDelimiter,
        item: { label: 'ordens_de_servico', kind: 'table' },
        analysis,
        autoTableAliasEnabled: true,
        autoTableAliasStyle: 'initials',
      });

      expect(result.nextSql).toBe('select * from ordens_de_servico ods');
      expect(result.nextSql.slice(result.nextSelectionStart, result.nextSelectionEnd)).toBe('ods');
      expect(result.nextCursorPos).toBe(result.nextSql.length);
      expect(result.reopenAutocomplete).toBe(false);
    });

    it('desambigua alias em JOIN repetido com a mesma tabela e habilita sugestão automática de ON', () => {
      const sql = 'select * from ordens_de_servico ods inner join ord';
      const analysis = analyzeSqlAtCursor(sql, sql.length);
      const result = computeAutocompleteInsertion({
        sql,
        cursorPos: sql.length,
        replaceStart: analysis.replaceStart,
        openDelimiter: analysis.openDelimiter,
        item: { label: 'ordens_de_servico', kind: 'table' },
        analysis,
        autoTableAliasEnabled: true,
        autoTableAliasStyle: 'initials',
      });

      expect(result.nextSql).toBe('select * from ordens_de_servico ods inner join ordens_de_servico ods2');
      expect(result.nextSql.slice(result.nextSelectionStart, result.nextSelectionEnd)).toBe('ods2');
      expect(result.reopenAutocomplete).toBe(true);
      expect(result.pendingJoinOn).toBe(true);
    });

    it('reabre autocomplete em JOIN com pendingJoinOn mesmo quando auto-alias está desativado', () => {
      const sql = 'select * from ordens_de_servico ods join ord';
      const analysis = analyzeSqlAtCursor(sql, sql.length);
      const result = computeAutocompleteInsertion({
        sql,
        cursorPos: sql.length,
        replaceStart: analysis.replaceStart,
        openDelimiter: analysis.openDelimiter,
        item: { label: 'ordens_de_servico_itens', kind: 'table' },
        analysis,
        autoTableAliasEnabled: false,
      });

      expect(result.nextSql).toBe('select * from ordens_de_servico ods join ordens_de_servico_itens');
      expect(result.reopenAutocomplete).toBe(true);
      expect(result.pendingJoinOn).toBe(true);
    });

    it('gera alias antes de cláusula WHERE sem duplicar espaço', () => {
      const sql = 'select * from ord where 1 = 1';
      const cursorPos = 'select * from ord'.length;
      const analysis = analyzeSqlAtCursor(sql, cursorPos);
      const result = computeAutocompleteInsertion({
        sql,
        cursorPos,
        replaceStart: analysis.replaceStart,
        openDelimiter: analysis.openDelimiter,
        item: { label: 'ordens_de_servico', kind: 'table' },
        analysis,
        autoTableAliasEnabled: true,
      });

      expect(result.nextSql).toBe('select * from ordens_de_servico ods where 1 = 1');
      expect(result.nextSql.slice(result.nextSelectionStart, result.nextSelectionEnd)).toBe('ods');
    });

    it('não gera alias quando desativado, fora de FROM/JOIN ou quando já existe alias após o cursor', () => {
      const sqlDisabled = 'select * from ord';
      const analysisDisabled = analyzeSqlAtCursor(sqlDisabled, sqlDisabled.length);
      const disabledResult = computeAutocompleteInsertion({
        sql: sqlDisabled,
        cursorPos: sqlDisabled.length,
        replaceStart: analysisDisabled.replaceStart,
        openDelimiter: null,
        item: { label: 'ordens_de_servico', kind: 'table' },
        analysis: analysisDisabled,
        autoTableAliasEnabled: false,
      });
      expect(disabledResult.nextSql).toBe('select * from ordens_de_servico');
      expect(disabledResult.nextSelectionStart).toBeUndefined();

      const sqlExistingAlias = 'select * from ord o';
      const cursorExisting = 'select * from ord'.length;
      const analysisExisting = analyzeSqlAtCursor(sqlExistingAlias, cursorExisting);
      const existingResult = computeAutocompleteInsertion({
        sql: sqlExistingAlias,
        cursorPos: cursorExisting,
        replaceStart: analysisExisting.replaceStart,
        openDelimiter: null,
        item: { label: 'ordens_de_servico', kind: 'table' },
        analysis: analysisExisting,
        autoTableAliasEnabled: true,
      });
      expect(existingResult.nextSql).toBe('select * from ordens_de_servico o');

      const sqlUpdate = 'update ord';
      const analysisUpdate = analyzeSqlAtCursor(sqlUpdate, sqlUpdate.length);
      const updateResult = computeAutocompleteInsertion({
        sql: sqlUpdate,
        cursorPos: sqlUpdate.length,
        replaceStart: analysisUpdate.replaceStart,
        openDelimiter: null,
        item: { label: 'ordens_de_servico', kind: 'table' },
        analysis: analysisUpdate,
        autoTableAliasEnabled: true,
      });
      expect(updateResult.nextSql).toBe('update ordens_de_servico');
    });

    it('insere espaço e reabre autocomplete ao confirmar ON após JOIN (incluindo antes de \\n; e \\r\\n;)', () => {
      const sql = 'select * from clientes c join pedidos p on';
      const analysis = analyzeSqlAtCursor('select * from clientes c join pedidos p ', 'select * from clientes c join pedidos p '.length);
      expect(analysis.clause).toBe('post_join');

      const result = computeAutocompleteInsertion({
        sql: 'select * from clientes c join pedidos p o',
        cursorPos: 'select * from clientes c join pedidos p o'.length,
        replaceStart: 'select * from clientes c join pedidos p '.length,
        openDelimiter: null,
        item: { label: 'on', kind: 'keyword' },
        analysis,
      });

      expect(sql).toContain('on');
      expect(result.nextSql).toBe('select * from clientes c join pedidos p on ');
      expect(result.nextCursorPos).toBe(result.nextSql.length);
      expect(result.reopenAutocomplete).toBe(true);

      const sqlLf = 'select\n  *\nfrom\n  ordens_de_servico ods\njoin\n  ordens_de_servico_itens odsi o\n;';
      const curLf = sqlLf.indexOf('\n;');
      const analysisLf = analyzeSqlAtCursor(sqlLf, curLf);
      const resLf = computeAutocompleteInsertion({
        sql: sqlLf,
        cursorPos: curLf,
        replaceStart: analysisLf.replaceStart,
        openDelimiter: null,
        item: { label: 'on', kind: 'keyword' },
        analysis: analysisLf,
      });
      expect(resLf.nextSql).toBe(
        'select\n  *\nfrom\n  ordens_de_servico ods\njoin\n  ordens_de_servico_itens odsi on \n;',
      );
      expect(resLf.nextSql.slice(resLf.nextCursorPos)).toBe('\n;');
      expect(resLf.reopenAutocomplete).toBe(true);

      const sqlCrlf = 'select * from clientes c join pedidos p o\r\n;';
      const curCrlf = sqlCrlf.indexOf('\r\n;');
      const analysisCrlf = analyzeSqlAtCursor(sqlCrlf, curCrlf);
      const resCrlf = computeAutocompleteInsertion({
        sql: sqlCrlf,
        cursorPos: curCrlf,
        replaceStart: analysisCrlf.replaceStart,
        openDelimiter: null,
        item: { label: 'on', kind: 'keyword' },
        analysis: analysisCrlf,
      });
      expect(resCrlf.nextSql).toBe('select * from clientes c join pedidos p on \r\n;');
      expect(resCrlf.nextSql.slice(resCrlf.nextCursorPos)).toBe('\r\n;');
    });
  });

  describe('Undo/Redo atômico (REC-031)', () => {
    it('desfaz e refaz tabela + alias em uma única operação', () => {
      const initial = createSqlHistoryStack('select * from ord', 17, 17);
      const pushed = pushSqlHistoryEntry(
        initial,
        {
          sql: 'select * from ordens_de_servico ods',
          selectionStart: 32,
          selectionEnd: 35,
          label: 'sugestão ordens_de_servico',
        },
        { kind: 'autocomplete' },
      );

      const undone = undoSqlHistory(pushed);
      expect(undone.entry?.sql).toBe('select * from ord');

      const redone = redoSqlHistory(undone.stack);
      expect(redone.entry?.sql).toBe('select * from ordens_de_servico ods');
      expect(redone.entry?.selectionStart).toBe(32);
      expect(redone.entry?.selectionEnd).toBe(35);
    });
  });

  describe('Sugestão automática da condição ON em JOIN (REC-037)', () => {
    const contextItems: AutocompleteItem[] = [
      { label: 'clientes', kind: 'table', schema: 'public', database: 'app' },
      { label: 'ordens_de_servico', kind: 'table', schema: 'public', database: 'app' },
      { label: 'pagamentos', kind: 'table', schema: 'public', database: 'app' },
      { label: 'notas_fiscais', kind: 'table', schema: 'public', database: 'app' },
    ];

    const key = (table: string) =>
      buildTableColumnsCacheKey({
        connectionId: 'conn-1',
        database: 'app',
        schema: 'public',
        table,
      });

    const columnsByTableKey: Record<string, ColumnMetadata[]> = {
      [key('clientes')]: [
        { name: 'id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: true, isForeignKey: false },
        { name: 'nome', dataType: 'varchar', nullable: false, defaultValue: null, isPrimaryKey: false, isForeignKey: false },
      ],
      [key('ordens_de_servico')]: [
        { name: 'id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: true, isForeignKey: false },
        {
          name: 'cliente_id',
          dataType: 'int',
          nullable: false,
          defaultValue: null,
          isPrimaryKey: false,
          isForeignKey: true,
          foreignKeyTarget: 'public.clientes.id',
        },
      ],
      [key('pagamentos')]: [
        { name: 'id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: true, isForeignKey: false },
        { name: 'ordem_servico_id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: false, isForeignKey: false },
        { name: 'cliente_id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: false, isForeignKey: false },
      ],
      [key('notas_fiscais')]: [
        { name: 'id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: true, isForeignKey: false },
        { name: 'id_cliente', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: false, isForeignKey: false },
      ],
    };

    it('prioriza FK explícita sobre heurísticas e usa aliases declarados', () => {
      const sql = 'select * from ordens_de_servico ods join clientes c on ';
      const res = getAutocompleteResult(sql, sql.length, contextItems, {
        connectionId: 'conn-1',
        activeDatabase: 'app',
        activeSchema: 'public',
        columnsByTableKey,
      });

      const joinItems = res.items.filter((i) => i.kind === 'join_condition');
      expect(joinItems.length).toBeGreaterThan(0);
      expect(joinItems[0].label).toBe('ods.cliente_id = c.id');
      expect(joinItems[0].detail).toContain('FK →');
    });

    it('sugere heurística *_id para tabela composta em PT e evita falso positivo id = id', () => {
      const sql = 'select * from ordens_de_servico ods join pagamentos pg on ';
      const res = getAutocompleteResult(sql, sql.length, contextItems, {
        connectionId: 'conn-1',
        activeDatabase: 'app',
        activeSchema: 'public',
        columnsByTableKey,
      });

      const joinItems = res.items.filter((i) => i.kind === 'join_condition');
      const labels = joinItems.map((i) => i.label);

      expect(labels).toContain('pg.ordem_servico_id = ods.id');
      expect(labels).toContain('pg.cliente_id = ods.cliente_id');
      expect(labels).not.toContain('pg.id = ods.id');
      expect(labels).not.toContain('ods.id = pg.id');
    });

    it('sugere heurística id_* com aliases declarados e sem duplicatas simétricas', () => {
      const sql = 'select * from clientes c join notas_fiscais nf on ';
      const res = getAutocompleteResult(sql, sql.length, contextItems, {
        connectionId: 'conn-1',
        activeDatabase: 'app',
        activeSchema: 'public',
        columnsByTableKey,
      });

      const joinItems = res.items.filter((i) => i.kind === 'join_condition');
      const labels = joinItems.map((i) => i.label);
      expect(labels).toEqual(['nf.id_cliente = c.id']);
    });

    it('posiciona ON no topo em post_join sem prefixo', () => {
      const sql = 'select * from clientes c join notas_fiscais nf ';
      const res = getAutocompleteResult(sql, sql.length, contextItems, {
        connectionId: 'conn-1',
        activeDatabase: 'app',
        activeSchema: 'public',
        columnsByTableKey,
        keywordCase: 'lower',
      });

      expect(res.analysis.clause).toBe('post_join');
      expect(res.items[0]?.label).toBe('on');
    });

    it('sugere ON <condição> logo após escolher tabela em JOIN preservando o alias selecionado', () => {
      const sql = 'select\n  *\nfrom\n  ordens_de_servico ods\njoin\n  pagamentos pg\n;';
      const insertPos = sql.indexOf('\n;');
      const res = getPostJoinOnAutocompleteResult(sql, insertPos, contextItems, {
        connectionId: 'conn-1',
        activeDatabase: 'app',
        activeSchema: 'public',
        columnsByTableKey,
        keywordCase: 'lower',
      });

      expect(res.items[0]?.label).toBe('on pg.ordem_servico_id = ods.id');
      expect(res.items[res.items.length - 1]?.label).toBe('on');

      const appliedCondition = computePendingJoinOnInsertion({
        sql,
        insertPos,
        item: res.items[0],
      });
      expect(appliedCondition.nextSql).toBe(
        'select\n  *\nfrom\n  ordens_de_servico ods\njoin\n  pagamentos pg on pg.ordem_servico_id = ods.id\n;',
      );
      expect(appliedCondition.nextSql.slice(appliedCondition.nextCursorPos)).toBe('\n;');
      expect(appliedCondition.reopenAutocomplete).toBe(false);

      const onItem = res.items[res.items.length - 1];
      const appliedOnOnly = computePendingJoinOnInsertion({
        sql,
        insertPos,
        item: onItem,
      });
      expect(appliedOnOnly.nextSql).toBe(
        'select\n  *\nfrom\n  ordens_de_servico ods\njoin\n  pagamentos pg on \n;',
      );
      expect(appliedOnOnly.nextSql.slice(appliedOnOnly.nextCursorPos)).toBe('\n;');
      expect(appliedOnOnly.reopenAutocomplete).toBe(true);
    });
  });

  describe('Configurações e busca em SettingsModal', () => {
    it('aplica fallback seguro em sanitizeSettings para autoTableAliasEnabled e autoTableAliasStyle', () => {
      expect(DEFAULT_SYSTEM_SETTINGS.editor.autoTableAliasEnabled).toBe(true);
      expect(DEFAULT_SYSTEM_SETTINGS.editor.autoTableAliasStyle).toBe('initials');

      const sanitized = sanitizeSettings({
        editor: {
          autoTableAliasEnabled: false,
          autoTableAliasStyle: 'prefix',
        },
      });
      expect(sanitized.editor.autoTableAliasEnabled).toBe(false);
      expect(sanitized.editor.autoTableAliasStyle).toBe('prefix');

      const invalid = sanitizeSettings({
        editor: {
          autoTableAliasEnabled: 'invalid',
          autoTableAliasStyle: 'unknown',
        },
      });
      expect(invalid.editor.autoTableAliasEnabled).toBe(true);
      expect(invalid.editor.autoTableAliasStyle).toBe('initials');
    });

    it('encontra o card de configurações ao buscar por apelido ou auto-alias', () => {
      const byApelido = filterSettingsCatalog('apelido');
      expect(byApelido.matchedCardIds.has('editor-formatter')).toBe(true);

      const byAutoAlias = filterSettingsCatalog('auto-alias');
      expect(byAutoAlias.matchedCardIds.has('editor-formatter')).toBe(true);
    });
  });
});
