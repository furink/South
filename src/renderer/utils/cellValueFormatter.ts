/**
 * Utilitários puros de detecção, formatação, busca interna e exportação
 * de valores de célula para o Painel de Valor (REC-049 / IDEIA-015).
 *
 * Sem dependências de React, DOM ou módulos nativos Node, permitindo
 * reutilização em outros módulos (Diff de Resultados e Edição Inline)
 * e cobertura integral por testes unitários no Vitest.
 */

import type { SearchableSelectOption } from './searchableSelectUtils';

export type CellValueFormat = 'auto' | 'json' | 'text' | 'date' | 'xml' | 'html' | 'binary';

export type DetectedCellFormat = 'null' | 'json' | 'date' | 'xml' | 'html' | 'binary' | 'text';

export type JsonViewMode = 'pretty' | 'compact' | 'tree';

export type HtmlViewMode = 'code' | 'preview';

export type DateMaskKey =
  | 'DD-MM-YYYY'
  | 'DD/MM/YYYY'
  | 'DD/MM/YY'
  | 'DD-MM-YYYY HH:mm:ss'
  | 'DD/MM/YYYY HH:mm:ss'
  | 'YYYYMMDD'
  | 'YYYY-MM-DD';

export interface DateMaskOption extends SearchableSelectOption<DateMaskKey> {
  example: string;
}

export interface DateComponents {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hours: number; // 0..23
  minutes: number; // 0..59
  seconds: number; // 0..59
  milliseconds: number; // 0..999
  hasTime: boolean;
}

export interface HexDumpLine {
  offset: string;
  hex: string;
  ascii: string;
}

export interface HexDumpResult {
  lines: HexDumpLine[];
  totalBytes: number;
  truncated: boolean;
  text: string;
}

export interface TextMatchRange {
  start: number;
  end: number;
  line: number;
}

export interface TextSearchResult {
  matches: TextMatchRange[];
  totalFound: number;
  truncated: boolean;
}

export interface TextSegment {
  text: string;
  isMatch: boolean;
  matchIndex: number;
}

export interface JsonSearchMatch {
  path: string;
  target: 'key' | 'value';
  preview: string;
}

export interface CellValuePreferences {
  dateMask: DateMaskKey;
  wordWrap: boolean;
  jsonViewMode: JsonViewMode;
  htmlViewMode: HtmlViewMode;
}

export const CELL_VALUE_PREFS_STORAGE_KEY = 'south.results.cellValuePrefs.v1';

export const DEFAULT_CELL_VALUE_PREFS: CellValuePreferences = {
  dateMask: 'DD/MM/YYYY HH:mm:ss',
  wordWrap: true,
  jsonViewMode: 'pretty',
  htmlViewMode: 'code',
};

export const CELL_FORMAT_LABELS: Record<DetectedCellFormat, string> = {
  null: 'Vazio',
  json: 'JSON',
  date: 'Data / Hora',
  xml: 'XML',
  html: 'HTML',
  binary: 'Binário',
  text: 'Texto',
};

export const CELL_FORMAT_OPTIONS: ReadonlyArray<SearchableSelectOption<CellValueFormat>> = [
  { value: 'auto', label: 'Automático' },
  { value: 'text', label: 'Texto' },
  { value: 'json', label: 'JSON' },
  { value: 'date', label: 'Data / Hora' },
  { value: 'xml', label: 'XML' },
  { value: 'html', label: 'HTML' },
  { value: 'binary', label: 'Binário (Hex)' },
];

export const DATE_MASK_OPTIONS: ReadonlyArray<DateMaskOption> = [
  { value: 'DD-MM-YYYY', label: 'DD-MM-YYYY', example: '29-12-2026' },
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY', example: '29/12/2026' },
  { value: 'DD/MM/YY', label: 'DD/MM/YY', example: '29/12/26' },
  { value: 'DD-MM-YYYY HH:mm:ss', label: 'DD-MM-YYYY HH:mm:ss', example: '29-12-2026 14:30:05' },
  { value: 'DD/MM/YYYY HH:mm:ss', label: 'DD/MM/YYYY HH:mm:ss', example: '29/12/2026 14:30:05' },
  { value: 'YYYYMMDD', label: 'YYYYMMDD (Ymd)', example: '20261229' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD', example: '2026-12-29' },
];

const SIMPLE_IDENTIFIER_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

const HTML_TAG_HINT_RE =
  /<!doctype\s+html|<html[\s>]|<head[\s>]|<body[\s>]|<(?:div|span|p|table|thead|tbody|tr|td|th|ul|ol|li|section|article|header|footer|nav|main|form|input|button|select|h[1-6]|a|img|br|hr|style|script)(?:\s|>|\/)/i;

const XML_DECL_RE = /^\s*<\?xml\b/i;

function pad2(num: number): string {
  return String(num).padStart(2, '0');
}

function pad4(num: number): string {
  return String(num).padStart(4, '0');
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

function isValidTime(hours: number, minutes: number, seconds: number): boolean {
  return (
    Number.isInteger(hours) &&
    Number.isInteger(minutes) &&
    Number.isInteger(seconds) &&
    hours >= 0 &&
    hours <= 23 &&
    minutes >= 0 &&
    minutes <= 59 &&
    seconds >= 0 &&
    seconds <= 59
  );
}

function expandTwoDigitYear(yy: number): number {
  return yy <= 69 ? 2000 + yy : 1900 + yy;
}

export function isNullOrUndefinedValue(value: unknown): boolean {
  return value === null || value === undefined;
}

/**
 * Converte representações binárias comuns vindas do IPC/drivers de banco
 * para `Uint8Array`, sem depender do módulo Node `Buffer`.
 */
export function toByteArray(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) {
    return value;
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    'data' in value &&
    (value as { type: unknown }).type === 'Buffer' &&
    Array.isArray((value as { data: unknown }).data)
  ) {
    const rawData = (value as { data: unknown[] }).data;
    if (rawData.every((item) => typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 255)) {
      return Uint8Array.from(rawData as number[]);
    }
  }
  return null;
}

export function isLikelyBinaryString(text: string): boolean {
  if (!text) return false;
  const sampleLength = Math.min(text.length, 512);
  let controlCount = 0;
  for (let i = 0; i < sampleLength; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 0) {
      return true;
    }
    const isControl = (code > 0 && code < 9) || (code > 13 && code < 32) || code === 127;
    if (isControl) {
      controlCount += 1;
    }
  }
  return controlCount / sampleLength > 0.1;
}

export function tryParseJson(value: unknown): { ok: true; data: unknown } | { ok: false } {
  if (isNullOrUndefinedValue(value)) return { ok: false };
  if (value instanceof Date || toByteArray(value) !== null) {
    return { ok: false };
  }
  if (typeof value === 'object') {
    return { ok: true, data: value };
  }
  if (typeof value !== 'string') {
    return { ok: false };
  }
  const trimmed = value.trim();
  if (!trimmed) return { ok: false };
  const first = trimmed[0];
  const last = trimmed[trimmed.length - 1];
  const isObjectOrArray = (first === '{' && last === '}') || (first === '[' && last === ']');
  if (!isObjectOrArray) {
    return { ok: false };
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return { ok: true, data: parsed };
  } catch {
    return { ok: false };
  }
}

export function isLikelyHtml(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || !trimmed.includes('<') || !trimmed.includes('>')) return false;
  if (XML_DECL_RE.test(trimmed)) return false;
  return HTML_TAG_HINT_RE.test(trimmed);
}

export function isLikelyXml(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || !trimmed.startsWith('<') || !trimmed.endsWith('>')) return false;
  if (XML_DECL_RE.test(trimmed)) return true;
  if (HTML_TAG_HINT_RE.test(trimmed)) return false;
  const openTagMatch = /^<([A-Za-z_][\w.:-]*)(?:\s[^>]*)?(\/?)>/.exec(trimmed);
  if (!openTagMatch) return false;
  const rootTag = openTagMatch[1];
  const isSelfClosing = openTagMatch[2] === '/';
  if (isSelfClosing) return true;
  return trimmed.includes(`</${rootTag}>`);
}

export function parseDateComponents(
  value: unknown,
  options?: { allowNumericTimestamp?: boolean },
): DateComponents | null {
  if (isNullOrUndefinedValue(value)) return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const hours = value.getHours();
    const minutes = value.getMinutes();
    const seconds = value.getSeconds();
    const milliseconds = value.getMilliseconds();
    return {
      year: value.getFullYear(),
      month: value.getMonth() + 1,
      day: value.getDate(),
      hours,
      minutes,
      seconds,
      milliseconds,
      hasTime: hours !== 0 || minutes !== 0 || seconds !== 0 || milliseconds !== 0,
    };
  }

  if (typeof value === 'number' && options?.allowNumericTimestamp && Number.isFinite(value)) {
    const abs = Math.abs(value);
    const ms = abs < 1e11 ? value * 1000 : value;
    const parsed = new Date(ms);
    if (Number.isNaN(parsed.getTime())) return null;
    return {
      year: parsed.getFullYear(),
      month: parsed.getMonth() + 1,
      day: parsed.getDate(),
      hours: parsed.getHours(),
      minutes: parsed.getMinutes(),
      seconds: parsed.getSeconds(),
      milliseconds: parsed.getMilliseconds(),
      hasTime: true,
    };
  }

  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return null;

  // ISO / YYYY-MM-DD ou YYYY/MM/DD com hora opcional
  const isoMatch =
    /^(\d{4})([-/.])(\d{2})\2(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i.exec(
      trimmed,
    );
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[3]);
    const day = Number(isoMatch[4]);
    const hasTime = isoMatch[5] !== undefined;
    const hours = hasTime ? Number(isoMatch[5]) : 0;
    const minutes = hasTime ? Number(isoMatch[6]) : 0;
    const seconds = isoMatch[7] !== undefined ? Number(isoMatch[7]) : 0;
    const msRaw = isoMatch[8] ?? '0';
    const milliseconds = Number(msRaw.slice(0, 3).padEnd(3, '0'));
    if (isValidCalendarDate(year, month, day) && isValidTime(hours, minutes, seconds)) {
      return { year, month, day, hours, minutes, seconds, milliseconds, hasTime };
    }
    return null;
  }

  // Formato compacto YYYYMMDD (legado / ERP)
  const ymdMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(trimmed);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    if (year >= 1900 && year <= 2199 && isValidCalendarDate(year, month, day)) {
      return {
        year,
        month,
        day,
        hours: 0,
        minutes: 0,
        seconds: 0,
        milliseconds: 0,
        hasTime: false,
      };
    }
    return null;
  }

  // Formato compacto YYYYMMDDHHmmss
  const ymdHmsMatch = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(trimmed);
  if (ymdHmsMatch) {
    const year = Number(ymdHmsMatch[1]);
    const month = Number(ymdHmsMatch[2]);
    const day = Number(ymdHmsMatch[3]);
    const hours = Number(ymdHmsMatch[4]);
    const minutes = Number(ymdHmsMatch[5]);
    const seconds = Number(ymdHmsMatch[6]);
    if (
      year >= 1900 &&
      year <= 2199 &&
      isValidCalendarDate(year, month, day) &&
      isValidTime(hours, minutes, seconds)
    ) {
      return {
        year,
        month,
        day,
        hours,
        minutes,
        seconds,
        milliseconds: 0,
        hasTime: true,
      };
    }
    return null;
  }

  // Formato brasileiro DD/MM/YYYY ou DD-MM-YYYY ou DD/MM/YY com hora opcional
  const brMatch =
    /^(\d{2})([/-])(\d{2})\2(\d{2}|\d{4})(?:[\sT](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?)?$/.exec(
      trimmed,
    );
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[3]);
    const rawYear = Number(brMatch[4]);
    const year = brMatch[4].length === 2 ? expandTwoDigitYear(rawYear) : rawYear;
    const hasTime = brMatch[5] !== undefined;
    const hours = hasTime ? Number(brMatch[5]) : 0;
    const minutes = hasTime ? Number(brMatch[6]) : 0;
    const seconds = brMatch[7] !== undefined ? Number(brMatch[7]) : 0;
    const msRaw = brMatch[8] ?? '0';
    const milliseconds = Number(msRaw.slice(0, 3).padEnd(3, '0'));
    if (isValidCalendarDate(year, month, day) && isValidTime(hours, minutes, seconds)) {
      return { year, month, day, hours, minutes, seconds, milliseconds, hasTime };
    }
    return null;
  }

  return null;
}

export function formatDateComponents(components: DateComponents, mask: DateMaskKey): string {
  const dd = pad2(components.day);
  const mm = pad2(components.month);
  const yyyy = pad4(components.year);
  const yy = yyyy.slice(-2);
  const hh = pad2(components.hours);
  const min = pad2(components.minutes);
  const ss = pad2(components.seconds);

  switch (mask) {
    case 'DD-MM-YYYY':
      return `${dd}-${mm}-${yyyy}`;
    case 'DD/MM/YYYY':
      return `${dd}/${mm}/${yyyy}`;
    case 'DD/MM/YY':
      return `${dd}/${mm}/${yy}`;
    case 'DD-MM-YYYY HH:mm:ss':
      return `${dd}-${mm}-${yyyy} ${hh}:${min}:${ss}`;
    case 'DD/MM/YYYY HH:mm:ss':
      return `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`;
    case 'YYYYMMDD':
      return `${yyyy}${mm}${dd}`;
    case 'YYYY-MM-DD':
      return `${yyyy}-${mm}-${dd}`;
  }
}

export function formatDateWithMask(
  value: unknown,
  mask: DateMaskKey,
  options?: { allowNumericTimestamp?: boolean },
): string | null {
  const components = parseDateComponents(value, options);
  if (!components) return null;
  return formatDateComponents(components, mask);
}

/**
 * Detecta automaticamente o melhor formato de visualização para o valor de uma célula.
 */
export function detectCellValueFormat(value: unknown): DetectedCellFormat {
  if (isNullOrUndefinedValue(value)) return 'null';
  if (toByteArray(value) !== null) return 'binary';
  if (value instanceof Date) return 'date';

  if (typeof value === 'object') {
    return 'json';
  }

  if (typeof value === 'boolean' || typeof value === 'number') {
    return 'text';
  }

  const text = String(value);
  if (isLikelyBinaryString(text)) return 'binary';
  if (parseDateComponents(text) !== null) return 'date';
  if (tryParseJson(text).ok) return 'json';
  if (isLikelyHtml(text)) return 'html';
  if (isLikelyXml(text)) return 'xml';
  return 'text';
}

export function resolveEffectiveFormat(
  value: unknown,
  selectedFormat: CellValueFormat,
): DetectedCellFormat {
  if (isNullOrUndefinedValue(value)) return 'null';
  if (selectedFormat === 'auto') {
    return detectCellValueFormat(value);
  }
  return selectedFormat;
}

export function formatJsonPretty(value: unknown, indent = 2): string {
  const parsed = tryParseJson(value);
  if (parsed.ok) {
    try {
      return JSON.stringify(parsed.data, null, indent);
    } catch {
      return convertValueToRawText(value);
    }
  }
  return convertValueToRawText(value);
}

export function formatJsonCompact(value: unknown): string {
  const parsed = tryParseJson(value);
  if (parsed.ok) {
    try {
      return JSON.stringify(parsed.data);
    } catch {
      return convertValueToRawText(value);
    }
  }
  return convertValueToRawText(value);
}

export function buildJsonPath(parentPath: string, key: string | number): string {
  if (typeof key === 'number') {
    return `${parentPath}[${key}]`;
  }
  if (SIMPLE_IDENTIFIER_RE.test(key)) {
    return `${parentPath}.${key}`;
  }
  const escaped = key.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  return `${parentPath}['${escaped}']`;
}

/**
 * Formata XML/HTML com indentação legível preservando comentários, CDATA e declarações.
 */
export function formatXmlPretty(raw: string, indentSize = 2): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (!trimmed.includes('<')) return trimmed;

  const indentUnit = ' '.repeat(Math.max(1, indentSize));
  const tokens = trimmed.match(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<[^>]+>|[^<]+/g);
  if (!tokens) return trimmed;

  const lines: string[] = [];
  let depth = 0;

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token) continue;

    if (token.startsWith('<!--') || token.startsWith('<?') || token.startsWith('<!')) {
      lines.push(`${indentUnit.repeat(depth)}${token.trim()}`);
      continue;
    }

    if (token.startsWith('</')) {
      depth = Math.max(0, depth - 1);
      lines.push(`${indentUnit.repeat(depth)}${token.trim()}`);
      continue;
    }

    if (token.startsWith('<')) {
      const cleanTag = token.trim();
      const isSelfClosing = cleanTag.endsWith('/>');
      if (isSelfClosing) {
        lines.push(`${indentUnit.repeat(depth)}${cleanTag}`);
        continue;
      }

      // Colapsa <tag>texto curto</tag> na mesma linha para melhor legibilidade
      const next = tokens[i + 1];
      const afterNext = tokens[i + 2];
      const openNameMatch = /^<([A-Za-z_][\w.:-]*)/.exec(cleanTag);
      if (
        openNameMatch &&
        next &&
        !next.startsWith('<') &&
        afterNext &&
        afterNext.trim() === `</${openNameMatch[1]}>`
      ) {
        const inlineText = next.trim();
        if (inlineText.length <= 80 && !inlineText.includes('\n')) {
          lines.push(`${indentUnit.repeat(depth)}${cleanTag}${inlineText}${afterNext.trim()}`);
          i += 2;
          continue;
        }
      }

      lines.push(`${indentUnit.repeat(depth)}${cleanTag}`);
      depth += 1;
      continue;
    }

    const text = token.trim();
    if (text) {
      lines.push(`${indentUnit.repeat(depth)}${text}`);
    }
  }

  return lines.join('\n');
}

function encodeStringToUtf8Bytes(text: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text);
  }
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    bytes.push(text.charCodeAt(i) & 0xff);
  }
  return Uint8Array.from(bytes);
}

/**
 * Converte qualquer valor de célula em visualização hexadecimal com coluna ASCII legível.
 */
export function formatBinaryHex(
  value: unknown,
  bytesPerRow = 16,
  maxBytes = 4096,
): HexDumpResult {
  const existingBytes = toByteArray(value);
  const bytes = existingBytes ?? encodeStringToUtf8Bytes(convertValueToRawText(value));
  const totalBytes = bytes.length;
  const effectiveLength = Math.min(totalBytes, maxBytes);
  const truncated = totalBytes > maxBytes;
  const lines: HexDumpLine[] = [];

  for (let offset = 0; offset < effectiveLength; offset += bytesPerRow) {
    const slice = bytes.slice(offset, Math.min(offset + bytesPerRow, effectiveLength));
    const hexParts: string[] = [];
    let ascii = '';

    for (let i = 0; i < bytesPerRow; i += 1) {
      if (i < slice.length) {
        const byte = slice[i];
        hexParts.push(byte.toString(16).padStart(2, '0').toUpperCase());
        ascii += byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '.';
      } else {
        hexParts.push('  ');
      }
    }

    lines.push({
      offset: offset.toString(16).padStart(8, '0').toUpperCase(),
      hex: hexParts.join(' '),
      ascii,
    });
  }

  const text = lines.map((line) => `${line.offset}  ${line.hex}  |${line.ascii}|`).join('\n');
  return { lines, totalBytes, truncated, text };
}

export function convertValueToRawText(value: unknown): string {
  if (isNullOrUndefinedValue(value)) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 'Verdadeiro' : 'Falso';
  if (typeof value === 'number') return String(value);
  if (value instanceof Date) {
    return formatDateWithMask(value, 'DD/MM/YYYY HH:mm:ss') ?? value.toISOString();
  }
  const bytes = toByteArray(value);
  if (bytes) {
    return Array.from(bytes)
      .map((byte) => byte.toString(16).padStart(2, '0').toUpperCase())
      .join(' ');
  }
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

/**
 * Busca literal interna em textos, JSON formatado, XML ou código HTML.
 */
export function findTextMatches(
  text: string,
  query: string,
  options?: { caseSensitive?: boolean; maxMatches?: number },
): TextSearchResult {
  if (!text || !query) {
    return { matches: [], totalFound: 0, truncated: false };
  }

  const caseSensitive = options?.caseSensitive ?? false;
  const maxMatches = options?.maxMatches ?? 500;
  const haystack = caseSensitive ? text : text.toLocaleLowerCase('pt-BR');
  const needle = caseSensitive ? query : query.toLocaleLowerCase('pt-BR');

  if (!needle) {
    return { matches: [], totalFound: 0, truncated: false };
  }

  const matches: TextMatchRange[] = [];
  let totalFound = 0;
  let searchPos = 0;
  let line = 1;
  let lineScanPos = 0;

  while (searchPos <= haystack.length - needle.length) {
    const foundAt = haystack.indexOf(needle, searchPos);
    if (foundAt === -1) break;

    totalFound += 1;

    if (matches.length < maxMatches) {
      for (let i = lineScanPos; i < foundAt; i += 1) {
        if (text.charCodeAt(i) === 10) line += 1;
      }
      lineScanPos = foundAt;
      matches.push({ start: foundAt, end: foundAt + needle.length, line });
    }

    searchPos = foundAt + Math.max(1, needle.length);
  }

  return {
    matches,
    totalFound,
    truncated: totalFound > matches.length,
  };
}

/**
 * Segmenta o texto em trechos comuns e ocorrências destacadas sem HTML bruto.
 */
export function splitTextByMatches(
  text: string,
  matches: readonly TextMatchRange[],
): TextSegment[] {
  if (!text) return [];
  if (matches.length === 0) {
    return [{ text, isMatch: false, matchIndex: -1 }];
  }

  const segments: TextSegment[] = [];
  let cursor = 0;

  for (let i = 0; i < matches.length; i += 1) {
    const match = matches[i];
    if (match.start > cursor) {
      segments.push({
        text: text.slice(cursor, match.start),
        isMatch: false,
        matchIndex: -1,
      });
    }
    segments.push({
      text: text.slice(match.start, match.end),
      isMatch: true,
      matchIndex: i,
    });
    cursor = match.end;
  }

  if (cursor < text.length) {
    segments.push({
      text: text.slice(cursor),
      isMatch: false,
      matchIndex: -1,
    });
  }

  return segments;
}

/**
 * Percorre recursivamente uma estrutura JSON procurando correspondências em chaves e valores.
 */
export function findJsonMatches(
  data: unknown,
  query: string,
  options?: { caseSensitive?: boolean; maxMatches?: number },
): JsonSearchMatch[] {
  if (!query) return [];
  const caseSensitive = options?.caseSensitive ?? false;
  const maxMatches = options?.maxMatches ?? 500;
  const needle = caseSensitive ? query : query.toLocaleLowerCase('pt-BR');
  if (!needle) return [];

  const matches: JsonSearchMatch[] = [];

  const containsNeedle = (candidate: string): boolean => {
    const normalized = caseSensitive ? candidate : candidate.toLocaleLowerCase('pt-BR');
    return normalized.includes(needle);
  };

  const visit = (node: unknown, path: string): void => {
    if (matches.length >= maxMatches) return;
    if (node === null || node === undefined) {
      if (containsNeedle('null')) {
        matches.push({ path, target: 'value', preview: 'null' });
      }
      return;
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i += 1) {
        if (matches.length >= maxMatches) return;
        visit(node[i], buildJsonPath(path, i));
      }
      return;
    }
    if (typeof node === 'object') {
      const entries = Object.entries(node as Record<string, unknown>);
      for (const [key, child] of entries) {
        if (matches.length >= maxMatches) return;
        const childPath = buildJsonPath(path, key);
        if (containsNeedle(key)) {
          matches.push({ path: childPath, target: 'key', preview: key });
        }
        visit(child, childPath);
      }
      return;
    }
    const textValue = String(node);
    if (containsNeedle(textValue)) {
      matches.push({
        path,
        target: 'value',
        preview: textValue.length > 80 ? `${textValue.slice(0, 77)}...` : textValue,
      });
    }
  };

  visit(data, '$');
  return matches;
}

export function formatCellValueForCopy(options: {
  value: unknown;
  effectiveFormat: DetectedCellFormat;
  jsonViewMode: JsonViewMode;
  dateMask: DateMaskKey;
}): string {
  const { value, effectiveFormat, jsonViewMode, dateMask } = options;
  if (isNullOrUndefinedValue(value)) return '';

  switch (effectiveFormat) {
    case 'json':
      return jsonViewMode === 'compact' ? formatJsonCompact(value) : formatJsonPretty(value);
    case 'date':
      return (
        formatDateWithMask(value, dateMask, { allowNumericTimestamp: true }) ??
        convertValueToRawText(value)
      );
    case 'xml':
    case 'html':
      return formatXmlPretty(convertValueToRawText(value));
    case 'binary':
      return formatBinaryHex(value).text;
    case 'text':
      return convertValueToRawText(value);
    case 'null':
      return '';
  }
}

export function describeValueSize(value: unknown): string {
  if (isNullOrUndefinedValue(value)) return 'Vazio';
  const bytes = toByteArray(value);
  if (bytes) {
    if (bytes.length < 1024) {
      return `${bytes.length.toLocaleString('pt-BR')} ${bytes.length === 1 ? 'byte' : 'bytes'}`;
    }
    return `${(bytes.length / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} KB`;
  }
  const text = convertValueToRawText(value);
  const len = text.length;
  if (len >= 1024) {
    return `${len.toLocaleString('pt-BR')} caract.`;
  }
  return `${len.toLocaleString('pt-BR')} ${len === 1 ? 'caractere' : 'caracteres'}`;
}

export function loadCellValuePrefs(): CellValuePreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_CELL_VALUE_PREFS;
  }
  try {
    const raw = window.localStorage.getItem(CELL_VALUE_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_CELL_VALUE_PREFS;
    const parsed = JSON.parse(raw) as Partial<CellValuePreferences>;
    const validMasks = new Set<DateMaskKey>(DATE_MASK_OPTIONS.map((item) => item.value));
    const dateMask =
      parsed.dateMask && validMasks.has(parsed.dateMask)
        ? parsed.dateMask
        : DEFAULT_CELL_VALUE_PREFS.dateMask;
    const jsonViewMode: JsonViewMode =
      parsed.jsonViewMode === 'pretty' ||
      parsed.jsonViewMode === 'compact' ||
      parsed.jsonViewMode === 'tree'
        ? parsed.jsonViewMode
        : DEFAULT_CELL_VALUE_PREFS.jsonViewMode;
    const htmlViewMode: HtmlViewMode =
      parsed.htmlViewMode === 'code' || parsed.htmlViewMode === 'preview'
        ? parsed.htmlViewMode
        : DEFAULT_CELL_VALUE_PREFS.htmlViewMode;
    const wordWrap =
      typeof parsed.wordWrap === 'boolean' ? parsed.wordWrap : DEFAULT_CELL_VALUE_PREFS.wordWrap;

    return { dateMask, wordWrap, jsonViewMode, htmlViewMode };
  } catch {
    return DEFAULT_CELL_VALUE_PREFS;
  }
}

export function saveCellValuePrefs(prefs: CellValuePreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CELL_VALUE_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Falha silenciosa se armazenamento estiver indisponível
  }
}
