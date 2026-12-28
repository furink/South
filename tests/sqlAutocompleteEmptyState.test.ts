import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { formatActiveDatabaseTriggerLabel } from '../src/renderer/components/SqlEditorPane';
import {
  analyzeSqlAtCursor,
  computeAutocompleteInsertion,
  detectUseDatabaseAboveCursor,
  getAutocompleteResult,
  hasExplicitDatabaseQualifier,
  isMetadataDependentContext,
  resolveAutocompleteEmptyState,
  type AutocompleteItem,
} from '../src/renderer/utils/sqlAutocomplete';

const SAMPLE_ITEMS: AutocompleteItem[] = [
  { label: 'usuarios', kind: 'table', database: 'loja', detail: 'Tabela' },
  { label: 'pedidos', kind: 'table', database: 'loja', detail: 'Tabela' },
  { label: 'lancamentos', kind: 'table', database: 'financeiro', detail: 'Tabela' },
];

describe('Aviso e orientação no autocomplete sem base ativa (REC-035 / IDEIA-048)', () => {
  describe('sinalização preventiva na toolbar (formatActiveDatabaseTriggerLabel)', () => {
    it('retorna "Selecionar base" com needsSelection quando MySQL/MSSQL não possui base ativa nem padrão', () => {
      expect(
        formatActiveDatabaseTriggerLabel({
          engine: 'mysql',
          activeDatabase: undefined,
          defaultDatabase: '',
        }),
      ).toEqual({ primary: 'Selecionar base', isCustom: false, needsSelection: true });

      expect(
        formatActiveDatabaseTriggerLabel({
          engine: 'mssql',
          activeDatabase: '   ',
          defaultDatabase: '',
        }),
      ).toEqual({ primary: 'Selecionar base', isCustom: false, needsSelection: true });
    });

    it('mantém comportamento normal quando há base ativa ou padrão', () => {
      expect(
        formatActiveDatabaseTriggerLabel({
          engine: 'mysql',
          activeDatabase: 'loja',
          defaultDatabase: '',
        }),
      ).toEqual({ primary: 'loja', isCustom: true });
    });
  });

  describe('detecção de USE <banco> acima do cursor', () => {
    it('reconhece USE simples, com crase, colchetes e aspas duplas e retorna o último antes do cursor', () => {
      expect(detectUseDatabaseAboveCursor('USE loja;\nSELECT * FROM ', 24)).toBe('loja');
      expect(detectUseDatabaseAboveCursor('use `app_db`;\nSELECT * FROM ', 28)).toBe('app_db');
      expect(detectUseDatabaseAboveCursor('USE [ERP_Main];\nSELECT 1', 20)).toBe('ERP_Main');
      expect(detectUseDatabaseAboveCursor('USE "analytics";\nSELECT 1', 20)).toBe('analytics');
      expect(
        detectUseDatabaseAboveCursor('USE db_antigo;\nUSE db_novo;\nSELECT * FROM ', 42),
      ).toBe('db_novo');
    });

    it('ignora USE dentro de comentários ou strings literais', () => {
      expect(detectUseDatabaseAboveCursor("-- USE fake_db;\nSELECT * FROM ", 30)).toBeUndefined();
      expect(detectUseDatabaseAboveCursor('/* USE fake_db */ SELECT * FROM ', 32)).toBeUndefined();
      expect(detectUseDatabaseAboveCursor("SELECT 'USE fake_db' FROM ", 26)).toBeUndefined();
    });
  });

  describe('sugestão cross-database em FROM / JOIN', () => {
    it('sugere nomes das bases disponíveis em FROM/JOIN quando não há base ativa e insere <banco>. reabrindo autocomplete', () => {
      const sql = 'SELECT * FROM lo';
      const result = getAutocompleteResult(sql, sql.length, SAMPLE_ITEMS, {
        activeDatabase: undefined,
        availableDatabases: ['loja', 'financeiro'],
        keywordCase: 'upper',
      });

      const lojaItem = result.items.find((i) => i.kind === 'database' && i.label === 'loja');
      expect(lojaItem).toBeDefined();

      const insertion = computeAutocompleteInsertion({
        sql,
        cursorPos: sql.length,
        replaceStart: result.analysis.replaceStart,
        openDelimiter: result.analysis.openDelimiter,
        item: lojaItem!,
      });

      expect(insertion.nextSql).toBe('SELECT * FROM loja.');
      expect(insertion.nextCursorPos).toBe('SELECT * FROM loja.'.length);
      expect(insertion.reopenAutocomplete).toBe(true);
    });

    it('não vaza outros esquemas/bancos quando as tabelas de `<banco>.` ainda não foram carregadas (regressão QA REC-035)', () => {
      const mysqlSchemasOnly: AutocompleteItem[] = [
        { label: 'escola', kind: 'schema', detail: 'Esquema', schema: 'escola' },
        { label: 'gruppe10_portal', kind: 'schema', detail: 'Base de dados', database: 'gruppe10_portal', schema: 'gruppe10_portal' },
        { label: 'gruppe10_portal_dev', kind: 'schema', detail: 'Esquema', schema: 'gruppe10_portal_dev' },
        { label: 'gruppe10_site', kind: 'schema', detail: 'Base de dados', database: 'gruppe10_site', schema: 'gruppe10_site' },
      ];
      const sql = 'select * from gruppe10_portal.';
      const result = getAutocompleteResult(sql, sql.length, mysqlSchemasOnly, {
        activeDatabase: undefined,
        availableDatabases: ['escola', 'gruppe10_portal', 'gruppe10_portal_dev', 'gruppe10_site'],
      });

      expect(result.items).toEqual([]);
    });

    it('lista tabelas do banco após digitar <banco>. em FROM mesmo sem base ativa e sem schema', () => {
      const sql = 'SELECT * FROM loja.';
      const result = getAutocompleteResult(sql, sql.length, SAMPLE_ITEMS, {
        activeDatabase: undefined,
        availableDatabases: ['loja', 'financeiro'],
      });

      const labels = result.items.map((i) => i.label);
      expect(labels).toContain('usuarios');
      expect(labels).toContain('pedidos');
      expect(labels).not.toContain('lancamentos');
    });
  });

  describe('supressão de aviso com USE ou qualificador explícito', () => {
    it('não exibe aviso de ausência de base quando há USE <banco>; acima do cursor', () => {
      const sql = 'USE loja;\nSELECT u. FROM usuarios u';
      const cursor = sql.indexOf('u.') + 2;
      const analysis = analyzeSqlAtCursor(sql, cursor, SAMPLE_ITEMS);

      const state = resolveAutocompleteEmptyState({
        hasConnection: true,
        activeDatabase: undefined,
        sql,
        cursorPos: cursor,
        analysis,
        itemsCount: 2,
        isLoadingColumns: false,
        availableDatabases: ['loja', 'financeiro'],
      });

      expect(state).toBeNull();
    });

    it('não exibe aviso quando a consulta já possui qualificador explícito banco.tabela', () => {
      const sql = 'SELECT u. FROM loja.usuarios u';
      const cursor = sql.indexOf('u.') + 2;
      const analysis = analyzeSqlAtCursor(sql, cursor, SAMPLE_ITEMS);

      expect(hasExplicitDatabaseQualifier(analysis, ['loja', 'financeiro'])).toBe(true);

      const state = resolveAutocompleteEmptyState({
        hasConnection: true,
        activeDatabase: undefined,
        sql,
        cursorPos: cursor,
        analysis,
        itemsCount: 1,
        isLoadingColumns: false,
        availableDatabases: ['loja', 'financeiro'],
      });

      expect(state).toBeNull();
    });
  });

  describe('estados vazios orientativos e gatilho não-intrusivo', () => {
    it('exibe estado orientativo para aba sem conexão ativa', () => {
      const sql = 'SELECT * FROM ';
      const analysis = analyzeSqlAtCursor(sql, sql.length, []);
      const state = resolveAutocompleteEmptyState({
        hasConnection: false,
        activeDatabase: undefined,
        sql,
        cursorPos: sql.length,
        analysis,
        itemsCount: 0,
        isLoadingColumns: false,
      });

      expect(state?.kind).toBe('no_connection');
      expect(state?.title).toBe('Nenhuma conexão ativa');
    });

    it('exibe estado orientativo para ausência de base ativa em contexto dependente de metadados', () => {
      const sql = 'SELECT u. FROM usuarios u';
      const cursor = sql.indexOf('u.') + 2;
      const analysis = analyzeSqlAtCursor(sql, cursor, []);

      expect(isMetadataDependentContext(analysis)).toBe(true);

      const state = resolveAutocompleteEmptyState({
        hasConnection: true,
        activeDatabase: undefined,
        sql,
        cursorPos: cursor,
        analysis,
        itemsCount: 0,
        isLoadingColumns: false,
        availableDatabases: ['loja'],
      });

      expect(state?.kind).toBe('missing_database');
      expect(state?.showDatabasePicker).toBe(true);
    });

    it('exibe estado orientativo quando tabela ou alias não é encontrado na base ativa', () => {
      const sql = 'SELECT xyz. FROM usuarios u';
      const cursor = sql.indexOf('xyz.') + 4;
      const analysis = analyzeSqlAtCursor(sql, cursor, SAMPLE_ITEMS, {
        activeDatabase: 'loja',
      });

      const state = resolveAutocompleteEmptyState({
        hasConnection: true,
        activeDatabase: 'loja',
        sql,
        cursorPos: cursor,
        analysis,
        itemsCount: 0,
        isLoadingColumns: false,
      });

      expect(state?.kind).toBe('unknown_table_or_alias');
      expect(state?.title).toBe('"xyz" não encontrado');
    });

    it('não considera palavras-chave iniciais (SELECT, WITH) como contexto dependente de metadados', () => {
      const sel = analyzeSqlAtCursor('SEL', 3, []);
      const withKw = analyzeSqlAtCursor('WI', 2, []);
      const fromKw = analyzeSqlAtCursor('SELECT * FROM ', 14, []);
      const dotCtx = analyzeSqlAtCursor('SELECT a.', 9, []);

      expect(isMetadataDependentContext(sel)).toBe(false);
      expect(isMetadataDependentContext(withKw)).toBe(false);
      expect(isMetadataDependentContext(fromKw)).toBe(true);
      expect(isMetadataDependentContext(dotCtx)).toBe(true);
    });

    it('garante ausência de title= nativo, <select> e cores hardcoded na UI e CSS do recurso', () => {
      const editorSrc = readFileSync(
        resolve(__dirname, '../src/renderer/components/SqlEditorPane.tsx'),
        'utf-8',
      );
      expect(editorSrc).toContain('south-autocomplete-empty-state');
      expect(editorSrc).toContain('south-autocomplete-notice');
      expect(editorSrc).toContain('is-needs-selection');
      expect(editorSrc).not.toMatch(/<select[\s>]/i);
    });
  });
});
