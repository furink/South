import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GRID_COPY_FORMAT,
  GRID_COPY_FORMAT_OPTIONS,
  buildGridClipboardPayload,
  buildGridCopyPreview,
  formatCellPlainText,
  formatGridSelection,
  formatSelectionAsCsv,
  formatSelectionAsHtmlTable,
  formatSelectionAsInClause,
  formatSelectionAsInsert,
  formatSelectionAsJson,
  formatSelectionAsMarkdown,
  formatSelectionAsTsv,
  formatSqlLiteral,
  getGridCopyFormatLabel,
  isGridCopyFormat,
} from '../src/renderer/utils/gridCopy';
import { sanitizeSettings } from '../src/renderer/stores/useSettingsStore';

describe('gridCopy', () => {
  it('formata literais SQL com escape seguro de aspas simples', () => {
    expect(formatSqlLiteral(null)).toBe('NULL');
    expect(formatSqlLiteral(undefined)).toBe('NULL');
    expect(formatSqlLiteral(true)).toBe('TRUE');
    expect(formatSqlLiteral(false)).toBe('FALSE');
    expect(formatSqlLiteral(42)).toBe('42');
    expect(formatSqlLiteral(3.14)).toBe('3.14');
    expect(formatSqlLiteral("O'Brien")).toBe("'O''Brien'");
  });

  it('formata cláusula IN (...) deduplicando e ignorando nulos por padrão', () => {
    expect(formatSelectionAsInClause([1, 2, 2, null, 3])).toBe('IN (1, 2, 3)');
    expect(formatSelectionAsInClause(['A', 'B', "C'D", 'A'])).toBe("IN ('A', 'B', 'C''D')");
    expect(formatSelectionAsInClause([null, undefined])).toBe('IN ()');
    expect(formatSelectionAsInClause([1, null, 1], { unique: false, includeNull: true })).toBe(
      'IN (1, NULL, 1)',
    );
  });

  it('formata seleção como CSV com escape RFC 4180', () => {
    const csv = formatSelectionAsCsv(
      ['id', 'descricao'],
      [
        [1, 'Simples'],
        [2, 'Com, vírgula e "aspas"'],
        [3, null],
      ],
    );
    expect(csv).toBe('id,descricao\n1,Simples\n2,"Com, vírgula e ""aspas"""\n3,');
  });

  it('formata seleção como JSON estruturado', () => {
    const json = formatSelectionAsJson(
      ['id', 'nome'],
      [
        [1, 'Alice'],
        [2, null],
      ],
    );
    expect(JSON.parse(json)).toEqual([
      { id: 1, nome: 'Alice' },
      { id: 2, nome: null },
    ]);
  });

  it('formata seleção como tabela Markdown escapando pipes e quebras de linha', () => {
    const md = formatSelectionAsMarkdown(
      ['id', 'obs'],
      [
        [1, 'A|B'],
        [2, 'linha 1\nlinha 2'],
        [3, null],
      ],
    );
    expect(md).toBe(
      '| id | obs |\n| --- | --- |\n| 1 | A\\|B |\n| 2 | linha 1 linha 2 |\n| 3 | NULL |',
    );
  });

  it('formata seleção como comandos INSERT', () => {
    const sql = formatSelectionAsInsert(
      ['id', 'nome', 'ativo'],
      [
        [1, "Ana's", true],
        [2, null, false],
      ],
      'usuarios',
    );
    expect(sql).toBe(
      "INSERT INTO usuarios (id, nome, ativo) VALUES (1, 'Ana''s', TRUE);\n" +
        'INSERT INTO usuarios (id, nome, ativo) VALUES (2, NULL, FALSE);',
    );
  });

  it('despacha corretamente pelo helper formatGridSelection', () => {
    expect(formatGridSelection('in', ['id'], [[10], [20]], [10, 20])).toBe('IN (10, 20)');
    expect(formatGridSelection('tsv', ['a', 'b'], [[1, 2]], [1, 2])).toBe('a\tb\n1\t2');
    expect(formatGridSelection('table', ['a', 'b'], [[1, 2]], [1, 2])).toBe('1\t2');
    expect(formatGridSelection('table-headers', ['a', 'b'], [[1, 2]], [1, 2])).toBe('a\tb\n1\t2');
  });

  it('formata célula única em texto puro sem cabeçalho', () => {
    expect(formatCellPlainText(null)).toBe('');
    expect(formatCellPlainText(undefined)).toBe('');
    expect(formatCellPlainText(72108)).toBe('72108');
    expect(formatCellPlainText('OS-013022-26')).toBe('OS-013022-26');
  });

  it('gera tabela HTML formatada com escape seguro e fallback TSV', () => {
    const htmlNoHeader = formatSelectionAsHtmlTable(
      ['id', 'obs'],
      [
        [1, '<b>A & B</b>'],
        [2, null],
      ],
    );
    expect(htmlNoHeader).toContain('<table border="1" style="border-collapse:collapse;">');
    expect(htmlNoHeader).not.toContain('<thead>');
    expect(htmlNoHeader).toContain('&lt;b&gt;A &amp; B&lt;/b&gt;');
    expect(htmlNoHeader).toContain('</td></tr>');

    const htmlWithHeader = formatSelectionAsHtmlTable(['id', 'obs'], [[1, 'ok']], {
      includeHeaders: true,
    });
    expect(htmlWithHeader).toContain('<thead><tr>');
    expect(htmlWithHeader).toContain('>id</th>');
    expect(htmlWithHeader).toContain('>obs</th>');

    expect(formatSelectionAsTsv(['id', 'obs'], [[1, 'ok']], { includeHeaders: false })).toBe('1\tok');
    expect(formatSelectionAsTsv(['id', 'obs'], [[1, 'ok']], { includeHeaders: true })).toBe(
      'id\tobs\n1\tok',
    );
  });

  it('monta payload rico (HTML + texto) para cópia como tabela', () => {
    const payload = buildGridClipboardPayload('table', ['id', 'nome'], [[1, 'Ana']], [1, 'Ana']);
    expect(payload.text).toBe('1\tAna');
    expect(payload.html).toContain('<table');
    expect(payload.html).not.toContain('<thead>');

    const payloadHeaders = buildGridClipboardPayload(
      'table-headers',
      ['id', 'nome'],
      [[1, 'Ana']],
      [1, 'Ana'],
    );
    expect(payloadHeaders.text).toBe('id\tnome\n1\tAna');
    expect(payloadHeaders.html).toContain('<thead>');

    const csvPayload = buildGridClipboardPayload('csv', ['id'], [[1]], [1]);
    expect(csvPayload.html).toBeUndefined();
    expect(csvPayload.text).toBe('id\n1');
  });

  it('expõe catálogo único GRID_COPY_FORMAT_OPTIONS, type guard e rótulos', () => {
    expect(DEFAULT_GRID_COPY_FORMAT).toBe('table');
    expect(GRID_COPY_FORMAT_OPTIONS.map((o) => o.value)).toEqual([
      'table',
      'table-headers',
      'in',
      'csv',
      'tsv',
      'json',
      'markdown',
      'insert',
    ]);
    expect(isGridCopyFormat('json')).toBe(true);
    expect(isGridCopyFormat('xml')).toBe(false);
    expect(getGridCopyFormatLabel('in')).toBe('Cláusula IN (...)');
  });

  it('gera prévia ao vivo 2×2 e respeita célula única em texto puro', () => {
    const jsonPreview = buildGridCopyPreview('json');
    expect(JSON.parse(jsonPreview)).toEqual([
      { cliente: 'Ana Silva', status: 'Ativo' },
      { cliente: 'Bruno Lima', status: 'Pendente' },
    ]);
    expect(buildGridCopyPreview('json', { singleCellOnly: true, singleCellPlainText: true })).toBe(
      'Ana Silva',
    );
    expect(
      JSON.parse(
        buildGridCopyPreview('json', { singleCellOnly: true, singleCellPlainText: false }),
      ),
    ).toEqual([{ cliente: 'Ana Silva' }]);
  });

  it('persiste e sanitiza defaultCopyFormat e copySingleCellPlainText no useSettingsStore', () => {
    const valid = sanitizeSettings({
      editor: { defaultCopyFormat: 'markdown', copySingleCellPlainText: false },
    });
    expect(valid.editor.defaultCopyFormat).toBe('markdown');
    expect(valid.editor.copySingleCellPlainText).toBe(false);

    const invalid = sanitizeSettings({
      editor: { defaultCopyFormat: 'formato_invalido', copySingleCellPlainText: 'sim' },
    });
    expect(invalid.editor.defaultCopyFormat).toBe('table');
    expect(invalid.editor.copySingleCellPlainText).toBe(true);
  });
});
