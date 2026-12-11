// Auditoria de Recursos: V1 (Checklist ↔ Especificação Geral), V2 (Recursos ↔ Diretórios/Ideias)
// e V3 (Em Desenvolvimento ↔ Implementados). Sem dependências externas.

import fs from 'fs';
import path from 'path';
import {
  listarArquivos, lerRecurso, carregarChecklist, carregarIdeias, carregarRenumerados, NOME_ARQUIVO
} from './recursos.mjs';

/**
 * V1: Checklist ↔ Especificação Geral (seção 8.1 e 8.2).
 */
export function auditarV1(raiz) {
  const achados = []; // { nivel: 'erro'|'alerta', regra: 'V1', detalhe, arquivo }
  const checklist = carregarChecklist(raiz);
  const espGeralPath = path.join(raiz, 'especificacao_geral_sistema.md');
  if (!fs.existsSync(espGeralPath)) {
    return [{ nivel: 'erro', regra: 'V1', detalhe: 'Arquivo especificacao_geral_sistema.md não encontrado', arquivo: 'especificacao_geral_sistema.md' }];
  }

  const linhas = fs.readFileSync(espGeralPath, 'utf8').split(/\r?\n/);
  let secao = null;
  const esp81 = new Map(); // rec -> linha
  const esp82 = new Map(); // rec -> linha

  linhas.forEach((linha, idx) => {
    if (/^###\s+8\.1\b/.test(linha)) { secao = '8.1'; return; }
    if (/^###\s+8\.2\b/.test(linha)) { secao = '8.2'; return; }
    if (/^###\s+8\.3\b/.test(linha) || /^##\s+/.test(linha)) { secao = null; return; }

    if (secao === '8.1') {
      const m = /rec_(\d{3})_.*\.md/.exec(linha);
      if (m) {
        const rec = `REC-${m[1]}`;
        if (!esp81.has(rec)) esp81.set(rec, idx + 1);
      }
    } else if (secao === '8.2') {
      const m = /REC-(\d{3})/i.exec(linha);
      if (m) {
        const rec = `REC-${m[1]}`;
        if (!esp82.has(rec)) esp82.set(rec, idx + 1);
      }
    }
  });

  // 1. Todo item no checklist com ✅ deve estar na 8.1; com 🔄 ou 🧪 deve estar na 8.2
  for (const [rec, item] of checklist) {
    if (item.secao === 'implementados' && item.slug === 'concluido') {
      if (!esp81.has(rec)) {
        achados.push({ nivel: 'erro', regra: 'V1', detalhe: `${rec} concluído no checklist ausente na seção 8.1 da especificação geral`, arquivo: 'especificacao_geral_sistema.md' });
      }
    } else if (item.secao === 'em_desenvolvimento' && (item.slug === 'em_andamento' || item.slug === 'em_testes')) {
      if (!esp82.has(rec)) {
        achados.push({ nivel: 'erro', regra: 'V1', detalhe: `${rec} em desenvolvimento no checklist (${item.slug}) ausente na seção 8.2 da especificação geral`, arquivo: 'especificacao_geral_sistema.md' });
      }
    }
  }

  // 2. Todo item na 8.1 e 8.2 deve estar no checklist
  for (const [rec, linha] of esp81) {
    const item = checklist.get(rec);
    if (!item || item.secao !== 'implementados' || item.slug !== 'concluido') {
      achados.push({ nivel: 'erro', regra: 'V1', detalhe: `${rec} presente na seção 8.1 (linha ${linha}) mas não consta como concluído no checklist`, arquivo: 'checklist_master.md' });
    }
  }

  for (const [rec, linha] of esp82) {
    const item = checklist.get(rec);
    if (!item || item.secao !== 'em_desenvolvimento') {
      achados.push({ nivel: 'erro', regra: 'V1', detalhe: `${rec} presente na seção 8.2 (linha ${linha}) mas não consta em desenvolvimento no checklist`, arquivo: 'checklist_master.md' });
    }
  }

  return achados;
}

/**
 * V2: Recursos ↔ Diretórios e Ideias de Origem.
 */
export function auditarV2(raiz) {
  const achados = [];
  const checklist = carregarChecklist(raiz);
  const ideias = carregarIdeias(raiz);

  const nrDir = path.join(raiz, 'novos_recursos');
  const riDir = path.join(raiz, 'recursos_implementados');
  const backupDir = path.join(nrDir, '_backup');

  // Diretórios em novos_recursos (fora de _backup)
  const dirMap = new Map(); // 'REC-XXX' -> { dirNome, caminho }
  if (fs.existsSync(nrDir)) {
    for (const d of fs.readdirSync(nrDir).sort()) {
      if (d === '_backup' || d === 'README.md') continue;
      const m = /^rec_(\d{3})_(.*)$/.exec(d);
      const full = path.join(nrDir, d);
      if (m && fs.statSync(full).isDirectory()) {
        const rec = `REC-${m[1]}`;
        dirMap.set(rec, { dirNome: d, sufixo: m[2], caminho: full });
      }
    }
  }

  // Arquivos em recursos_implementados
  const impMap = new Map(); // 'REC-XXX' -> { arqNome, caminho }
  if (fs.existsSync(riDir)) {
    for (const f of fs.readdirSync(riDir).sort()) {
      if (f === 'README.md') continue;
      const m = /^rec_(\d{3})_(.*)\.md$/.exec(f);
      if (m) {
        const rec = `REC-${m[1]}`;
        impMap.set(rec, { arqNome: f, sufixo: m[2], caminho: path.join(riDir, f) });
      }
    }
  }

  // Backups
  const backupMap = new Map();
  if (fs.existsSync(backupDir)) {
    for (const d of fs.readdirSync(backupDir).sort()) {
      const m = /^rec_(\d{3})_/.exec(d);
      if (m) backupMap.set(`REC-${m[1]}`, d);
    }
  }

  // 1. Todo REC-XXX do checklist fora de Cancelados deve ter diretório e/ou arquivo implementado
  for (const [rec, item] of checklist) {
    if (item.secao === 'cancelados') {
      // Deve ter pasta em _backup e ideia com status Descartada
      if (!backupMap.has(rec)) {
        achados.push({ nivel: 'erro', regra: 'V2', detalhe: `${rec} cancelado no checklist sem diretório correspondente em novos_recursos/_backup/`, arquivo: 'checklist_master.md' });
      }
    } else {
      if (!dirMap.has(rec) && !impMap.has(rec)) {
        achados.push({ nivel: 'erro', regra: 'V2', detalhe: `${rec} no checklist fora de Cancelados sem diretório em novos_recursos/ nem arquivo em recursos_implementados/`, arquivo: 'checklist_master.md' });
      }
    }
  }

  // 2. Todo diretório em novos_recursos deve ter REC-XXX no checklist
  for (const [rec, d] of dirMap) {
    if (!checklist.has(rec)) {
      achados.push({ nivel: 'erro', regra: 'V2', detalhe: `Diretório novos_recursos/${d.dirNome} não possui ${rec} correspondente no checklist_master.md`, arquivo: `novos_recursos/${d.dirNome}` });
    }
    // Validar ideia de origem no frontmatter da especificacao.md
    const espFile = path.join(d.caminho, NOME_ARQUIVO.especificacao);
    if (fs.existsSync(espFile)) {
      const r = lerRecurso(espFile, path.relative(raiz, espFile));
      if (r.data && Array.isArray(r.data.ideia)) {
        for (const id of r.data.ideia) {
          const st = ideias.get(id);
          if (!st) {
            achados.push({ nivel: 'erro', regra: 'V2', detalhe: `${rec} cita ${id} inexistente no registro_ideias.md`, arquivo: `novos_recursos/${d.dirNome}/especificacao.md` });
          } else if (!st.includes('Promovida') && !st.includes('🚀')) {
            achados.push({ nivel: 'erro', regra: 'V2', detalhe: `${rec} cita ${id} com status "${st}" (esperado 🚀 Promovida)`, arquivo: `novos_recursos/${d.dirNome}/especificacao.md` });
          }
        }
      }
    }
  }

  return achados;
}

/**
 * V3: Recursos em Desenvolvimento ↔ Implementados.
 */
export function auditarV3(raiz) {
  const achados = [];
  const checklist = carregarChecklist(raiz);
  const ideias = carregarIdeias(raiz);

  const nrDir = path.join(raiz, 'novos_recursos');
  const riDir = path.join(raiz, 'recursos_implementados');

  const dirMap = new Map();
  if (fs.existsSync(nrDir)) {
    for (const d of fs.readdirSync(nrDir).sort()) {
      if (d === '_backup' || d === 'README.md') continue;
      const m = /^rec_(\d{3})_(.*)$/.exec(d);
      const full = path.join(nrDir, d);
      if (m && fs.statSync(full).isDirectory()) {
        dirMap.set(`REC-${m[1]}`, { dirNome: d, sufixo: m[2], caminho: full });
      }
    }
  }

  const impMap = new Map();
  if (fs.existsSync(riDir)) {
    for (const f of fs.readdirSync(riDir).sort()) {
      if (f === 'README.md') continue;
      const m = /^rec_(\d{3})_(.*)\.md$/.exec(f);
      if (m) {
        impMap.set(`REC-${m[1]}`, { arqNome: f, sufixo: m[2], caminho: path.join(riDir, f) });
      }
    }
  }

  // 1. Diretório em novos_recursos sem arquivo em implementados deve estar em desenvolvimento no checklist
  for (const [rec, d] of dirMap) {
    if (!impMap.has(rec)) {
      const item = checklist.get(rec);
      if (!item || item.secao !== 'em_desenvolvimento' || (item.slug !== 'em_andamento' && item.slug !== 'em_testes')) {
        achados.push({ nivel: 'erro', regra: 'V3', detalhe: `Diretório novos_recursos/${d.dirNome} sem arquivo em recursos_implementados/ e não consta em desenvolvimento no checklist`, arquivo: `novos_recursos/${d.dirNome}` });
      }
    } else {
      // Ambos existem: verificar divergência de nomes (alerta)
      const imp = impMap.get(rec);
      if (d.sufixo !== imp.sufixo) {
        achados.push({ nivel: 'alerta', regra: 'V3', detalhe: `Nomes divergentes: diretório novos_recursos/${d.dirNome} vs arquivo recursos_implementados/${imp.arqNome}`, arquivo: `novos_recursos/${d.dirNome}` });
      }
    }
  }

  // 2. Todo arquivo em implementados deve ter REC no checklist como ✅
  for (const [rec, imp] of impMap) {
    const item = checklist.get(rec);
    if (!item || item.secao !== 'implementados' || item.slug !== 'concluido') {
      achados.push({ nivel: 'erro', regra: 'V3', detalhe: `Arquivo recursos_implementados/${imp.arqNome} (${rec}) não consta como concluído (✅) no checklist`, arquivo: `recursos_implementados/${imp.arqNome}` });
    }

    // Ideias citadas no frontmatter devem estar 🚀 Promovida
    const r = lerRecurso(imp.caminho, path.relative(raiz, imp.caminho));
    if (r.data && Array.isArray(r.data.ideia)) {
      for (const id of r.data.ideia) {
        const st = ideias.get(id);
        if (st && !st.includes('Promovida') && !st.includes('🚀')) {
          achados.push({ nivel: 'erro', regra: 'V3', detalhe: `Arquivo implementado ${imp.arqNome} cita ${id} com status "${st}" (esperado 🚀 Promovida)`, arquivo: `recursos_implementados/${imp.arqNome}` });
        }
      }
    }
  }

  return achados;
}
