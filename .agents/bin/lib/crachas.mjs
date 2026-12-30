// Leitura e resolução de frontmatter de crachás de personas (Nível 0, zero dependências externas).
// Parser tolerante para aceitar chaves snake_case e camelCase (ex.: regras_curtas, writeScope).
import fs from 'node:fs';
import path from 'node:path';
import { listarCrachasResolvidos, normalizarCaminho } from './harness_layers.mjs';
import { carregarNexusConfig, resolverConfigProjeto } from './stack_adapters.mjs';

const KEY_RE = /^([a-zA-Z][a-zA-Z0-9_-]*):(?:[ \t]+(.*?))?[ \t]*$/;
const ITEM_RE = /^[ \t]*-(?:[ \t]+(.*?))?[ \t]*$/;

function limparEscalar(raw) {
  const v = String(raw ?? '').trim();
  if (!v) return '';
  if (v.length >= 2 && v[0] === '"' && v[v.length - 1] === '"') {
    return v
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
  if (v.length >= 2 && v[0] === "'" && v[v.length - 1] === "'") {
    return v.slice(1, -1).replace(/''/g, "'");
  }
  return v;
}

function parseListaInline(inner) {
  const items = [];
  let cur = '';
  let quote = null;
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (quote) {
      cur += c;
      if (c === '\\' && quote === '"') {
        cur += inner[++i] ?? '';
      } else if (c === quote) {
        if (quote === "'" && inner[i + 1] === "'") {
          cur += inner[++i];
        } else {
          quote = null;
        }
      }
    } else if (c === '"' || c === "'") {
      quote = c;
      cur += c;
    } else if (c === ',') {
      const limpo = limparEscalar(cur);
      if (limpo !== '') items.push(limpo);
      cur = '';
    } else {
      cur += c;
    }
  }
  const limpo = limparEscalar(cur);
  if (limpo !== '') items.push(limpo);
  return items;
}

/**
 * Extrai e interpreta de forma tolerante o frontmatter YAML de um crachá de persona.
 * @param {string} texto
 * @returns {Record<string, string | string[]>}
 */
export function parseCrachaFrontmatter(texto) {
  const raw = String(texto ?? '');
  const match = raw.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!match) return {};

  const lines = match[1].split(/\r?\n/);
  const data = {};
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || /^\s/.test(line)) {
      i++;
      continue;
    }

    const m = line.match(KEY_RE);
    if (!m) {
      i++;
      continue;
    }

    const key = m[1];
    const rest = (m[2] ?? '').trim();

    if (!rest) {
      const items = [];
      let j = i + 1;
      while (j < lines.length) {
        const nextLine = lines[j];
        if (!nextLine.trim()) {
          j++;
          continue;
        }
        const im = nextLine.match(ITEM_RE);
        if (!im) break;
        const val = limparEscalar(im[1] ?? '');
        if (val !== '') items.push(val);
        j++;
      }
      data[key] = items;
      i = j;
    } else if (rest.startsWith('[') && rest.endsWith(']')) {
      const inner = rest.slice(1, -1).trim();
      data[key] = inner ? parseListaInline(inner) : [];
      i++;
    } else {
      data[key] = limparEscalar(rest);
      i++;
    }
  }

  return data;
}

function normalizarEntradaEscopo(entrada) {
  const preservavaBarra = /[/\\]\s*$/.test(String(entrada ?? ''));
  let limpo = normalizarCaminho(String(entrada ?? '').replace(/\/{2,}/g, '/'));
  limpo = limpo.replace(/\/{2,}/g, '/');
  if (!limpo) return '';
  if (preservavaBarra && !limpo.endsWith('/')) {
    return `${limpo}/`;
  }
  return limpo;
}

/**
 * Resolve placeholders de writeScope de uma persona com base na configuração ativa do projeto.
 * Retorna `null` se não houver restrição, `[]` se a persona for somente leitura, ou array normalizado.
 */
export function resolverWriteScopePersona(writeScopeBruto, config = {}) {
  if (writeScopeBruto === null || writeScopeBruto === undefined) {
    return null;
  }
  const lista = Array.isArray(writeScopeBruto) ? writeScopeBruto : [writeScopeBruto];
  if (lista.length === 0) {
    return [];
  }

  const projeto = resolverConfigProjeto(config || {});
  const placeholders = {
    '{{uiDir}}': projeto.uiSourceDir || '',
    '{{docsDir}}': projeto.docsDir || '',
    '{{lifecycleDocsDir}}': projeto.lifecycle?.docsDir || '',
  };

  let tevePlaceholderVazio = false;
  const resolvidos = [];

  for (const item of lista) {
    const texto = String(item ?? '').trim();
    if (!texto) continue;

    let descartar = false;
    const substituido = texto.replace(/\{\{(uiDir|docsDir|lifecycleDocsDir)\}\}/g, (token) => {
      const valor = placeholders[token];
      if (!valor) {
        tevePlaceholderVazio = true;
        descartar = true;
        return '';
      }
      return String(valor).trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/g, '');
    });

    if (descartar) continue;

    const normalizado = normalizarEntradaEscopo(substituido);
    if (normalizado && !resolvidos.includes(normalizado)) {
      resolvidos.push(normalizado);
    }
  }

  if (resolvidos.length === 0 && tevePlaceholderVazio) {
    return null;
  }

  return resolvidos;
}

/**
 * Carrega e resolve os metadados operacionais de um crachá (`regras_curtas` e `writeScope`),
 * respeitando overrides em `.agents/crachas-custom/`.
 */
export function carregarCracha(rootDir, personaId, { config = null, manifest = null } = {}) {
  const idNorm = String(personaId || '').trim().toUpperCase();
  if (!idNorm || !rootDir) return null;

  let crachas;
  try {
    crachas = listarCrachasResolvidos(rootDir, { manifest });
  } catch {
    return null;
  }
  if (!crachas.length) return null;

  const prefixo = `${idNorm}-`.toLowerCase();
  let escolhido = crachas.find((c) => c.fileName.toLowerCase().startsWith(prefixo)) || null;
  let conteudo = null;
  let data = null;

  if (escolhido) {
    const abs = path.join(rootDir, escolhido.fileRel);
    if (!fs.existsSync(abs)) return null;
    try {
      conteudo = fs.readFileSync(abs, 'utf8');
      data = parseCrachaFrontmatter(conteudo);
    } catch {
      return null;
    }
  } else {
    for (const c of crachas) {
      const abs = path.join(rootDir, c.fileRel);
      if (!fs.existsSync(abs)) continue;
      try {
        const txt = fs.readFileSync(abs, 'utf8');
        const fm = parseCrachaFrontmatter(txt);
        if (String(fm.id || '').trim().toUpperCase() === idNorm) {
          escolhido = c;
          conteudo = txt;
          data = fm;
          break;
        }
      } catch {
        continue;
      }
    }
  }

  if (!escolhido || !data) return null;

  const regrasBrutas = data.regras_curtas ?? data.regrasCurtas ?? [];
  const regrasCurtas = (Array.isArray(regrasBrutas) ? regrasBrutas : [regrasBrutas])
    .map((r) => String(r ?? '').trim())
    .filter(Boolean);

  const hasWriteScope = Object.prototype.hasOwnProperty.call(data, 'writeScope')
    || Object.prototype.hasOwnProperty.call(data, 'write_scope');
  const writeScopeBruto = hasWriteScope ? (data.writeScope ?? data.write_scope) : null;
  const configEfetivo = config ?? carregarNexusConfig(rootDir);
  const writeScope = resolverWriteScopePersona(writeScopeBruto, configEfetivo);

  return {
    id: String(data.id || idNorm).trim().toUpperCase(),
    nome: String(data.nome || '').trim(),
    origem: escolhido.origem,
    fileRel: escolhido.fileRel,
    regrasCurtas,
    writeScopeBruto,
    writeScope,
  };
}

/**
 * Formata uma linha única de lembrete operacional para o stdout do `agt:status`.
 */
export function formatarFocoPersona(cracha, { maxChars = 240 } = {}) {
  if (!cracha || !Array.isArray(cracha.regrasCurtas) || cracha.regrasCurtas.length === 0) {
    return '';
  }
  const linha = `Foco ${cracha.id}: ${cracha.regrasCurtas.join('; ')}`;
  if (Number.isFinite(maxChars) && maxChars > 1 && linha.length > maxChars) {
    return `${linha.slice(0, maxChars - 1).trimEnd()}…`;
  }
  return linha;
}
