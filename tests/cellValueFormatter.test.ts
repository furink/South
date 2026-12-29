import { describe, expect, it } from 'vitest';
import {
  clampAuxPanelWidth,
  DEFAULT_AUX_PANEL_WIDTHS,
  MIN_AUX_PANEL_WIDTH,
  MIN_RESULTS_GRID_WIDTH,
} from '../src/renderer/components/ResultsAuxPanel';
import {
  buildJsonPath,
  convertValueToRawText,
  describeValueSize,
  detectCellValueFormat,
  findJsonMatches,
  findTextMatches,
  formatBinaryHex,
  formatCellValueForCopy,
  formatDateWithMask,
  formatJsonCompact,
  formatJsonPretty,
  formatXmlPretty,
  isLikelyHtml,
  isLikelyXml,
  parseDateComponents,
  resolveEffectiveFormat,
  splitTextByMatches,
  toByteArray,
  tryParseJson,
} from '../src/renderer/utils/cellValueFormatter';

describe('cellValueFormatter — detecção automática', () => {
  it('identifica valores nulos/indefinidos como null', () => {
    expect(detectCellValueFormat(null)).toBe('null');
    expect(detectCellValueFormat(undefined)).toBe('null');
  });

  it('identifica objetos, arrays e strings JSON válidas', () => {
    expect(detectCellValueFormat({ id: 1 })).toBe('json');
    expect(detectCellValueFormat([1, 2, 3])).toBe('json');
    expect(detectCellValueFormat('{"nome":"South","ativo":true}')).toBe('json');
    expect(detectCellValueFormat('  [10, 20, 30]  ')).toBe('json');
  });

  it('identifica datas em formatos ISO, brasileiros e compactos', () => {
    expect(detectCellValueFormat(new Date(2026, 11, 29, 14, 30, 5))).toBe('date');
    expect(detectCellValueFormat('2026-12-29')).toBe('date');
    expect(detectCellValueFormat('2026-12-29T14:30:05.000Z')).toBe('date');
    expect(detectCellValueFormat('29/12/2026')).toBe('date');
    expect(detectCellValueFormat('29-12-2026 14:30:05')).toBe('date');
    expect(detectCellValueFormat('20261229')).toBe('date');
  });

  it('não confunde números comuns ou textos aleatórios com data ou JSON', () => {
    expect(detectCellValueFormat(12345)).toBe('text');
    expect(detectCellValueFormat('12345')).toBe('text');
    expect(detectCellValueFormat('20269999')).toBe('text');
    expect(detectCellValueFormat('{invalido')).toBe('text');
    expect(detectCellValueFormat('Relatório financeiro anual')).toBe('text');
  });

  it('diferencia corretamente XML e HTML', () => {
    const xml = '<?xml version="1.0"?><pedido><id>10</id></pedido>';
    const xmlNoDecl = '<nfe><numero>42</numero></nfe>';
    const html = '<!DOCTYPE html><html><body><h1>Olá</h1></body></html>';
    const htmlSnippet = '<div class="card"><p>Texto</p></div>';

    expect(isLikelyXml(xml)).toBe(true);
    expect(isLikelyXml(xmlNoDecl)).toBe(true);
    expect(isLikelyHtml(xml)).toBe(false);
    expect(detectCellValueFormat(xml)).toBe('xml');
    expect(detectCellValueFormat(xmlNoDecl)).toBe('xml');

    expect(isLikelyHtml(html)).toBe(true);
    expect(isLikelyHtml(htmlSnippet)).toBe(true);
    expect(detectCellValueFormat(html)).toBe('html');
    expect(detectCellValueFormat(htmlSnippet)).toBe('html');
  });

  it('identifica dados binários em Uint8Array, ArrayBuffer, Buffer serializado e string de controle', () => {
    expect(detectCellValueFormat(new Uint8Array([1, 2, 3]))).toBe('binary');
    expect(detectCellValueFormat(new Uint8Array([65, 66]).buffer)).toBe('binary');
    expect(detectCellValueFormat({ type: 'Buffer', data: [72, 105] })).toBe('binary');
    expect(detectCellValueFormat('abc\x00def')).toBe('binary');
  });

  it('respeita seleção manual em resolveEffectiveFormat', () => {
    expect(resolveEffectiveFormat('2026-12-29', 'auto')).toBe('date');
    expect(resolveEffectiveFormat('2026-12-29', 'text')).toBe('text');
    expect(resolveEffectiveFormat(null, 'json')).toBe('null');
  });
});

describe('cellValueFormatter — JSON', () => {
  it('formata bonito, compacta e constrói caminhos JSONPath', () => {
    const raw = '{"items":[{"valor":42,"nome-completo":"Ana"}]}';
    const pretty = formatJsonPretty(raw);
    expect(pretty).toContain('\n  "items": [');
    expect(formatJsonCompact(pretty)).toBe(raw);
    expect(buildJsonPath('$', 'items')).toBe('$.items');
    expect(buildJsonPath('$.items', 0)).toBe('$.items[0]');
    expect(buildJsonPath('$.items[0]', 'valor')).toBe('$.items[0].valor');
    expect(buildJsonPath('$.items[0]', 'nome-completo')).toBe("$.items[0]['nome-completo']");
  });

  it('retorna ok: false para JSON inválido e não confunde Date/binário com JSON', () => {
    expect(tryParseJson('{"ok": }').ok).toBe(false);
    expect(tryParseJson(new Date()).ok).toBe(false);
    expect(tryParseJson(new Uint8Array([1, 2])).ok).toBe(false);
  });

  it('localiza chaves e valores recursivamente na busca interna JSON', () => {
    const data = {
      cliente: { nome: 'South Sistemas', status: 'ATIVO' },
      itens: [{ sku: 'A-1', descricao: 'Item ativo' }],
    };
    const matches = findJsonMatches(data, 'ativo');
    expect(matches).toEqual([
      { path: '$.cliente.status', target: 'value', preview: 'ATIVO' },
      { path: '$.itens[0].descricao', target: 'value', preview: 'Item ativo' },
    ]);

    const keyMatches = findJsonMatches(data, 'STATUS', { caseSensitive: true });
    expect(keyMatches).toHaveLength(0);

    const keyMatchesInsensitive = findJsonMatches(data, 'STATUS');
    expect(keyMatchesInsensitive).toEqual([
      { path: '$.cliente.status', target: 'key', preview: 'status' },
    ]);
  });
});

describe('cellValueFormatter — Data e Hora', () => {
  it('formata em todas as máscaras suportadas sem deslocamento de fuso em strings ISO', () => {
    const iso = '2026-12-29T14:30:05.000Z';
    expect(formatDateWithMask(iso, 'DD-MM-YYYY')).toBe('29-12-2026');
    expect(formatDateWithMask(iso, 'DD/MM/YYYY')).toBe('29/12/2026');
    expect(formatDateWithMask(iso, 'DD/MM/YY')).toBe('29/12/26');
    expect(formatDateWithMask(iso, 'DD-MM-YYYY HH:mm:ss')).toBe('29-12-2026 14:30:05');
    expect(formatDateWithMask(iso, 'DD/MM/YYYY HH:mm:ss')).toBe('29/12/2026 14:30:05');
    expect(formatDateWithMask(iso, 'YYYYMMDD')).toBe('20261229');
    expect(formatDateWithMask(iso, 'YYYY-MM-DD')).toBe('2026-12-29');
  });

  it('converte formatos legados YYYYMMDD e brasileiros DD/MM/YY', () => {
    expect(formatDateWithMask('20261229', 'DD/MM/YYYY')).toBe('29/12/2026');
    expect(formatDateWithMask('29/12/26', 'YYYYMMDD')).toBe('20261229');
    expect(formatDateWithMask('20261229091530', 'DD/MM/YYYY HH:mm:ss')).toBe('29/12/2026 09:15:30');
  });

  it('valida datas inválidas e anos bissextos', () => {
    expect(parseDateComponents('2024-02-29')).not.toBeNull();
    expect(parseDateComponents('2026-02-29')).toBeNull();
    expect(parseDateComponents('32/01/2026')).toBeNull();
    expect(parseDateComponents('2026-13-01')).toBeNull();
  });

  it('aceita timestamp numérico apenas quando explicitamente habilitado', () => {
    const tsSeconds = Date.UTC(2026, 11, 29, 12, 0, 0) / 1000;
    expect(parseDateComponents(tsSeconds)).toBeNull();
    expect(parseDateComponents(tsSeconds, { allowNumericTimestamp: true })).not.toBeNull();
  });
});

describe('cellValueFormatter — XML, Binário e cópia', () => {
  it('indenta XML preservando declarações, comentários e tags curtas na mesma linha', () => {
    const raw =
      '<?xml version="1.0"?><!-- nota --><pedido><id>10</id><item codigo="X"/><obs>ok</obs></pedido>';
    const formatted = formatXmlPretty(raw, 2);
    expect(formatted).toContain('<?xml version="1.0"?>');
    expect(formatted).toContain('<!-- nota -->');
    expect(formatted).toContain('  <id>10</id>');
    expect(formatted).toContain('  <item codigo="X"/>');
    expect(formatted).toContain('</pedido>');
  });

  it('gera representação hexadecimal com offset e ASCII legível', () => {
    const bytes = new Uint8Array([0x4f, 0x6c, 0x61, 0x00, 0x21]); // "Ola\0!"
    const dump = formatBinaryHex(bytes, 8);
    expect(dump.totalBytes).toBe(5);
    expect(dump.truncated).toBe(false);
    expect(dump.lines).toHaveLength(1);
    expect(dump.lines[0].offset).toBe('00000000');
    expect(dump.lines[0].hex.startsWith('4F 6C 61 00 21')).toBe(true);
    expect(dump.lines[0].ascii).toBe('Ola.!');
  });

  it('sinaliza truncamento quando binário excede limite configurado', () => {
    const dump = formatBinaryHex(new Uint8Array(64), 16, 32);
    expect(dump.totalBytes).toBe(64);
    expect(dump.truncated).toBe(true);
    expect(dump.lines).toHaveLength(2);
  });

  it('converte Buffer serializado para Uint8Array e descreve tamanhos', () => {
    const arr = toByteArray({ type: 'Buffer', data: [65, 66, 67] });
    expect(arr).toBeInstanceOf(Uint8Array);
    expect(Array.from(arr ?? [])).toEqual([65, 66, 67]);
    expect(describeValueSize(arr)).toBe('3 bytes');
    expect(describeValueSize('South')).toBe('5 caracteres');
    expect(describeValueSize(null)).toBe('Vazio');
  });

  it('prepara valor de cópia respeitando o modo e máscara selecionados', () => {
    expect(
      formatCellValueForCopy({
        value: '{"a": 1, "b": 2}',
        effectiveFormat: 'json',
        jsonViewMode: 'compact',
        dateMask: 'DD/MM/YYYY',
      }),
    ).toBe('{"a":1,"b":2}');

    expect(
      formatCellValueForCopy({
        value: '2026-12-29',
        effectiveFormat: 'date',
        jsonViewMode: 'pretty',
        dateMask: 'YYYYMMDD',
      }),
    ).toBe('20261229');

    expect(convertValueToRawText(true)).toBe('Verdadeiro');
    expect(convertValueToRawText(false)).toBe('Falso');
  });
});

describe('cellValueFormatter — busca interna em texto', () => {
  it('encontra ocorrências com contagem, número de linha e segmentação correta', () => {
    const sample = 'Linha um\nSouth cliente\nSOUTH servidor';
    const result = findTextMatches(sample, 'south');
    expect(result.totalFound).toBe(2);
    expect(result.truncated).toBe(false);
    expect(result.matches[0].line).toBe(2);
    expect(result.matches[1].line).toBe(3);

    const sensitive = findTextMatches(sample, 'SOUTH', { caseSensitive: true });
    expect(sensitive.totalFound).toBe(1);
    expect(sensitive.matches[0].line).toBe(3);

    const segments = splitTextByMatches(sample, result.matches);
    expect(segments.filter((seg) => seg.isMatch)).toHaveLength(2);
    expect(segments.map((seg) => seg.text).join('')).toBe(sample);
  });

  it('limita matches armazenados mantendo contagem total', () => {
    const repeated = 'a '.repeat(20);
    const result = findTextMatches(repeated, 'a', { maxMatches: 5 });
    expect(result.matches).toHaveLength(5);
    expect(result.totalFound).toBe(20);
    expect(result.truncated).toBe(true);
  });
});

describe('ResultsAuxPanel — clamp de redimensionamento', () => {
  it('respeita largura mínima e reserva espaço mínimo para a grade', () => {
    expect(clampAuxPanelWidth(100, 900)).toBe(MIN_AUX_PANEL_WIDTH);
    expect(clampAuxPanelWidth(850, 900)).toBe(900 - MIN_RESULTS_GRID_WIDTH);
    expect(clampAuxPanelWidth(420, 900)).toBe(420);
    expect(clampAuxPanelWidth(Number.NaN, 900)).toBe(DEFAULT_AUX_PANEL_WIDTHS.calc);
  });
});
