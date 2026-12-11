// Utilitários de leitura de arquivos de recurso (especificacao.md, recursos_implementados/rec_*.md).
// Toleram frontmatter YAML opcional no início do arquivo. Sem dependências.

/**
 * Separa o frontmatter do corpo. Frontmatter só existe se o arquivo começar
 * com "---" na linha 1 e houver outro "---" de fechamento (CRLF ou LF).
 * Retorna { frontmatter: string|null, body: string }.
 */
export function splitFrontmatter(content) {
  const m = content.match(/^---[ \t]*\r?\n([\s\S]*?\r?\n)?---[ \t]*(?:\r?\n|$)/);
  if (!m) return { frontmatter: null, body: content };
  return { frontmatter: m[0], body: content.slice(m[0].length) };
}

/** Corpo do arquivo sem o frontmatter (descrição de cartão). */
export function stripFrontmatter(content) {
  return splitFrontmatter(content).body;
}

/**
 * Título do documento.
 * - Com frontmatter: primeira linha "# " (H1) depois dele.
 * - Sem frontmatter: primeira linha do arquivo (comportamento anterior, inalterado).
 */
export function extractTitle(content) {
  const { frontmatter, body } = splitFrontmatter(content);
  const lines = body.split(/\r?\n/);
  let raw;
  if (frontmatter === null) {
    raw = lines[0] ?? '';
  } else {
    raw = lines.find(l => /^#\s/.test(l)) ?? (lines.find(l => l.trim()) ?? '');
  }
  return raw.replace(/^#\s*/, '').trim();
}

/**
 * Título do cartão do Trello (sem o "[REC-xxx] " inicial), a partir do H1 do registro implementado.
 * Remove, nesta ordem: "Recurso Implementado:"; "Registro de Recurso Implementado — REC-xxx[:]";
 * e o prefixo redundante "REC-xxx — " (somente do próprio recurso). Se o resultado ficar vazio,
 * devolve o título original: o nome real não é inventado.
 */
export function limparTituloCartao(titulo, recId) {
  const original = (titulo ?? '').trim();
  const num = String(recId ?? '').replace(/^REC-/i, '').replace(/^0+/, '');
  const id = num ? `REC-0*${num}` : 'REC-\\d+';
  let t = original.replace(/Recurso Implementado:\s*/i, '').trim();
  t = t.replace(new RegExp(`^Registro de Recurso Implementado\\s*[—–-]\\s*${id}\\b\\s*[:—–-]?\\s*`, 'i'), '').trim();
  t = t.replace(new RegExp(`^${id}\\b\\s*[—–-]\\s*`, 'i'), '').trim();
  return t || original;
}
