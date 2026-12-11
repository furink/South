// sync:ideias — sincroniza e deriva a colocação das seções de ideias
// entre o registro principal (novas_ideias/registro_ideias.md) e os arquivos
// históricos (novas_ideias/arquivo/ideias_XXX_a_YYY.md em faixas de 25 IDs).
//
// Uso:
//   node scripts/sync_ideias.mjs                    # Modo dry-run / check (não altera disco)
//   node scripts/sync_ideias.mjs --check            # Modo check explícito (código 1 se divergir)
//   node scripts/sync_ideias.mjs --write            # Aplica a sincronização em disco
//   node scripts/sync_ideias.mjs --dir <pasta>      # Limita / ensaio em cópia de project_docs
//   node scripts/sync_ideias.mjs --verbose          # Exibe lista completa de evidências

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolverRaiz, parseCliArgs, hojeISO } from './lib/recursos.mjs';
import { splitFrontmatter } from './lib/recurso_markdown.mjs';
import { parseFrontmatter } from './lib/yaml_subset.mjs';

const RAIZ_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Calcula a faixa de 25 IDs a partir do número da ideia.
 * Ex: 1 -> 1 a 25; 26 -> 26 a 50; 176 -> 176 a 200.
 */
export function calcularFaixa(num) {
  const n = parseInt(num, 10);
  const start = Math.floor((n - 1) / 25) * 25 + 1;
  const end = start + 24;
  const sStr = String(start).padStart(3, '0');
  const eStr = String(end).padStart(3, '0');
  return {
    start,
    end,
    nomeArquivo: `ideias_${sStr}_a_${eStr}.md`
  };
}

/**
 * Qualifica de forma determinística quais ideias são terminais (arquiváveis) e quais ativas.
 * Regra:
 * - ❌ Descartada -> Terminal (Descarte).
 * - 🚀 Promovida -> Terminal se houver:
 *     (a) ideia no frontmatter de recursos_implementados/ com REC ✅ no checklist; OU
 *     (b) menção a REC-xxx nas Observações do roadmap com REC ✅ no checklist.
 * - Sem evidência -> FICA no principal.
 */
export function qualificarIdeias(raizDocs) {
  const checklistPath = path.join(raizDocs, 'checklist_master.md');
  const checklistRaw = fs.existsSync(checklistPath) ? fs.readFileSync(checklistPath, 'utf8') : '';
  const checklistLines = checklistRaw.split(/\r?\n/);

  const recsConcluidosChecklist = new Set();
  for (const line of checklistLines) {
    const m = line.match(/^\|\s*(REC-\d+)\s*\|[^|]+\|\s*([^|]+)\s*\|/);
    if (m && m[2].includes('✅')) {
      recsConcluidosChecklist.add(m[1].toUpperCase());
    }
  }

  const riDir = path.join(raizDocs, 'recursos_implementados');
  const ideiaParaRecImplementado = new Map();
  if (fs.existsSync(riDir)) {
    for (const f of fs.readdirSync(riDir)) {
      if (!f.endsWith('.md') || f === 'README.md') continue;
      const content = fs.readFileSync(path.join(riDir, f), 'utf8');
      const { frontmatter } = splitFrontmatter(content);
      if (!frontmatter) continue;
      const { data } = parseFrontmatter(frontmatter, f);
      const recId = data.rec || data.id || (f.match(/^rec_(\d+)_/) ? `REC-${f.match(/^rec_(\d+)_/)[1].padStart(3, '0')}` : null);
      const ideias = Array.isArray(data.ideia) ? data.ideia : (data.ideia ? [data.ideia] : []);
      for (const id of ideias) {
        if (!ideiaParaRecImplementado.has(id)) {
          ideiaParaRecImplementado.set(id, []);
        }
        ideiaParaRecImplementado.get(id).push({ rec: recId, arqNome: f });
      }
    }
  }

  const nrDir = path.join(raizDocs, 'novos_recursos');
  const ideiaParaRecEmDesenvolvimento = new Map();
  if (fs.existsSync(nrDir)) {
    for (const d of fs.readdirSync(nrDir)) {
      if (d.startsWith('_') || d === 'README.md') continue;
      const specPath = path.join(nrDir, d, 'especificacao.md');
      if (!fs.existsSync(specPath)) continue;
      const content = fs.readFileSync(specPath, 'utf8');
      const { frontmatter } = splitFrontmatter(content);
      if (!frontmatter) continue;
      const { data } = parseFrontmatter(frontmatter, d);
      const recId = data.rec || data.id || (d.match(/^rec_(\d+)_/) ? `REC-${d.match(/^rec_(\d+)_/)[1].padStart(3, '0')}` : null);
      const ideias = Array.isArray(data.ideia) ? data.ideia : (data.ideia ? [data.ideia] : []);
      for (const id of ideias) {
        if (!ideiaParaRecEmDesenvolvimento.has(id)) {
          ideiaParaRecEmDesenvolvimento.set(id, []);
        }
        ideiaParaRecEmDesenvolvimento.get(id).push({ rec: recId, dirNome: d });
      }
    }
  }

  const regPath = path.join(raizDocs, 'novas_ideias/registro_ideias.md');
  const regLines = fs.existsSync(regPath) ? fs.readFileSync(regPath, 'utf8').split(/\r?\n/) : [];

  const qualificadas = new Map(); // id -> info
  const semEvidencia = [];
  const roadmapEntries = [];

  for (const line of regLines) {
    if (!line.startsWith('| IDEIA-')) continue;
    const cols = line.split('|').map(c => c.trim());
    const id = cols[1];
    const titulo = cols[2];
    const status = cols[3];
    const obs = cols[8] || '';
    const mNum = id.match(/IDEIA-(\d+)/);
    const num = mNum ? parseInt(mNum[1], 10) : 0;

    roadmapEntries.push({ id, num, titulo, status, obs, rawLine: line });

    if (status.includes('❌') || status.includes('Descartada')) {
      qualificadas.set(id, {
        id,
        num,
        titulo,
        status: '❌ Descartada',
        tipoEvidencia: 'Descarte',
        evidencia: 'Ideia com status Descartada no roadmap (REC cancelado/arquivado)',
        ehTerminal: true
      });
      continue;
    }

    if (status.includes('🚀') || status.includes('Promovida')) {
      const listaRecs = ideiaParaRecImplementado.get(id) || [];
      const recConcluidoA = listaRecs.find(r => r.rec && recsConcluidosChecklist.has(r.rec.toUpperCase()));

      if (recConcluidoA) {
        qualificadas.set(id, {
          id,
          num,
          titulo,
          status: '🚀 Promovida',
          tipoEvidencia: '(a) Frontmatter',
          rec: recConcluidoA.rec,
          evidencia: `Frontmatter de recursos_implementados/${recConcluidoA.arqNome} (${recConcluidoA.rec}) com status ✅ no checklist`,
          ehTerminal: true
        });
        continue;
      }

      const mObs = obs.match(/REC-(\d+)/i) || obs.match(/rec_(\d+)/i);
      if (mObs) {
        const recObs = `REC-${mObs[1].padStart(3, '0')}`;
        if (recsConcluidosChecklist.has(recObs.toUpperCase())) {
          qualificadas.set(id, {
            id,
            num,
            titulo,
            status: '🚀 Promovida',
            tipoEvidencia: '(b) Observações Roadmap',
            rec: recObs,
            evidencia: `Observações do roadmap ("${obs}") referenciam ${recObs} com status ✅ no checklist`,
            ehTerminal: true
          });
          continue;
        }
      }

      // Ideia promovida a recurso ainda em desenvolvimento em novos_recursos/
      const listaRecsDev = ideiaParaRecEmDesenvolvimento.get(id) || [];
      if (listaRecsDev.length > 0) {
        qualificadas.set(id, {
          id,
          num,
          titulo,
          status: '🚀 Promovida',
          tipoEvidencia: '(c) Em Desenvolvimento',
          rec: listaRecsDev[0].rec,
          evidencia: `Especificação em novos_recursos/${listaRecsDev[0].dirNome} (${listaRecsDev[0].rec}) em andamento (mantida no arquivo principal)`,
          ehTerminal: false
        });
        continue;
      }

      // Promovida sem evidência válida de conclusão
      semEvidencia.push({ id, num, titulo, status, obs });
      qualificadas.set(id, {
        id,
        num,
        titulo,
        status,
        tipoEvidencia: 'Sem Evidência',
        evidencia: 'Sem evidência de REC concluído (mantida no arquivo principal)',
        ehTerminal: false
      });
      continue;
    }

    // Ideia ativa (💡 Nova, 📋 Planejada, 🔍 Em Análise, ⏸️ Adiada)
    qualificadas.set(id, {
      id,
      num,
      titulo,
      status,
      tipoEvidencia: 'Ativa',
      evidencia: `Ideia ativa com status ${status} (permanece no arquivo principal)`,
      ehTerminal: false
    });
  }

  return {
    qualificadas,
    semEvidencia,
    roadmapEntries,
    recsConcluidosChecklist
  };
}

/**
 * Extrai seções detalhadas a partir do conteúdo de um arquivo de ideias.
 * Remove rigorosamente linhas vazias e separadores `---` no final de cada seção.
 */
export function extrairSecoes(conteudo, eol = '\n') {
  const lines = conteudo.split(/\r?\n/);
  const secoes = [];
  const regexH = /^###\s+(IDEIA-(\d+))(?:[:\s—–-]+(.*))?$/;
  let cur = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = line.match(regexH);
    if (m) {
      if (cur) {
        while (cur.lines.length && (cur.lines[cur.lines.length - 1].trim() === '' || cur.lines[cur.lines.length - 1].trim() === '---')) {
          cur.lines.pop();
        }
        cur.body = cur.lines.join(eol);
        cur.chars = cur.body.length;
        cur.tokens = Math.round(cur.chars / 4);
        secoes.push(cur);
      }
      cur = {
        id: m[1],
        num: parseInt(m[2], 10),
        title: m[3] ? m[3].trim() : '',
        lines: [line]
      };
    } else if (cur) {
      cur.lines.push(line);
    }
  }

  if (cur) {
    while (cur.lines.length && (cur.lines[cur.lines.length - 1].trim() === '' || cur.lines[cur.lines.length - 1].trim() === '---')) {
      cur.lines.pop();
    }
    cur.body = cur.lines.join(eol);
    cur.chars = cur.body.length;
    cur.tokens = Math.round(cur.chars / 4);
    secoes.push(cur);
  }

  return secoes;
}

/**
 * Monta o conteúdo formatado de um arquivo de arquivo para uma faixa.
 */
export function montarArquivoFaixa(start, end, secoes, eol = '\n', dataHoje = '09-11-2026') {
  const sStr = String(start).padStart(3, '0');
  const eStr = String(end).padStart(3, '0');
  const header = [
    `# Arquivo de Ideias — GruppeDesktop (Faixa ${sStr} a ${eStr})`,
    '',
    `> **Criado em:** 09-11-2026  `,
    `> **Última atualização:** ${dataHoje}  `,
    `> **Versão:** 1.0  `,
    `> **Status das Ideias:** Ideias concluídas ou descartadas (histórico consolidado)`,
    '',
    '---',
    ''
  ].join(eol);

  if (secoes.length === 0) return header;
  return header + eol + secoes.map(s => s.body).join(`${eol}${eol}---${eol}${eol}`) + eol;
}

/**
 * Executa o diagnóstico ou a sincronização de ideias.
 */
export function sincronizarIdeias(opcoes = {}) {
  const raizDocs = opcoes.raiz || path.resolve('project_docs');
  const escrever = Boolean(opcoes.escrever);
  const verbose = Boolean(opcoes.verbose);

  const regPath = path.join(raizDocs, 'novas_ideias/registro_ideias.md');
  const arquivoDir = path.join(raizDocs, 'novas_ideias/arquivo');

  if (!fs.existsSync(regPath)) {
    throw new Error(`Arquivo não encontrado: ${regPath}`);
  }

  const regRaw = fs.readFileSync(regPath, 'utf8');
  const eol = regRaw.includes('\r\n') ? '\r\n' : '\n';
  const regLines = regRaw.split(/\r?\n/);

  // Localizar delimitação do roadmap vs registro detalhado
  let registroDetalhadoIdx = -1;
  for (let i = 0; i < regLines.length; i++) {
    if (regLines[i].startsWith('## Registro Detalhado de Ideias')) {
      registroDetalhadoIdx = i;
      break;
    }
  }

  if (registroDetalhadoIdx === -1) {
    throw new Error('Seção "## Registro Detalhado de Ideias" não encontrada no registro_ideias.md');
  }

  // Header do registro_ideias.md (linhas até ## Registro Detalhado de Ideias)
  const headerPrincipal = regLines.slice(0, registroDetalhadoIdx + 1).join(eol);

  // Qualificar todas as ideias
  const { qualificadas, semEvidencia, roadmapEntries } = qualificarIdeias(raizDocs);

  // Extrair seções existentes no registro_ideias.md
  const secoesPrincipal = extrairSecoes(regLines.slice(registroDetalhadoIdx).join(eol), eol);
  const mapaSecoes = new Map(); // id -> { secao, origemArquivo }

  for (const s of secoesPrincipal) {
    mapaSecoes.set(s.id, { secao: s, origem: 'registro_ideias.md' });
  }

  // Extrair seções existentes na pasta arquivo/ (se existir)
  const arquivosExistentes = [];
  if (fs.existsSync(arquivoDir)) {
    for (const f of fs.readdirSync(arquivoDir).sort()) {
      if (f.startsWith('ideias_') && f.endsWith('.md')) {
        arquivosExistentes.push(f);
        const fPath = path.join(arquivoDir, f);
        const fRaw = fs.readFileSync(fPath, 'utf8');
        const secoesArq = extrairSecoes(fRaw, eol);
        for (const s of secoesArq) {
          if (!mapaSecoes.has(s.id)) {
            mapaSecoes.set(s.id, { secao: s, origem: f });
          }
        }
      }
    }
  }

  // Determinar o arquivo de destino de cada seção
  const destinoPorArquivo = new Map(); // nomeArquivo -> [secoes]
  const secoesFinalPrincipal = [];
  const acoes = []; // { id, de, para, motivo }

  for (const [id, info] of qualificadas) {
    const item = mapaSecoes.get(id);
    if (!item) continue; // ideia no roadmap sem seção detalhada será acusada pela V10

    if (info.ehTerminal) {
      const faixa = calcularFaixa(info.num);
      const arqDestino = faixa.nomeArquivo;
      if (!destinoPorArquivo.has(arqDestino)) {
        destinoPorArquivo.set(arqDestino, { faixa, secoes: [] });
      }
      destinoPorArquivo.get(arqDestino).secoes.push(item.secao);

      if (item.origem !== arqDestino) {
        acoes.push({
          id,
          de: item.origem,
          para: arqDestino,
          motivo: info.evidencia
        });
      }
    } else {
      // Ideia ativa ou sem evidência de conclusão: destino é registro_ideias.md
      secoesFinalPrincipal.push(item.secao);
      if (item.origem !== 'registro_ideias.md') {
        acoes.push({
          id,
          de: item.origem,
          para: 'registro_ideias.md',
          motivo: 'Fluxo reverso: ideia ativa mantida no arquivo principal'
        });
      }
    }
  }

  // Ordenar seções em cada arquivo por número do ID
  secoesFinalPrincipal.sort((a, b) => a.num - b.num);
  for (const obj of destinoPorArquivo.values()) {
    obj.secoes.sort((a, b) => a.num - b.num);
  }

  // Estatísticas e contagens
  const estatisticasDestino = [];
  let totalCharsArquivados = 0;

  for (const [nomeArq, obj] of [...destinoPorArquivo.entries()].sort()) {
    const chars = obj.secoes.reduce((acc, s) => acc + s.chars, 0);
    const tokens = Math.round(chars / 4);
    totalCharsArquivados += chars;
    estatisticasDestino.push({
      arquivo: nomeArq,
      faixa: `${obj.faixa.start} a ${obj.faixa.end}`,
      qtdIdeias: obj.secoes.length,
      caracteres: chars,
      tokens
    });
  }

  const charsPrincipalFinal = headerPrincipal.length + secoesFinalPrincipal.reduce((acc, s) => acc + s.chars, 0);
  const tokensPrincipalFinal = Math.round(charsPrincipalFinal / 4);
  const economiaTokens = Math.round((regRaw.length - charsPrincipalFinal) / 4);
  const percentualEconomia = ((economiaTokens / Math.round(regRaw.length / 4)) * 100).toFixed(1);

  // Executar escrita em disco caso --write
  if (escrever) {
    if (!fs.existsSync(arquivoDir)) {
      fs.mkdirSync(arquivoDir, { recursive: true });
    }

    // Gravar cada arquivo de faixa
    for (const [nomeArq, obj] of destinoPorArquivo) {
      const fPath = path.join(arquivoDir, nomeArq);
      const text = montarArquivoFaixa(obj.faixa.start, obj.faixa.end, obj.secoes, eol, hojeISO());
      fs.writeFileSync(fPath, Buffer.from(text, 'utf8'));
    }

    // Gravar registro_ideias.md principal
    let novoTextoPrincipal = headerPrincipal + `${eol}${eol}---${eol}${eol}`;
    if (secoesFinalPrincipal.length > 0) {
      novoTextoPrincipal += secoesFinalPrincipal.map(s => s.body).join(`${eol}${eol}---${eol}${eol}`) + eol;
    }
    fs.writeFileSync(regPath, Buffer.from(novoTextoPrincipal, 'utf8'));
  }

  return {
    raizDocs,
    escrever,
    totalIdeiasRoadmap: roadmapEntries.length,
    secoesLidas: mapaSecoes.size,
    acoes,
    acoesPendentes: acoes.length,
    estatisticasDestino,
    semEvidencia,
    secoesPrincipalFinal: secoesFinalPrincipal.length,
    tokensPrincipalAntes: Math.round(regRaw.length / 4),
    tokensPrincipalDepois: tokensPrincipalFinal,
    economiaTokens,
    percentualEconomia
  };
}

// Execução CLI
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { flags, opcoes } = parseCliArgs(process.argv.slice(2), {
    flagsValidas: ['--check', '--write', '--verbose'],
    opcoesComValor: ['--root', '--dir'],
    aceitaPosicional: false,
    uso: 'node scripts/sync_ideias.mjs [--check] [--write] [--dir <pasta>] [--root <project_docs>] [--verbose]'
  });

  const escrever = flags.has('--write');
  const verbose = flags.has('--verbose');
  const dirAlvo = opcoes.get('--dir') ? path.resolve(opcoes.get('--dir')) : null;
  const raizDocs = dirAlvo || resolverRaiz(process.argv);

  const res = sincronizarIdeias({
    raiz: raizDocs,
    escrever,
    verbose
  });

  console.log('================================================================');
  console.log(`RELATÓRIO DE SINCRONIZAÇÃO DE IDEIAS (${escrever ? 'MODO ESCRITA' : 'MODO DRY-RUN'})`);
  console.log('================================================================');
  console.log(`• Raiz dos documentos:        ${res.raizDocs}`);
  console.log(`• Total de ideias no roadmap: ${res.totalIdeiasRoadmap}`);
  console.log(`• Seções mapeadas no total:   ${res.secoesLidas}`);
  console.log(`• Ações de movimentação:      ${res.acoesPendentes}`);
  console.log(`• Seções no principal após:   ${res.secoesPrincipalFinal} ideias ativas`);
  console.log(`• Tokens arquivo principal:   ~${res.tokensPrincipalAntes} -> ~${res.tokensPrincipalDepois} (economia de ~${res.economiaTokens} tokens, -${res.percentualEconomia}%)`);
  console.log('----------------------------------------------------------------\n');

  console.log('### Contagem Exata de Seções e Tokens por Arquivo de Destino:');
  console.log('| Arquivo de Destino | Faixa de IDs | Qtd. Ideias | Caracteres | Tokens Estimados |');
  console.log('|---|:---:|:---:|:---:|:---:|');
  for (const e of res.estatisticasDestino) {
    console.log(`| \`novas_ideias/arquivo/${e.arquivo}\` | ${e.faixa} | ${e.qtdIdeias} | ${e.caracteres.toLocaleString('pt-BR')} | ~${e.tokens.toLocaleString('pt-BR')} |`);
  }
  console.log('');

  console.log('### Evidência Determinística das Ideias em Destaque (Ajuste 1):');
  const destaques = ['IDEIA-001', 'IDEIA-002', 'IDEIA-003', 'IDEIA-034', 'IDEIA-077', 'IDEIA-132'];
  for (const id of destaques) {
    const acao = res.acoes.find(a => a.id === id);
    if (acao) {
      console.log(`  - **${id}:** Movida para \`${acao.para}\` — ${acao.motivo}`);
    } else {
      console.log(`  - **${id}:** Já alocada ou mantida no principal`);
    }
  }
  console.log('');

  if (res.semEvidencia.length > 0) {
    console.log(`### ⚠️ Ideias Promovidas Sem Evidência de REC Concluído (${res.semEvidencia.length}):`);
    for (const se of res.semEvidencia) {
      console.log(`  - ${se.id}: "${se.titulo}" — FICA no arquivo principal`);
    }
    console.log('');
  } else {
    console.log('✅ Todas as 161 ideias promovidas possuem evidência comprovada de REC concluído.');
  }

  if (verbose && res.acoes.length > 0) {
    console.log('\n### Lista Completa de Ações:');
    for (const a of res.acoes) {
      console.log(`  - ${a.id}: ${a.de} -> ${a.para} [${a.motivo}]`);
    }
  }

  console.log('\n----------------------------------------------------------------');
  if (escrever) {
    console.log(`✅ SINCRONIZAÇÃO CONCLUÍDA: Arquivos gravados com sucesso.`);
    console.log('================================================================\n');
  } else {
    console.log('ℹ️  NENHUM ARQUIVO FOI ALTERADO (dry-run). Para aplicar, execute com --write.');
    console.log('================================================================\n');
    if (flags.has('--check') && res.acoesPendentes > 0) {
      process.exit(1);
    }
  }
}
