import type { SqlSemanticToken } from './sqlSemanticHighlight';

export const VALID_INDENT_RAINBOW_STEPS = [2, 3, 4] as const;
export const INDENT_RAINBOW_COLOR_COUNT = 7;

export type IndentRainbowStep = (typeof VALID_INDENT_RAINBOW_STEPS)[number];
export type IndentRainbowIntensity = 'soft' | 'normal' | 'vibrant';
export type IndentRainbowDisplayMode = 'bands-with-guide' | 'bands' | 'guides';

export const INDENT_RAINBOW_INTENSITIES: readonly IndentRainbowIntensity[] = [
  'soft',
  'normal',
  'vibrant',
] as const;

export const INDENT_RAINBOW_DISPLAY_MODES: readonly IndentRainbowDisplayMode[] = [
  'bands-with-guide',
  'bands',
  'guides',
] as const;

export function isIndentRainbowIntensity(value: unknown): value is IndentRainbowIntensity {
  return (
    typeof value === 'string' &&
    INDENT_RAINBOW_INTENSITIES.includes(value as IndentRainbowIntensity)
  );
}

export function isIndentRainbowDisplayMode(value: unknown): value is IndentRainbowDisplayMode {
  return (
    typeof value === 'string' &&
    INDENT_RAINBOW_DISPLAY_MODES.includes(value as IndentRainbowDisplayMode)
  );
}

export interface IndentRainbowSegment {
  text: string;
  kind: 'indent' | 'misaligned' | 'plain';
  /** Nível de 0 a 6 na sequência literal do arco-íris (vermelho a violeta). */
  level?: number;
}

export interface IndentRainbowTokenPiece {
  value: string;
  tokenType: SqlSemanticToken['type'];
  isOccurrenceHighlight?: boolean;
  warning?: SqlSemanticToken['warning'];
  indentKind?: 'indent' | 'misaligned';
  indentLevel?: number;
}

export interface DecorateIndentRainbowOptions {
  enabled: boolean;
  step: number;
  highlightMisaligned: boolean;
}

/**
 * Normaliza o passo de indentação garantindo um valor inteiro seguro >= 1.
 */
export function normalizeIndentRainbowStep(step: number): number {
  if (!Number.isFinite(step) || step < 1) return 2;
  return Math.max(1, Math.round(step));
}

/**
 * Calcula as faixas de indentação a partir da coluna 0 de uma linha (ou trecho inicial de linha).
 * Espaços são fatiados em blocos completos do passo configurado e tabulações avançam um nível completo.
 */
export function computeLineIndentSegments(
  line: string,
  step: number,
  highlightMisaligned: boolean,
): { segments: IndentRainbowSegment[]; isMisaligned: boolean } {
  if (!line) {
    return { segments: [], isMisaligned: false };
  }

  const safeStep = normalizeIndentRainbowStep(step);
  const segments: IndentRainbowSegment[] = [];
  let i = 0;
  let level = 0;
  let pendingSpaces = '';
  let isMisaligned = false;

  const flushPartialSpaces = () => {
    if (!pendingSpaces) return;
    isMisaligned = true;
    segments.push({
      text: pendingSpaces,
      kind: highlightMisaligned ? 'misaligned' : 'plain',
    });
    pendingSpaces = '';
  };

  while (i < line.length) {
    const ch = line[i];
    if (ch === ' ') {
      pendingSpaces += ch;
      if (pendingSpaces.length === safeStep) {
        segments.push({
          text: pendingSpaces,
          kind: 'indent',
          level: level % INDENT_RAINBOW_COLOR_COUNT,
        });
        pendingSpaces = '';
        level += 1;
      }
      i += 1;
      continue;
    }

    if (ch === '\t') {
      flushPartialSpaces();
      segments.push({
        text: '\t',
        kind: 'indent',
        level: level % INDENT_RAINBOW_COLOR_COUNT,
      });
      level += 1;
      i += 1;
      continue;
    }

    break;
  }

  flushPartialSpaces();

  if (i < line.length) {
    segments.push({
      text: line.slice(i),
      kind: 'plain',
    });
  }

  return { segments, isMisaligned };
}

/**
 * Aplica faixas de Indent-Rainbow apenas aos espaços e tabulações no início das linhas
 * em tokens `plain`, preservando integralmente tokens semânticos, ocorrências e avisos.
 */
export function decorateTokensWithIndentRainbow(
  tokens: readonly SqlSemanticToken[],
  options: DecorateIndentRainbowOptions,
): IndentRainbowTokenPiece[] {
  if (!options.enabled || tokens.length === 0) {
    return tokens.map((token) => ({
      value: token.value,
      tokenType: token.type,
      isOccurrenceHighlight: token.isOccurrenceHighlight,
      warning: token.warning,
    }));
  }

  const safeStep = normalizeIndentRainbowStep(options.step);
  const result: IndentRainbowTokenPiece[] = [];
  let atLineStart = true;

  for (const token of tokens) {
    if (token.type !== 'plain') {
      result.push({
        value: token.value,
        tokenType: token.type,
        isOccurrenceHighlight: token.isOccurrenceHighlight,
        warning: token.warning,
      });
      atLineStart = token.value.endsWith('\n');
      continue;
    }

    const raw = token.value;
    if (!raw) continue;

    let idx = 0;
    while (idx < raw.length) {
      const nlIdx = raw.indexOf('\n', idx);
      const hasNewline = nlIdx !== -1;
      const chunk = hasNewline ? raw.slice(idx, nlIdx) : raw.slice(idx);

      if (chunk.length > 0) {
        if (atLineStart) {
          const { segments } = computeLineIndentSegments(
            chunk,
            safeStep,
            options.highlightMisaligned,
          );
          for (const seg of segments) {
            if (seg.kind === 'indent') {
              result.push({
                value: seg.text,
                tokenType: 'plain',
                isOccurrenceHighlight: token.isOccurrenceHighlight,
                warning: token.warning,
                indentKind: 'indent',
                indentLevel: seg.level,
              });
            } else if (seg.kind === 'misaligned') {
              result.push({
                value: seg.text,
                tokenType: 'plain',
                isOccurrenceHighlight: token.isOccurrenceHighlight,
                warning: token.warning,
                indentKind: 'misaligned',
              });
            } else {
              result.push({
                value: seg.text,
                tokenType: 'plain',
                isOccurrenceHighlight: token.isOccurrenceHighlight,
                warning: token.warning,
              });
            }
          }
          // Se o trecho inteiro era whitespace, o próximo token ainda pode estar no prefixo da linha
          atLineStart = /^[ \t]*$/.test(chunk);
        } else {
          result.push({
            value: chunk,
            tokenType: 'plain',
            isOccurrenceHighlight: token.isOccurrenceHighlight,
            warning: token.warning,
          });
        }
      }

      if (hasNewline) {
        result.push({
          value: '\n',
          tokenType: 'plain',
          isOccurrenceHighlight: token.isOccurrenceHighlight,
          warning: token.warning,
        });
        atLineStart = true;
        idx = nlIdx + 1;
      } else {
        break;
      }
    }
  }

  return result;
}
