#!/usr/bin/env node
/**
 * scripts/proximo_id.mjs
 * 
 * Calcula o próximo identificador sequencial único e livre para REC, RF e IDEIA,
 * varrendo todo o histórico do projeto:
 * - Checklist master (todas as seções, incluindo Cancelados / Abandonados);
 * - Tabela de requisitos funcionais da §6 da especificação geral (ativas e canceladas);
 * - Diretórios de novos_recursos/ (incluindo novos_recursos/_backup/);
 * - Arquivos de recursos_implementados/;
 * - Registros de ideias: registro_ideias.md (roadmap e seções) e arquivo/ (faixas arquivadas);
 * - Frontmatter de todos os arquivos de recursos.
 * 
 * Uso via CLI:
 *   node scripts/proximo_id.mjs [--tipo rec|rf|ideia|todos] [--raiz <dir>] [--json]
 *   npm run proximo-id
 *   npm run proximo-id -- --tipo rec
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { carregarChecklist, listarArquivos, lerRecurso } from './lib/recursos.mjs';

/**
 * Calcula o maior número em uso e o próximo identificador para REC, RF e IDEIA.
 * @param {string} [raiz] Caminho raiz dos documentos (default: 'project_docs')
 * @returns {{ rec: { maior: number, proximo: string }, rf: { maior: number, proximo: string }, ideia: { maior: number, proximo: string } }}
 */
export function calcularProximosIds(raiz = path.resolve('project_docs')) {
  // 1. REC
  const recNumeros = new Set();

  // a) Checklist master (todas as seções, incluindo Cancelados / Abandonados)
  const checklistPath = path.join(raiz, 'checklist_master.md');
  if (fs.existsSync(checklistPath)) {
    const clTexto = fs.readFileSync(checklistPath, 'utf8');
    for (const m of clTexto.matchAll(/REC-(\d+)/g)) {
      recNumeros.add(parseInt(m[1], 10));
    }
  }

  // b) novos_recursos/ (diretórios ativos)
  const nrDir = path.join(raiz, 'novos_recursos');
  if (fs.existsSync(nrDir)) {
    for (const d of fs.readdirSync(nrDir)) {
      if (d === '_backup' || d === 'README.md') continue;
      const m = d.match(/^rec_(\d+)_/i);
      if (m) recNumeros.add(parseInt(m[1], 10));
    }
  }

  // c) novos_recursos/_backup/ (backups e recursos despromovidos/abandonados)
  const backupDir = path.join(raiz, 'novos_recursos', '_backup');
  if (fs.existsSync(backupDir)) {
    for (const d of fs.readdirSync(backupDir)) {
      const m = d.match(/^rec_(\d+)_/i);
      if (m) recNumeros.add(parseInt(m[1], 10));
    }
  }

  // d) recursos_implementados/
  const riDir = path.join(raiz, 'recursos_implementados');
  if (fs.existsSync(riDir)) {
    for (const f of fs.readdirSync(riDir)) {
      if (f === 'README.md') continue;
      const m = f.match(/^rec_(\d+)_/i);
      if (m) recNumeros.add(parseInt(m[1], 10));
    }
  }

  // e) Frontmatters de arquivos de recurso ativos
  const arqs = listarArquivos(raiz);
  for (const a of arqs) {
    if (a.num) recNumeros.add(parseInt(a.num, 10));
    const r = lerRecurso(a.caminho, a.rel);
    if (r.data && typeof r.data.rec === 'string') {
      const m = r.data.rec.match(/REC-(\d+)/i);
      if (m) recNumeros.add(parseInt(m[1], 10));
    }
  }

  // 2. RF
  const rfNumeros = new Set();

  // a) Tabela da §6 da especificacao_geral_sistema.md (ativas e canceladas)
  const espPath = path.join(raiz, 'especificacao_geral_sistema.md');
  if (fs.existsSync(espPath)) {
    const espTexto = fs.readFileSync(espPath, 'utf8');
    for (const m of espTexto.matchAll(/RF-(\d+)/g)) {
      rfNumeros.add(parseInt(m[1], 10));
    }
  }

  // b) Frontmatters dos arquivos ativos
  for (const a of arqs) {
    const r = lerRecurso(a.caminho, a.rel);
    if (r.data && Array.isArray(r.data.rf)) {
      for (const rf of r.data.rf) {
        const m = rf.match(/RF-(\d+)/i);
        if (m) rfNumeros.add(parseInt(m[1], 10));
      }
    }
  }

  // c) Arquivos em novos_recursos/_backup/ (especificacao.md, etc.)
  if (fs.existsSync(backupDir)) {
    for (const d of fs.readdirSync(backupDir)) {
      const dirFull = path.join(backupDir, d);
      if (fs.statSync(dirFull).isDirectory()) {
        for (const f of fs.readdirSync(dirFull)) {
          if (f.endsWith('.md')) {
            const txt = fs.readFileSync(path.join(dirFull, f), 'utf8');
            for (const m of txt.matchAll(/RF-(\d+)/g)) {
              rfNumeros.add(parseInt(m[1], 10));
            }
          }
        }
      }
    }
  }

  // 3. IDEIA
  const ideiaNumeros = new Set();

  // a) Registro de ideias principal: roadmap e seções detalhadas
  const regPath = path.join(raiz, 'novas_ideias', 'registro_ideias.md');
  if (fs.existsSync(regPath)) {
    const regTexto = fs.readFileSync(regPath, 'utf8');
    for (const m of regTexto.matchAll(/IDEIA-(\d+)/g)) {
      ideiaNumeros.add(parseInt(m[1], 10));
    }
  }

  // b) Arquivo de ideias (novas_ideias/arquivo/*.md)
  const arqDir = path.join(raiz, 'novas_ideias', 'arquivo');
  if (fs.existsSync(arqDir)) {
    for (const f of fs.readdirSync(arqDir)) {
      if (f.startsWith('ideias_') && f.endsWith('.md')) {
        const arqTexto = fs.readFileSync(path.join(arqDir, f), 'utf8');
        for (const m of arqTexto.matchAll(/IDEIA-(\d+)/g)) {
          ideiaNumeros.add(parseInt(m[1], 10));
        }
      }
    }
  }

  // c) Checklist master: seção Recursos — Ideias
  if (fs.existsSync(checklistPath)) {
    const clTexto = fs.readFileSync(checklistPath, 'utf8');
    for (const m of clTexto.matchAll(/IDEIA-(\d+)/g)) {
      ideiaNumeros.add(parseInt(m[1], 10));
    }
  }

  const maiorRec = recNumeros.size > 0 ? Math.max(...recNumeros) : 0;
  const maiorRf = rfNumeros.size > 0 ? Math.max(...rfNumeros) : 0;
  const maiorIdeia = ideiaNumeros.size > 0 ? Math.max(...ideiaNumeros) : 0;

  return {
    rec: {
      maior: maiorRec,
      proximo: `REC-${String(maiorRec + 1).padStart(3, '0')}`
    },
    rf: {
      maior: maiorRf,
      proximo: `RF-${String(maiorRf + 1).padStart(3, '0')}`
    },
    ideia: {
      maior: maiorIdeia,
      proximo: `IDEIA-${String(maiorIdeia + 1).padStart(3, '0')}`
    }
  };
}

/**
 * Obtém o próximo identificador para um tipo específico ('rec', 'rf' ou 'ideia').
 * @param {string} raiz
 * @param {'rec'|'rf'|'ideia'} tipo
 * @returns {string}
 */
export function obterProximoId(raiz = path.resolve('project_docs'), tipo) {
  const t = String(tipo || '').toLowerCase();
  const res = calcularProximosIds(raiz);
  if (!res[t]) {
    throw new Error(`Tipo inválido: "${tipo}". Use: rec, rf ou ideia.`);
  }
  return res[t].proximo;
}

// Execução via linha de comando
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  let tipo = 'todos';
  let raiz = path.resolve('project_docs');
  let json = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--tipo' && args[i + 1]) {
      tipo = args[++i].toLowerCase();
    } else if ((args[i] === '--raiz' || args[i] === '--dir') && args[i + 1]) {
      raiz = path.resolve(args[++i]);
    } else if (args[i] === '--json') {
      json = true;
    }
  }

  const res = calcularProximosIds(raiz);

  if (json) {
    if (tipo !== 'todos' && res[tipo]) {
      console.log(JSON.stringify({ tipo, ...res[tipo] }, null, 2));
    } else {
      console.log(JSON.stringify(res, null, 2));
    }
  } else {
    if (tipo === 'rec') {
      console.log(res.rec.proximo);
    } else if (tipo === 'rf') {
      console.log(res.rf.proximo);
    } else if (tipo === 'ideia') {
      console.log(res.ideia.proximo);
    } else {
      console.log('Próximos identificadores disponíveis:');
      console.log(`  REC:   ${res.rec.proximo} (em uso: até REC-${String(res.rec.maior).padStart(3, '0')})`);
      console.log(`  RF:    ${res.rf.proximo} (em uso: até RF-${String(res.rf.maior).padStart(3, '0')})`);
      console.log(`  IDEIA: ${res.ideia.proximo} (em uso: até IDEIA-${String(res.ideia.maior).padStart(3, '0')})`);
    }
  }
}

