// scripts/lib/audit_links.mjs
// Motor de validação de links internos (V14: Integridade de Links Internos).
// Sem dependências.

import fs from 'fs';
import path from 'path';

/**
 * Remove blocos de código cercados e código inline para evitar falsos positivos
 * em regexes, exemplos ou referências de documentação.
 * @param {string} texto
 * @returns {string}
 */
export function removerCodigoMarkdown(texto) {
  return texto
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\r\n]+`/g, '');
}

/**
 * Normaliza um texto de cabeçalho para o formato slug usado no GitHub / Obsidian.
 * @param {string} titulo
 * @returns {string}
 */
export function slugificarHeading(titulo) {
  return (titulo || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s_-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

/**
 * Carrega e indexa os cabeçalhos de um arquivo Markdown para validação de âncoras.
 * @param {string} arqAbs
 * @param {Map<string, { txt: string, slugs: Set<string>, rawHeadings: string[] }>} cache
 * @returns {{ txt: string, slugs: Set<string>, rawHeadings: string[] }}
 */
export function indexarHeadings(arqAbs, cache) {
  if (cache.has(arqAbs)) return cache.get(arqAbs);
  if (!fs.existsSync(arqAbs) || fs.statSync(arqAbs).isDirectory()) {
    const vazio = { txt: '', slugs: new Set(), rawHeadings: [] };
    cache.set(arqAbs, vazio);
    return vazio;
  }
  const txt = fs.readFileSync(arqAbs, 'utf8');
  const slugs = new Set();
  const rawHeadings = [];
  for (const m of txt.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    const h = m[1].trim();
    rawHeadings.push(h);
    slugs.add(slugificarHeading(h));
  }
  const info = { txt, slugs, rawHeadings };
  cache.set(arqAbs, info);
  return info;
}

/**
 * Lista recursivamente todos os arquivos .md sob o diretório especificado.
 * @param {string} dir
 * @returns {string[]}
 */
export function listarMarkdownRecursivo(dir) {
  const resultado = [];
  if (!fs.existsSync(dir)) return resultado;
  for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entrada.name.startsWith('.')) continue; // ignora .obsidian, .git, etc.
    const fullPath = path.join(dir, entrada.name);
    if (entrada.isDirectory()) {
      resultado.push(...listarMarkdownRecursivo(fullPath));
    } else if (entrada.isFile() && entrada.name.endsWith('.md')) {
      resultado.push(fullPath);
    }
  }
  return resultado;
}

/**
 * V14: Integridade de Links Internos (Broken Links e Âncoras).
 * @param {string} raiz Caminho da pasta project_docs
 * @param {object} [opcoes]
 * @param {boolean} [opcoes.verbose=false]
 * @returns {Array<{ nivel: 'erro'|'alerta', regra: 'V14', detalhe: string, arquivo: string }>}
 */
export function auditarV14(raiz, { verbose = false } = {}) {
  const achados = [];
  const arquivos = listarMarkdownRecursivo(raiz);
  const cacheHeadings = new Map();

  for (const arqAbs of arquivos) {
    const relArq = path.relative(raiz, arqAbs).split(path.sep).join('/');
    const rawTxt = fs.readFileSync(arqAbs, 'utf8');
    const textoLimpo = removerCodigoMarkdown(rawTxt);

    // Regex para links markdown [rotulo](destino)
    const matches = textoLimpo.matchAll(/(?<!!)\[([^\]]+)\]\(([^)]+)\)/g);
    for (const m of matches) {
      const rotulo = m[1].trim();
      const link = m[2].trim();

      // Ignora esquemas externos e URLs absolutas
      if (/^(https?:|mailto:|file:|sidecar:|vscode:|data:)/i.test(link)) continue;

      const hashIdx = link.indexOf('#');
      const caminhoArq = hashIdx >= 0 ? link.slice(0, hashIdx).trim() : link;
      const ancora = hashIdx >= 0 ? link.slice(hashIdx + 1).trim() : null;

      // Destino do arquivo (mesmo arquivo se caminhoArq for vazio)
      const destinoAbs = caminhoArq ? path.resolve(path.dirname(arqAbs), caminhoArq) : arqAbs;
      const destinoRel = path.relative(raiz, destinoAbs).split(path.sep).join('/');

      // 1. Validação de existência do arquivo
      if (!fs.existsSync(destinoAbs)) {
        achados.push({
          nivel: 'erro',
          regra: 'V14',
          detalhe: `Link quebrado: destino não encontrado "${link}" (esperado: "${destinoRel}")`,
          arquivo: relArq
        });
        continue;
      }

      // 2. Validação de âncora, se presente
      if (ancora) {
        const info = indexarHeadings(destinoAbs, cacheHeadings);
        const ancoraNorm = slugificarHeading(ancora);
        let achou = info.slugs.has(ancoraNorm) || info.slugs.has(ancora.toLowerCase());

        if (!achou) {
          const idUpper = ancora.toUpperCase();
          achou = info.rawHeadings.some(h => {
            const hNorm = slugificarHeading(h);
            return h.includes(idUpper) || hNorm.includes(ancoraNorm) || hNorm.startsWith(ancoraNorm);
          });
        }

        if (!achou) {
          // Checa atributo id="..." ou name="..." em tags HTML
          if (info.txt.includes(`id="${ancora}"`) || info.txt.includes(`name="${ancora}"`)) {
            achou = true;
          }
        }

        if (!achou) {
          achados.push({
            nivel: 'alerta',
            regra: 'V14',
            detalhe: `Âncora não encontrada: "#${ancora}" no arquivo "${path.basename(destinoAbs)}" (link: "${link}")`,
            arquivo: relArq
          });
        }
      }
    }
  }

  return achados;
}

