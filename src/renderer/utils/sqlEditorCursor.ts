import type { ConnectionEnvironment } from '../../shared/ipc';

export type EditorCursorStyle =
  | 'line'
  | 'block'
  | 'underline'
  | 'line-thin'
  | 'block-outline'
  | 'underline-thin';

export type EditorCursorBlinkStyle = 'blink' | 'smooth' | 'solid';

export type CursorEnvironmentTone = ConnectionEnvironment | 'neutral';

export interface EditorCursorStyleOption {
  value: EditorCursorStyle;
  label: string;
  description: string;
}

export interface EditorCursorBlinkOption {
  value: EditorCursorBlinkStyle;
  label: string;
  description: string;
}

export interface CursorColorTokens {
  cursorColor: string;
  activeLineBg: string;
  activeLineBorder: string;
  blockTextColor: string;
}

export interface CursorLineColumn {
  /** Linha atual (base 1). */
  line: number;
  /** Coluna atual (base 0). */
  column: number;
  /** Caractere sob o cursor (vazio em quebra de linha ou fim do texto). */
  charUnderCursor: string;
}

export interface CustomCursorLayout {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const EDITOR_CURSOR_STYLE_OPTIONS: readonly EditorCursorStyleOption[] = [
  {
    value: 'line',
    label: 'Linha',
    description: 'Barra vertical clássica antes do caractere (padrão)',
  },
  {
    value: 'block',
    label: 'Bloco',
    description: 'Bloco sólido sobre o caractere atual com contraste ajustado',
  },
  {
    value: 'underline',
    label: 'Sublinhado',
    description: 'Traço horizontal sob o caractere atual',
  },
  {
    value: 'line-thin',
    label: 'Linha fina',
    description: 'Barra vertical discreta com espessura reduzida',
  },
  {
    value: 'block-outline',
    label: 'Contorno de bloco',
    description: 'Moldura vazada ao redor do caractere atual',
  },
  {
    value: 'underline-thin',
    label: 'Sublinhado fino',
    description: 'Traço horizontal fino sob o caractere atual',
  },
] as const;

export const EDITOR_CURSOR_BLINK_OPTIONS: readonly EditorCursorBlinkOption[] = [
  {
    value: 'blink',
    label: 'Piscar',
    description: 'Alternância nítida de visibilidade em ritmo regular',
  },
  {
    value: 'smooth',
    label: 'Suave',
    description: 'Transição gradual de opacidade entre aceso e apagado',
  },
  {
    value: 'solid',
    label: 'Sólido',
    description: 'Cursor sempre visível sem animação de piscar',
  },
] as const;

const VALID_CURSOR_STYLES = new Set<EditorCursorStyle>(
  EDITOR_CURSOR_STYLE_OPTIONS.map((opt) => opt.value),
);

const VALID_BLINK_STYLES = new Set<EditorCursorBlinkStyle>(
  EDITOR_CURSOR_BLINK_OPTIONS.map((opt) => opt.value),
);

export function isEditorCursorStyle(value: unknown): value is EditorCursorStyle {
  return typeof value === 'string' && VALID_CURSOR_STYLES.has(value as EditorCursorStyle);
}

export function isEditorCursorBlinkStyle(value: unknown): value is EditorCursorBlinkStyle {
  return typeof value === 'string' && VALID_BLINK_STYLES.has(value as EditorCursorBlinkStyle);
}

/**
 * Resolve o tom semântico de cor do cursor conforme ambiente da conexão e preferência do usuário.
 */
export function resolveCursorEnvironmentTone(params: {
  environment?: ConnectionEnvironment;
  hasConnection: boolean;
  colorByEnvironment: boolean;
}): CursorEnvironmentTone {
  const { environment, hasConnection, colorByEnvironment } = params;
  if (!colorByEnvironment || !hasConnection || !environment) {
    return 'neutral';
  }
  return environment;
}

/**
 * Mapeia o tom semântico do ambiente exclusivamente para tokens CSS do Design System.
 */
export function resolveCursorColorTokens(tone: CursorEnvironmentTone): CursorColorTokens {
  switch (tone) {
    case 'development':
      return {
        cursorColor: 'var(--editor-cursor-dev)',
        activeLineBg: 'var(--editor-active-line-dev)',
        activeLineBorder: 'var(--editor-active-line-border-dev)',
        blockTextColor: 'var(--editor-cursor-block-text-dev)',
      };
    case 'staging':
      return {
        cursorColor: 'var(--editor-cursor-staging)',
        activeLineBg: 'var(--editor-active-line-staging)',
        activeLineBorder: 'var(--editor-active-line-border-staging)',
        blockTextColor: 'var(--editor-cursor-block-text-staging)',
      };
    case 'production':
      return {
        cursorColor: 'var(--editor-cursor-prod)',
        activeLineBg: 'var(--editor-active-line-prod)',
        activeLineBorder: 'var(--editor-active-line-border-prod)',
        blockTextColor: 'var(--editor-cursor-block-text-prod)',
      };
    case 'neutral':
    default:
      return {
        cursorColor: 'var(--editor-cursor-neutral)',
        activeLineBg: 'var(--editor-active-line-neutral)',
        activeLineBorder: 'var(--editor-active-line-border-neutral)',
        blockTextColor: 'var(--editor-cursor-block-text-neutral)',
      };
  }
}

/**
 * Calcula linha (base 1), coluna (base 0) e caractere imediatamente sob o cursor.
 */
export function getCursorLineAndColumn(text: string, selectionStart: number): CursorLineColumn {
  const safePos = Math.max(0, Math.min(selectionStart, text.length));
  const before = text.slice(0, safePos);
  const lastNewline = before.lastIndexOf('\n');
  const line = before.split('\n').length;
  const column = lastNewline === -1 ? safePos : safePos - lastNewline - 1;
  const rawChar = text[safePos] ?? '';
  const charUnderCursor = rawChar === '\n' || rawChar === '\r' ? '' : rawChar;

  return { line, column, charUnderCursor };
}

/**
 * Define quando o cursor customizado deve estar visível (somente focado, sem seleção e fora de IME).
 */
export function shouldShowCustomCursor(params: {
  isFocused: boolean;
  selectionStart: number;
  selectionEnd: number;
  isComposing?: boolean;
}): boolean {
  const { isFocused, selectionStart, selectionEnd, isComposing = false } = params;
  return isFocused && selectionStart === selectionEnd && !isComposing;
}

/**
 * Calcula posição e dimensões do cursor customizado para cada um dos 6 estilos suportados.
 */
export function computeCustomCursorLayout(params: {
  caretTop: number;
  caretLeft: number;
  lineHeight: number;
  charWidth: number;
  style: EditorCursorStyle;
}): CustomCursorLayout {
  const { caretTop, caretLeft, lineHeight, charWidth, style } = params;
  const safeLineHeight = Math.max(1, lineHeight);
  const safeCharWidth = Math.max(1, charWidth);

  switch (style) {
    case 'line-thin':
      return { top: caretTop, left: caretLeft, width: 1, height: safeLineHeight };
    case 'block':
    case 'block-outline':
      return { top: caretTop, left: caretLeft, width: safeCharWidth, height: safeLineHeight };
    case 'underline':
      return {
        top: caretTop + Math.max(0, safeLineHeight - 2),
        left: caretLeft,
        width: safeCharWidth,
        height: 2,
      };
    case 'underline-thin':
      return {
        top: caretTop + Math.max(0, safeLineHeight - 1),
        left: caretLeft,
        width: safeCharWidth,
        height: 1,
      };
    case 'line':
    default:
      return { top: caretTop, left: caretLeft, width: 2, height: safeLineHeight };
  }
}
