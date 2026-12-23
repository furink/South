import { describe, expect, it } from 'vitest';
import { tokenizeSqlSemantic } from '../src/renderer/utils/sqlSemanticHighlight';
import {
  computeLineIndentSegments,
  decorateTokensWithIndentRainbow,
  normalizeIndentRainbowStep,
} from '../src/renderer/utils/sqlIndentRainbow';

describe('sqlIndentRainbow', () => {
  it('normaliza passo inválido para padrão seguro', () => {
    expect(normalizeIndentRainbowStep(0)).toBe(2);
    expect(normalizeIndentRainbowStep(-3)).toBe(2);
    expect(normalizeIndentRainbowStep(Number.NaN)).toBe(2);
    expect(normalizeIndentRainbowStep(4)).toBe(4);
  });

  it('divide espaços em 7 faixas literais do arco-íris e reinicia o ciclo', () => {
    const line = ' '.repeat(18) + 'select';
    const { segments, isMisaligned } = computeLineIndentSegments(line, 2, true);

    expect(isMisaligned).toBe(false);
    const indentLevels = segments.filter((s) => s.kind === 'indent').map((s) => s.level);
    expect(indentLevels).toEqual([0, 1, 2, 3, 4, 5, 6, 0, 1]);
    expect(segments[segments.length - 1]).toEqual({ text: 'select', kind: 'plain' });
  });

  it('respeita passo configurável (3 e 4 espaços)', () => {
    const r3 = computeLineIndentSegments('      col', 3, true);
    expect(r3.isMisaligned).toBe(false);
    expect(r3.segments).toEqual([
      { text: '   ', kind: 'indent', level: 0 },
      { text: '   ', kind: 'indent', level: 1 },
      { text: 'col', kind: 'plain' },
    ]);

    const r4 = computeLineIndentSegments('        col', 4, true);
    expect(r4.isMisaligned).toBe(false);
    expect(r4.segments).toEqual([
      { text: '    ', kind: 'indent', level: 0 },
      { text: '    ', kind: 'indent', level: 1 },
      { text: 'col', kind: 'plain' },
    ]);
  });

  it('sinaliza indentação desalinhada apenas quando highlightMisaligned está ativo', () => {
    const on = computeLineIndentSegments('   id', 2, true);
    expect(on.isMisaligned).toBe(true);
    expect(on.segments).toEqual([
      { text: '  ', kind: 'indent', level: 0 },
      { text: ' ', kind: 'misaligned' },
      { text: 'id', kind: 'plain' },
    ]);

    const off = computeLineIndentSegments('   id', 2, false);
    expect(off.isMisaligned).toBe(true);
    expect(off.segments).toEqual([
      { text: '  ', kind: 'indent', level: 0 },
      { text: ' ', kind: 'plain' },
      { text: 'id', kind: 'plain' },
    ]);
  });

  it('trata tabulações como nível completo e fecha espaços parciais anteriores como desalinhados', () => {
    const pureTabs = computeLineIndentSegments('\t\tfrom', 2, true);
    expect(pureTabs.isMisaligned).toBe(false);
    expect(pureTabs.segments).toEqual([
      { text: '\t', kind: 'indent', level: 0 },
      { text: '\t', kind: 'indent', level: 1 },
      { text: 'from', kind: 'plain' },
    ]);

    const mixed = computeLineIndentSegments(' \twhere', 2, true);
    expect(mixed.isMisaligned).toBe(true);
    expect(mixed.segments).toEqual([
      { text: ' ', kind: 'misaligned' },
      { text: '\t', kind: 'indent', level: 0 },
      { text: 'where', kind: 'plain' },
    ]);
  });

  it('lida com linhas vazias e sem indentação', () => {
    expect(computeLineIndentSegments('', 2, true)).toEqual({ segments: [], isMisaligned: false });
    expect(computeLineIndentSegments('select 1', 2, true)).toEqual({
      segments: [{ text: 'select 1', kind: 'plain' }],
      isMisaligned: false,
    });
  });

  it('preserva tokens semânticos e não colore espaços dentro de strings multilinha', () => {
    const sql = [
      'select',
      '  u.id',
      "  , 'linha 1",
      "    linha 2' as txt",
      'from users u',
    ].join('\n');

    const semanticTokens = tokenizeSqlSemantic(sql);
    const decorated = decorateTokensWithIndentRainbow(semanticTokens, {
      enabled: true,
      step: 2,
      highlightMisaligned: true,
    });

    // Reconstrói o texto exato
    expect(decorated.map((p) => p.value).join('')).toBe(sql);

    // Existem faixas coloridas apenas nos prefixos plain
    expect(decorated.some((p) => p.indentKind === 'indent' && p.indentLevel === 0)).toBe(true);
    expect(
      decorated.every((p) => (p.indentKind ? p.tokenType === 'plain' : true)),
    ).toBe(true);

    // String multilinha mantém tipo string sem indentKind
    const stringPiece = decorated.find((p) => p.tokenType === 'string');
    expect(stringPiece?.indentKind).toBeUndefined();
    expect(stringPiece?.value).toContain('    linha 2');

    // Tokens de tabela e alias preservados
    expect(decorated.some((p) => p.tokenType === 'table' && p.value === 'users')).toBe(true);
    expect(decorated.some((p) => p.tokenType === 'alias' && p.value === 'u')).toBe(true);
  });

  it('retorna mapeamento simples quando desativado', () => {
    const sql = 'select\n  u.id\nfrom users u';
    const semanticTokens = tokenizeSqlSemantic(sql);
    const decorated = decorateTokensWithIndentRainbow(semanticTokens, {
      enabled: false,
      step: 2,
      highlightMisaligned: true,
    });

    expect(decorated.length).toBe(semanticTokens.length);
    expect(decorated.some((p) => p.indentKind !== undefined)).toBe(false);
  });
});
