// Auditoria de Bugs e Alerta: V6 (Bugs ↔ Checklist) e V7 (.alerta.yaml ↔ Ideias Planejadas).
// Sem dependências externas.

import fs from 'fs';
import path from 'path';
import { carregarChecklist, carregarIdeias } from './recursos.mjs';

/**
 * V6: Bugs ↔ Checklist.
 */
export function auditarV6(raiz) {
  const achados = [];
  const checklist = carregarChecklist(raiz);
  const checklistPath = path.join(raiz, 'checklist_master.md');
  const correcoesPath = path.join(raiz, 'correcoes', 'registro_correcoes.md');

  if (!fs.existsSync(correcoesPath)) {
    return [{ nivel: 'erro', regra: 'V6', detalhe: 'registro_correcoes.md não encontrado', arquivo: 'correcoes/registro_correcoes.md' }];
  }

  // Extrair bugs do checklist
  const bugsChecklist = new Set();
  const clLinhas = fs.readFileSync(checklistPath, 'utf8').split(/\r?\n/);
  let emBugs = false;
  clLinhas.forEach((linha) => {
    if (/^##\s+Correções|Bugs/i.test(linha)) { emBugs = true; return; }
    if (emBugs && /^##\s+/.test(linha)) { emBugs = false; return; }
    if (emBugs) {
      const m = /^\|\s*(BUG-\d{3})\s*\|/.exec(linha);
      if (m) bugsChecklist.add(m[1]);
    }
  });

  // Extrair bugs de registro_correcoes.md (tabela geral e cabeçalhos) e correcoes/arquivo/*.md
  const bugsRegistro = new Set();
  const corrLinhas = fs.readFileSync(correcoesPath, 'utf8').split(/\r?\n/);
  corrLinhas.forEach((linha) => {
    const m1 = /^\|\s*(BUG-\d{3})\s*\|/.exec(linha);
    if (m1) bugsRegistro.add(m1[1]);
    const m2 = /^###\s+(BUG-\d{3})\b/.exec(linha);
    if (m2) bugsRegistro.add(m2[1]);
  });

  const arquivoDir = path.join(raiz, 'correcoes', 'arquivo');
  if (fs.existsSync(arquivoDir)) {
    for (const f of fs.readdirSync(arquivoDir)) {
      if (!f.endsWith('.md')) continue;
      const fLines = fs.readFileSync(path.join(arquivoDir, f), 'utf8').split(/\r?\n/);
      fLines.forEach((linha) => {
        const m = /^###\s+(BUG-\d{3})\b/.exec(linha);
        if (m) bugsRegistro.add(m[1]);
      });
    }
  }

  // 1. Todo BUG em registro_correcoes.md deve ter entrada no checklist
  for (const bug of bugsRegistro) {
    if (!bugsChecklist.has(bug)) {
      achados.push({
        nivel: 'erro',
        regra: 'V6',
        detalhe: `${bug} registrado em registro_correcoes.md mas ausente na seção de Correções do checklist_master.md`,
        arquivo: 'checklist_master.md'
      });
    }
  }

  // 2. Todo bug no checklist deve existir no registro de correções
  for (const bug of bugsChecklist) {
    if (!bugsRegistro.has(bug)) {
      achados.push({
        nivel: 'erro',
        regra: 'V6',
        detalhe: `${bug} presente no checklist mas ausente em registro_correcoes.md`,
        arquivo: 'correcoes/registro_correcoes.md'
      });
    }
  }

  return achados;
}

/**
 * V7: .alerta.yaml — IDs Válidos e Sincronização de Status.
 */
export function auditarV7(raiz, { repoRoot = null, config = null } = {}) {
  if (config?.integrations?.alertaYaml === false) return [];
  const achados = [];
  const alertaPath = repoRoot ? path.join(repoRoot, '.alerta.yaml') : path.resolve('.alerta.yaml');
  if (!fs.existsSync(alertaPath)) {
    return [{ nivel: 'erro', regra: 'V7', detalhe: '.alerta.yaml não encontrado na raiz', arquivo: '.alerta.yaml' }];
  }

  const ideias = carregarIdeias(raiz);

  // Parse simplificado do .alerta.yaml
  const alertaLinhas = fs.readFileSync(alertaPath, 'utf8').split(/\r?\n/);
  const ideiasNoAlerta = new Map(); // 'IDEIA-XXX' -> branch
  let branchAtual = null;

  for (const linha of alertaLinhas) {
    const b = /^\s{2}(feature\/[^\s:]+|[a-zA-Z0-9_\-\/]+):/.exec(linha);
    if (b) {
      branchAtual = b[1];
      continue;
    }
    const item = /^\s{4}-\s*(IDEIA-\d{3})/.exec(linha);
    if (item && branchAtual) {
      ideiasNoAlerta.set(item[1], branchAtual);
    }
  }

  // 1. Toda IDEIA no .alerta.yaml deve existir no registro_ideias.md
  for (const [id, branch] of ideiasNoAlerta) {
    const st = ideias.get(id);
    if (!st) {
      achados.push({
        nivel: 'erro',
        regra: 'V7',
        detalhe: `${id} listada na branch "${branch}" do .alerta.yaml não existe no registro_ideias.md`,
        arquivo: '.alerta.yaml'
      });
      continue;
    }

    // Se já foi promovida, sinalizar para remoção
    if (st.includes('Promovida') || st.includes('🚀')) {
      achados.push({
        nivel: 'alerta',
        regra: 'V7',
        detalhe: `${id} listada na branch "${branch}" do .alerta.yaml já foi promovida (status 🚀) — pendente de remoção do arquivo de alerta`,
        arquivo: '.alerta.yaml'
      });
    }

    // Toda ideia no alerta deve ter status 📋 Planejada
    if (!st.includes('Planejada') && !st.includes('📋')) {
      achados.push({
        nivel: 'erro',
        regra: 'V7',
        detalhe: `Divergência de sincronização: ${id} no .alerta.yaml está como "${st}" no registro_ideias.md (esperado 📋 Planejada)`,
        arquivo: 'novas_ideias/registro_ideias.md'
      });
    }
  }

  // 2. Toda ideia com status 📋 Planejada no registro_ideias.md deve constar no .alerta.yaml
  for (const [id, st] of ideias) {
    if ((st.includes('Planejada') || st.includes('📋')) && !ideiasNoAlerta.has(id)) {
      achados.push({
        nivel: 'erro',
        regra: 'V7',
        detalhe: `Status órfão: ${id} possui status 📋 Planejada no registro_ideias.md mas não consta em nenhuma branch do .alerta.yaml`,
        arquivo: 'novas_ideias/registro_ideias.md'
      });
    }
  }

  return achados;
}
