// Auditoria de Glossário: V4 (Termos Órfãos / Candidatos a [OBSOLETO])
// e V5 (Termos Faltantes / Siglas não documentadas). Sem dependências externas.

import fs from 'fs';
import path from 'path';

function listarDocsProjectDocs(raiz) {
  const docs = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(raiz, full).split(path.sep).join('/');
      if (rel.startsWith('historico_harness/') || rel === 'glossario.md') continue;
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.md')) docs.push({ full, rel });
    }
  }
  walk(raiz);
  return docs;
}

/**
 * V4: Glossário — Termos Órfãos.
 */
export function auditarV4(raiz) {
  const achados = [];
  const glossarioPath = path.join(raiz, 'glossario.md');
  if (!fs.existsSync(glossarioPath)) {
    return [{ nivel: 'erro', regra: 'V4', detalhe: 'glossario.md não encontrado', arquivo: 'glossario.md' }];
  }

  const glossarioContent = fs.readFileSync(glossarioPath, 'utf8');
  const termosAtivos = new Map(); // termoLimpo -> termoOriginal

  let emIndice = false;
  for (const line of glossarioContent.split(/\r?\n/)) {
    if (/^##\s+Índice Alfabético/.test(line)) { emIndice = true; continue; }
    if (emIndice && /^##\s+/.test(line)) { emIndice = false; continue; }
    if (emIndice && /^\|\s*([^|]+)\s*\|/.test(line)) {
      const col1 = line.split('|')[1].trim();
      if (!col1 || col1.startsWith('---') || col1.toLowerCase().includes('sigla / termo')) continue;
      // Se já está marcado como [OBSOLETO], ignora
      if (/^\[OBSOLETO\]/i.test(col1)) continue;
      termosAtivos.set(col1, col1);
    }
  }

  const docs = listarDocsProjectDocs(raiz);
  const contagem = new Map();
  for (const [termo] of termosAtivos) contagem.set(termo, 0);

  for (const { full } of docs) {
    const texto = fs.readFileSync(full, 'utf8');
    for (const [termo] of termosAtivos) {
      if (contagem.get(termo) > 0) continue;
      // Extrair partes do termo (ex: "AGENTS.md / CLAUDE.md" -> ["AGENTS.md", "CLAUDE.md"])
      const partes = termo.split(/[\/\(\)]/).map(s => s.trim()).filter(Boolean);
      const match = partes.some(p => {
        const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const rx = new RegExp(`(^|[^a-zA-Z0-9_])${escaped}([^a-zA-Z0-9_]|$)`, 'i');
        return rx.test(texto);
      });
      if (match) contagem.set(termo, 1);
    }
  }

  for (const [termo, count] of contagem) {
    if (count === 0) {
      achados.push({
        nivel: 'alerta',
        regra: 'V4',
        detalhe: `Termo sem nenhuma ocorrência nos demais documentos de project_docs/ (candidato a [OBSOLETO]): "${termo}"`,
        arquivo: 'glossario.md'
      });
    }
  }

  return achados;
}

/**
 * V5: Glossário — Termos Faltantes.
 */
export function auditarV5(raiz) {
  const achados = [];
  const glossarioPath = path.join(raiz, 'glossario.md');
  if (!fs.existsSync(glossarioPath)) {
    return [{ nivel: 'erro', regra: 'V5', detalhe: 'glossario.md não encontrado', arquivo: 'glossario.md' }];
  }

  const glossarioContent = fs.readFileSync(glossarioPath, 'utf8');

  // 1. Extrair siglas dispensadas dinamicamente
  const dispensadas = new Set();
  let emDispensadas = false;
  for (const line of glossarioContent.split(/\r?\n/)) {
    if (/^##\s+Siglas Dispensadas/.test(line)) { emDispensadas = true; continue; }
    if (emDispensadas && /^##\s+/.test(line)) { emDispensadas = false; continue; }
    if (emDispensadas && /^\|\s*[^|]+\s*\|\s*([^|]+)\s*\|/.test(line)) {
      const celula = line.split('|')[2];
      for (const m of celula.matchAll(/`([^`]+)`/g)) {
        dispensadas.add(m[1].trim());
      }
    }
  }

  // 2. Extrair termos e siglas já documentados no glossário
  const termosNoGlossario = new Set();
  let emIndice = false;
  for (const line of glossarioContent.split(/\r?\n/)) {
    if (/^##\s+Índice Alfabético/.test(line)) { emIndice = true; continue; }
    if (emIndice && /^##\s+/.test(line)) { emIndice = false; continue; }
    if (emIndice && /^\|\s*([^|]+)\s*\|/.test(line)) {
      const col1 = line.split('|')[1].trim().replace(/^\[OBSOLETO\]\s*/i, '');
      if (!col1 || col1.startsWith('---') || col1.toLowerCase().includes('sigla / termo')) continue;
      // Adicionar termo inteiro e tokens de siglas contidas nele
      termosNoGlossario.add(col1);
      const tokens = col1.split(/[^a-zA-Z0-9]+/).filter(t => /^[A-Z0-9]{2,}$/.test(t));
      for (const t of tokens) termosNoGlossario.add(t);
    }
  }

  const reHexColor = /^[0-9A-Fa-f]{6}$/;
  const docs = listarDocsProjectDocs(raiz);
  const siglasEncontradas = new Map(); // sigla -> Set<arquivoRel>

  for (const { full, rel } of docs) {
    const content = fs.readFileSync(full, 'utf8');
    // Desconsiderar blocos de código cercados
    const semCodigo = content.replace(/```[\s\S]*?```/g, ' ');
    const matches = semCodigo.match(/\b[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,}\b/g) || [];
    for (const sigla of matches) {
      if (!siglasEncontradas.has(sigla)) siglasEncontradas.set(sigla, new Set());
      siglasEncontradas.get(sigla).add(rel);
    }
  }

  for (const [sigla, rels] of siglasEncontradas) {
    if (dispensadas.has(sigla)) continue;
    if (termosNoGlossario.has(sigla)) continue;
    if (reHexColor.test(sigla)) continue;

    achados.push({
      nivel: 'alerta',
      regra: 'V5',
      detalhe: `Sigla ausente no glossário: "${sigla}" (encontrada em: ${Array.from(rels).slice(0, 3).join(', ')}${rels.size > 3 ? '…' : ''})`,
      arquivo: 'glossario.md'
    });
  }

  return achados;
}
