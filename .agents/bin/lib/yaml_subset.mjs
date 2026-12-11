// Parser e serializador do subconjunto de YAML usado no frontmatter dos arquivos de recurso.
// Sem dependências. Subconjunto aceito (ver project_docs/convencoes.md, seção 2.1.1):
//   chave: valor            (valor texto de linha única, simples ou entre aspas)
//   chave: [a, b]  /  []    (lista em linha)
//   chave:                  (seguida de itens "- a", um por linha, indentados ou não)
// Qualquer outra sintaxe é erro explícito (arquivo e linha); nada é ignorado em silêncio.

export class YamlSubsetError extends Error {
  constructor(file, line, message) {
    super(`${file}:${line}: ${message}`);
    this.name = 'YamlSubsetError';
    this.file = file;
    this.line = line;
    this.detail = message;
  }
}

const KEY_RE = /^([a-z][a-z0-9_]*):(?:[ \t]+(.*?))?[ \t]*$/;
const ITEM_RE = /^[ \t]*-(?:[ \t]+(.*?))?[ \t]*$/;

function parseScalar(raw, fail) {
  const v = raw.trim();
  if (v === '') fail('valor vazio não é permitido (use [] para lista vazia)');
  if (v[0] === '"') {
    if (v.length < 2 || v[v.length - 1] !== '"') fail('aspas duplas não fechadas');
    const inner = v.slice(1, -1);
    let out = '';
    for (let i = 0; i < inner.length; i++) {
      const c = inner[i];
      if (c === '"') fail('aspas duplas internas devem ser escapadas com barra invertida');
      if (c === '\\') {
        const n = inner[++i];
        if (n === '"' || n === '\\') out += n;
        else fail(`escape "\\${n ?? ''}" fora do subconjunto (só \\" e \\\\)`);
      } else out += c;
    }
    return out;
  }
  if (v[0] === "'") {
    if (v.length < 2 || v[v.length - 1] !== "'") fail('aspas simples não fechadas');
    const inner = v.slice(1, -1);
    if (/'(?!')/.test(inner.replace(/''/g, ''))) fail('aspa simples interna deve ser duplicada ("\'\'")');
    return inner.replace(/''/g, "'");
  }
  if (/^[\[\]{}&*!|>%@`#,]/.test(v)) fail(`valor simples não pode começar com "${v[0]}" (use aspas)`);
  if (/: /.test(v) || /:$/.test(v)) fail('valor simples não pode conter ": " (use aspas)');
  if (/ #/.test(v)) fail('valor simples não pode conter " #" (use aspas)');
  return v;
}

function splitInline(inner, fail) {
  const items = [];
  let cur = '';
  let q = null;
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (q) {
      cur += c;
      if (c === '\\' && q === '"') cur += inner[++i] ?? '';
      else if (c === q) {
        if (q === "'" && inner[i + 1] === "'") cur += inner[++i];
        else q = null;
      }
    } else if (c === '"' || c === "'") {
      if (cur.trim() !== '') fail('aspas no meio de um item de lista em linha');
      q = c;
      cur += c;
    } else if (c === ',') {
      items.push(cur);
      cur = '';
    } else if (c === '[' || c === ']' || c === '{' || c === '}') {
      fail(`"${c}" não é permitido dentro de lista em linha (sem aninhamento)`);
    } else cur += c;
  }
  if (q) fail('aspas não fechadas na lista em linha');
  items.push(cur);
  return items;
}

/**
 * Interpreta o texto do frontmatter (com ou sem as linhas "---").
 * @param {string} text
 * @param {string} file rótulo para mensagens de erro
 * @param {number} firstLine número (1-based) da primeira linha de `text` no arquivo
 * @returns {{data: Object<string, string|string[]>, keys: string[]}}
 */
export function parseFrontmatter(text, file = '<texto>', firstLine = 1) {
  const lines = text.split(/\r?\n/);
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  let start = 0;
  let end = lines.length;
  if (/^---[ \t]*$/.test(lines[0] ?? '')) {
    start = 1;
    if (/^---[ \t]*$/.test(lines[lines.length - 1] ?? '') && lines.length > 1) end = lines.length - 1;
    else throw new YamlSubsetError(file, firstLine, 'frontmatter sem a linha de fechamento "---"');
  }
  const data = {};
  const keys = [];
  let i = start;
  while (i < end) {
    const ln = firstLine + i;
    const raw = lines[i];
    const fail = msg => { throw new YamlSubsetError(file, ln, msg); };
    if (raw.trim() === '') { i++; continue; }
    if (raw.includes('\t')) fail('tabulação não é permitida');
    if (/^\s*#/.test(raw)) fail('comentários YAML não fazem parte do subconjunto');
    if (/^\s/.test(raw)) fail('linha indentada fora de uma lista (propriedades aninhadas não são permitidas)');
    const m = raw.match(KEY_RE);
    if (!m) fail(`sintaxe fora do subconjunto: "${raw.trim()}" (esperado "chave: valor")`);
    const key = m[1];
    if (Object.prototype.hasOwnProperty.call(data, key)) fail(`chave duplicada "${key}"`);
    const rest = m[2];
    if (rest === undefined || rest === '') {
      const items = [];
      let j = i + 1;
      while (j < end && (ITEM_RE.test(lines[j]) && lines[j].trim() !== '' )) {
        const lnj = firstLine + j;
        const failj = msg => { throw new YamlSubsetError(file, lnj, msg); };
        if (lines[j].includes('\t')) failj('tabulação não é permitida');
        const im = lines[j].match(ITEM_RE);
        if (im[1] === undefined) failj('item de lista vazio');
        items.push(parseScalar(im[1], failj));
        j++;
      }
      if (items.length === 0) fail(`"${key}:" sem valor e sem itens de lista (use "${key}: []" para lista vazia)`);
      data[key] = items;
      i = j;
    } else if (rest[0] === '[') {
      if (rest[rest.length - 1] !== ']') fail('lista em linha sem "]" de fechamento (listas em várias linhas não são aceitas)');
      const inner = rest.slice(1, -1);
      if (inner.trim() === '') data[key] = [];
      else data[key] = splitInline(inner, fail).map(it => parseScalar(it, fail));
      i++;
    } else {
      data[key] = parseScalar(rest, fail);
      i++;
    }
    keys.push(key);
  }
  return { data, keys };
}

function needsQuotes(s) {
  if (s === '' || s !== s.trim()) return true;
  if (s.includes('"') || /^[\[\]{}&*!|>%@`#,'"-]/.test(s) || /: /.test(s) || /:$/.test(s) || / #/.test(s)) return true;
  if (/^(true|false|null|yes|no|on|off|~)$/i.test(s)) return true;
  if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return true; // pareceria número
  return false;
}

export function formatScalar(s) {
  const t = String(s);
  if (/[\r\n]/.test(t)) throw new Error('valor com quebra de linha não é permitido no frontmatter');
  if (!needsQuotes(t)) return t;
  return `"${t.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/**
 * Gera o bloco de frontmatter (com as linhas "---") a partir de pares [chave, valor].
 * Lista vazia -> "chave: []"; lista não vazia -> bloco com dois espaços de indentação.
 * @param {Array<[string, string|string[]]>} entries
 * @param {string} eol "\n" ou "\r\n"
 */
export function serializeFrontmatter(entries, eol = '\n') {
  const out = ['---'];
  for (const [k, v] of entries) {
    if (!/^[a-z][a-z0-9_]*$/.test(k)) throw new Error(`nome de campo inválido: ${k}`);
    if (Array.isArray(v)) {
      if (v.length === 0) out.push(`${k}: []`);
      else {
        out.push(`${k}:`);
        for (const it of v) out.push(`  - ${formatScalar(it)}`);
      }
    } else out.push(`${k}: ${formatScalar(v)}`);
  }
  out.push('---');
  return out.join(eol) + eol;
}
