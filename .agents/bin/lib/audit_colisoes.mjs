// Auditoria de Colisões de Identificadores: V10 (REC, IDEIA e RF).
// Utiliza a tabela versionada em scripts/data/equivalencias_ideias.json.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { listarArquivos, lerRecurso, carregarChecklist, carregarRenumerados } from './recursos.mjs';

function carregarEquivalencias() {
  const dirLib = path.dirname(fileURLToPath(import.meta.url));
  const dataPath = path.resolve(dirLib, '../data/equivalencias_ideias.json');
  if (fs.existsSync(dataPath)) {
    return JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  }
  return [];
}

function normalizarTexto(s) {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[`"'()]/g, ' ')
    .replace(/[\/\-_:,;.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * V10: Colisões de Identificadores (REC, IDEIA, RF).
 */
export function auditarV10(raiz) {
  const achados = [];
  const checklist = carregarChecklist(raiz);
  const renumerados = carregarRenumerados(raiz);
  const equivalencias = carregarEquivalencias();

  // 1. Colisões de REC
  // Nenhum REC duplicado em diretórios novos_recursos/
  const nrDir = path.join(raiz, 'novos_recursos');
  const vistosRecDir = new Map();
  if (fs.existsSync(nrDir)) {
    for (const d of fs.readdirSync(nrDir)) {
      if (d === 'README.md' || d === '_backup') continue;
      const m = /^rec_(\d{3})_/.exec(d);
      if (m && fs.statSync(path.join(nrDir, d)).isDirectory()) {
        const rec = `REC-${m[1]}`;
        if (vistosRecDir.has(rec)) {
          achados.push({
            nivel: 'erro',
            regra: 'V10',
            detalhe: `Colisão de REC: identificador ${rec} associado a dois diretórios distintos (${vistosRecDir.get(rec)} e ${d})`,
            arquivo: `novos_recursos/${d}`
          });
        } else {
          vistosRecDir.set(rec, d);
        }
      }
    }
  }

  // Nenhum REC duplicado em recursos_implementados/
  const riDir = path.join(raiz, 'recursos_implementados');
  const vistosRecImp = new Map();
  if (fs.existsSync(riDir)) {
    for (const f of fs.readdirSync(riDir)) {
      if (f === 'README.md') continue;
      const m = /^rec_(\d{3})_.*\.md$/.exec(f);
      if (m) {
        const rec = `REC-${m[1]}`;
        if (vistosRecImp.has(rec)) {
          achados.push({
            nivel: 'erro',
            regra: 'V10',
            detalhe: `Colisão de REC: identificador ${rec} duplicado em recursos_implementados/ (${vistosRecImp.get(rec)} e ${f})`,
            arquivo: `recursos_implementados/${f}`
          });
        } else {
          vistosRecImp.set(rec, f);
        }
      }
    }
  }

  // Coletar RECs em _backup/ e na seção de cancelados do checklist
  const backupDir = path.join(raiz, 'novos_recursos', '_backup');
  const recsBackup = new Map();
  if (fs.existsSync(backupDir)) {
    for (const d of fs.readdirSync(backupDir)) {
      const m = /^rec_(\d{3})_/.exec(d);
      if (m && fs.statSync(path.join(backupDir, d)).isDirectory()) {
        recsBackup.set(`REC-${m[1]}`, d);
      }
    }
  }

  const recsCanceladosChecklist = new Map();
  for (const [rec, item] of checklist) {
    if (item.secao === 'cancelados') {
      recsCanceladosChecklist.set(rec, item);
    }
  }

  // Verificar se algum REC de diretório ativo colide com backup ou cancelados
  for (const [rec, d] of vistosRecDir) {
    if (recsBackup.has(rec)) {
      achados.push({
        nivel: 'erro',
        regra: 'V10',
        detalhe: `Colisão de REC: identificador ${rec} em uso no diretório ativo novos_recursos/${d} já existe no backup (novos_recursos/_backup/${recsBackup.get(rec)})`,
        arquivo: `novos_recursos/${d}`
      });
    }
    if (recsCanceladosChecklist.has(rec)) {
      achados.push({
        nivel: 'erro',
        regra: 'V10',
        detalhe: `Colisão de REC: identificador ${rec} em uso no diretório ativo novos_recursos/${d} consta como cancelado no checklist_master.md (linha ${recsCanceladosChecklist.get(rec).linha})`,
        arquivo: `novos_recursos/${d}`
      });
    }
  }

  // Verificar se algum REC em recursos_implementados/ colide com backup ou cancelados
  for (const [rec, f] of vistosRecImp) {
    if (recsBackup.has(rec)) {
      achados.push({
        nivel: 'erro',
        regra: 'V10',
        detalhe: `Colisão de REC: identificador ${rec} em uso no arquivo implementado recursos_implementados/${f} já existe no backup (novos_recursos/_backup/${recsBackup.get(rec)})`,
        arquivo: `recursos_implementados/${f}`
      });
    }
    if (recsCanceladosChecklist.has(rec)) {
      achados.push({
        nivel: 'erro',
        regra: 'V10',
        detalhe: `Colisão de REC: identificador ${rec} em uso no arquivo implementado recursos_implementados/${f} consta como cancelado no checklist_master.md (linha ${recsCanceladosChecklist.get(rec).linha})`,
        arquivo: `recursos_implementados/${f}`
      });
    }
  }

  // 2. Colisões de IDEIA (suporta registro_ideias.md principal e arquivos de arquivo/)
  const ideiasPath = path.join(raiz, 'novas_ideias', 'registro_ideias.md');
  const arquivoDir = path.join(raiz, 'novas_ideias', 'arquivo');

  const arquivosIdeias = [];
  if (fs.existsSync(ideiasPath)) {
    arquivosIdeias.push({ caminho: ideiasPath, rel: 'novas_ideias/registro_ideias.md', ehPrincipal: true });
  }
  if (fs.existsSync(arquivoDir)) {
    for (const f of fs.readdirSync(arquivoDir).sort()) {
      if (f.startsWith('ideias_') && f.endsWith('.md')) {
        arquivosIdeias.push({ caminho: path.join(arquivoDir, f), rel: `novas_ideias/arquivo/${f}`, ehPrincipal: false });
      }
    }
  }

  if (arquivosIdeias.length > 0) {
    const vistosRoadmap = new Map();
    const vistosCabecalho = new Map();

    for (const arq of arquivosIdeias) {
      const conteudoIdeias = fs.readFileSync(arq.caminho, 'utf8');
      const linhas = conteudoIdeias.split(/\r?\n/);

      linhas.forEach((linha, idx) => {
        // Roadmap table (somente no principal)
        if (arq.ehPrincipal) {
          const mR = /^\|\s*(IDEIA-\d{3})\s*\|\s*([^|]+)\s*\|/.exec(linha);
          if (mR) {
            const id = mR[1];
            const tit = mR[2].trim();
            if (vistosRoadmap.has(id)) {
              achados.push({
                nivel: 'erro',
                regra: 'V10',
                detalhe: `Colisão de IDEIA: ${id} duplicado na tabela do roadmap (linhas ${vistosRoadmap.get(id).linha} e ${idx + 1})`,
                arquivo: arq.rel
              });
            } else {
              vistosRoadmap.set(id, { titulo: tit, linha: idx + 1, arquivo: arq.rel });
            }
          }
        }

        // Headers detalhados
        const mH = /^###\s+(IDEIA-\d{3}):\s*(.*)$/.exec(linha);
        if (mH) {
          const id = mH[1];
          const tit = mH[2].trim();
          if (vistosCabecalho.has(id)) {
            const anterior = vistosCabecalho.get(id);
            achados.push({
              nivel: 'erro',
              regra: 'V10',
              detalhe: `Colisão de IDEIA: cabeçalho ${id} duplicado em ${arq.rel}:${idx + 1} (já visto em ${anterior.arquivo}:${anterior.linha})`,
              arquivo: arq.rel
            });
          } else {
            vistosCabecalho.set(id, { titulo: tit, linha: idx + 1, arquivo: arq.rel });
          }
        }
      });
    }

    // Validar correspondência de títulos roadmap vs cabeçalho
    for (const [id, rInfo] of vistosRoadmap) {
      const cInfo = vistosCabecalho.get(id);
      if (!cInfo) {
        achados.push({
          nivel: 'erro',
          regra: 'V10',
          detalhe: `IDEIA sem cabeçalho: ${id} consta no roadmap mas não possui seção "### ${id}:"`,
          arquivo: 'novas_ideias/registro_ideias.md'
        });
        continue;
      }

      let tRoadmap = normalizarTexto(rInfo.titulo);
      let tCabecalho = normalizarTexto(cInfo.titulo);

      // Aplicar equivalências cadastradas (ordenadas por especificidade)
      for (const eq of equivalencias) {
        const eqDe = normalizarTexto(eq.termoRoadmap);
        const eqPara = normalizarTexto(eq.equivalenteCabecalho);
        const rx = new RegExp(`(^|\\s)${eqDe.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`, 'g');
        tRoadmap = tRoadmap.replace(rx, ` ${eqPara} `).trim();
        tCabecalho = tCabecalho.replace(rx, ` ${eqPara} `).trim();
      }

      const palavrasRoadmap = tRoadmap.split(/\s+/).filter(w => w.length > 2);
      const palavrasCabecalho = new Set(tCabecalho.split(/\s+/));

      const faltam = palavrasRoadmap.filter(p => !palavrasCabecalho.has(p));
      if (faltam.length > 0) {
        achados.push({
          nivel: 'alerta',
          regra: 'V10',
          detalhe: `Divergência de título para ${id}: palavras do roadmap [${faltam.join(', ')}] ausentes no cabeçalho detalhado`,
          arquivo: 'novas_ideias/registro_ideias.md'
        });
      }
    }
  }

  // 3. Colisões de RF
  // Coletar RFs cancelados na §6 da especificacao_geral_sistema.md
  const espGeralPath = path.join(raiz, 'especificacao_geral_sistema.md');
  const rfsCanceladosEsp = new Map(); // RF -> { status, modulo }
  if (fs.existsSync(espGeralPath)) {
    const linhas = fs.readFileSync(espGeralPath, 'utf8').split(/\r?\n/);
    for (const l of linhas) {
      const m = l.match(/^\|\s*(RF-\d{3})\s*\|([^|]+)\|([^|]+)\|([^|]+)\|([^|]+)\|/);
      if (m) {
        const rf = m[1];
        const status = m[4].trim();
        const modulo = m[5].trim();
        if (/cancelado/i.test(status) || /\[CANCELADO\]/i.test(modulo) || /\[DESPROMOVIDO\]/i.test(modulo)) {
          rfsCanceladosEsp.set(rf, { status, modulo });
        }
      }
    }
  }

  // Coletar RFs em novos_recursos/_backup/
  const rfsBackup = new Map(); // RF -> dirName
  if (fs.existsSync(backupDir)) {
    for (const d of fs.readdirSync(backupDir)) {
      const dirFull = path.join(backupDir, d);
      if (fs.statSync(dirFull).isDirectory()) {
        for (const f of fs.readdirSync(dirFull)) {
          if (f.endsWith('.md')) {
            const txt = fs.readFileSync(path.join(dirFull, f), 'utf8');
            for (const m of txt.matchAll(/RF-(\d{3})/g)) {
              if (!rfsBackup.has(m[0])) rfsBackup.set(m[0], d);
            }
          }
        }
      }
    }
  }

  // Nenhum RF associado a dois recursos distintos no frontmatter dos arquivos de recurso,
  // nem reutilizando RFs de recursos cancelados/backup
  const arquivos = listarArquivos(raiz);
  const rfParaRec = new Map(); // RF -> { rec, rel }

  for (const a of arquivos) {
    const r = lerRecurso(a.caminho, a.rel);
    if (r.data && Array.isArray(r.data.rf)) {
      for (const rf of r.data.rf) {
        if (rfsCanceladosEsp.has(rf)) {
          achados.push({
            nivel: 'erro',
            regra: 'V10',
            detalhe: `Colisão de RF: ${rf} consta como Cancelado na seção 6 da especificacao_geral_sistema.md (${rfsCanceladosEsp.get(rf).modulo}) e não pode ser reutilizado no recurso ativo ${a.rec}`,
            arquivo: a.rel
          });
        } else if (rfsBackup.has(rf)) {
          achados.push({
            nivel: 'erro',
            regra: 'V10',
            detalhe: `Colisão de RF: ${rf} pertence ao recurso despromovido/backup em novos_recursos/_backup/${rfsBackup.get(rf)} e não pode ser reutilizado no recurso ativo ${a.rec}`,
            arquivo: a.rel
          });
        }

        const dono = rfParaRec.get(rf);
        if (dono && dono.rec !== a.rec) {
          achados.push({
            nivel: 'erro',
            regra: 'V10',
            detalhe: `Colisão de RF: ${rf} associado a recursos distintos (${dono.rec} em ${dono.rel} e ${a.rec} em ${a.rel})`,
            arquivo: a.rel
          });
        } else {
          rfParaRec.set(rf, { rec: a.rec, rel: a.rel });
        }
      }
    }
  }

  return achados;
}
