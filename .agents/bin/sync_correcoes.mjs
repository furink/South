// sync:correcoes — sincroniza e particiona as seções de correções de defeitos
// entre o registro principal (correcoes/registro_correcoes.md) e os arquivos
// históricos (correcoes/arquivo/bugs_XXX_a_YYY.md em faixas de 25 IDs).
//
// Uso:
//   node scripts/sync_correcoes.mjs                    # Modo dry-run / check (não altera disco)
//   node scripts/sync_correcoes.mjs --check            # Modo check explícito (código 1 se divergir)
//   node scripts/sync_correcoes.mjs --write            # Aplica a sincronização em disco
//   node scripts/sync_correcoes.mjs --dir <pasta>      # Limita / ensaio em cópia de project_docs
//   node scripts/sync_correcoes.mjs --verbose          # Exibe lista completa de evidências

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolverRaiz, parseCliArgs, hojeISO } from './lib/recursos.mjs';

const RAIZ_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Calcula a faixa de 25 IDs a partir do número do bug.
 * Ex: 1 -> 1 a 25; 26 -> 26 a 50; 51 -> 51 a 75.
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
    nomeArquivo: `bugs_${sStr}_a_${eStr}.md`
  };
}

/**
 * Qualifica de forma determinística quais defeitos são terminais (arquiváveis) e quais ativos.
 * Regra:
 * - Status contém ✅ ou ❌ (Corrigido / Inválido) -> Terminal (Arquivável).
 * - Status contém 🐛 ou 🔄 (Aberto / Em Correção) -> Ativo (Permanência no arquivo principal).
 */
export function qualificarBugs(raizDocs) {
  const regPath = path.join(raizDocs, 'correcoes', 'registro_correcoes.md');
  const regLines = fs.existsSync(regPath) ? fs.readFileSync(regPath, 'utf8').split(/\r?\n/) : [];

  const qualificadas = new Map(); // id -> info
  const tabelaEntries = [];

  let emTabela = false;
  for (const line of regLines) {
    if (line.startsWith('## Tabela Geral de Correções')) {
      emTabela = true;
      continue;
    }
    if (emTabela && line.startsWith('## ')) {
      emTabela = false;
      continue;
    }
    if (emTabela && line.startsWith('| BUG-')) {
      const cols = line.split('|').map(c => c.trim());
      const id = cols[1];
      const titulo = cols[2];
      const recurso = cols[3];
      const severidade = cols[4];
      const status = cols[5];
      const mNum = id.match(/BUG-(\d+)/);
      const num = mNum ? parseInt(mNum[1], 10) : 0;

      const ehTerminal = status.includes('✅') || status.includes('❌') || /corrigido|invalido|wontfix|cancelado/i.test(status);

      const info = {
        id,
        num,
        titulo,
        recurso,
        severidade,
        status,
        ehTerminal,
        evidencia: ehTerminal ? `Status terminal no índice: ${status}` : `Status ativo: ${status}`,
        rawLine: line
      };

      tabelaEntries.push(info);
      qualificadas.set(id, info);
    }
  }

  return { qualificadas, tabelaEntries };
}

/**
 * Extrai seções detalhadas a partir do conteúdo de um arquivo de correções.
 * Remove rigorosamente linhas vazias e separadores `---` no final de cada seção.
 */
export function extrairSecoes(conteudo, eol = '\n') {
  const lines = conteudo.split(/\r?\n/);
  const secoes = [];
  const regexH = /^###\s+(BUG-(\d+))(?:[:\s—–-]+(.*))?$/;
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
 * Monta o conteúdo formatado de um arquivo de histórico para uma faixa.
 */
export function montarArquivoFaixa(start, end, secoes, eol = '\n', dataHoje = '10-11-2026') {
  const sStr = String(start).padStart(3, '0');
  const eStr = String(end).padStart(3, '0');
  const header = [
    `# Arquivo de Correções de Defeitos — GruppeDesktop (Faixa ${sStr} a ${eStr})`,
    '',
    `> **Criado em:** 10-11-2026  `,
    `> **Última atualização:** ${dataHoje}  `,
    `> **Versão:** 1.0  `,
    `> **Status dos Defeitos:** Defeitos corrigidos ou arquivados (histórico consolidado)`,
    '',
    '---',
    ''
  ].join(eol);

  if (secoes.length === 0) return header;
  return header + eol + secoes.map(s => s.body).join(`${eol}${eol}---${eol}${eol}`) + eol;
}

/**
 * Executa o diagnóstico ou a sincronização e particionamento de correções.
 */
export function sincronizarCorrecoes(opcoes = {}) {
  const raizDocs = opcoes.raiz || path.resolve('project_docs');
  const escrever = Boolean(opcoes.escrever);
  const verbose = Boolean(opcoes.verbose);

  const regPath = path.join(raizDocs, 'correcoes', 'registro_correcoes.md');
  const arquivoDir = path.join(raizDocs, 'correcoes', 'arquivo');

  if (!fs.existsSync(regPath)) {
    throw new Error(`Arquivo não encontrado: ${regPath}`);
  }

  const regRaw = fs.readFileSync(regPath, 'utf8');
  const crlfCount = (regRaw.match(/\r\n/g) || []).length;
  const lfCount = (regRaw.match(/\n/g) || []).length - crlfCount;
  const eol = crlfCount >= lfCount ? '\r\n' : '\n';
  const regLines = regRaw.split(/\r?\n/);

  // Localizar delimitação da tabela geral vs registro detalhado
  let registroDetalhadoIdx = -1;
  for (let i = 0; i < regLines.length; i++) {
    if (regLines[i].startsWith('## Registro Detalhado de Defeitos')) {
      registroDetalhadoIdx = i;
      break;
    }
  }

  if (registroDetalhadoIdx === -1) {
    throw new Error('Seção "## Registro Detalhado de Defeitos" não encontrada no registro_correcoes.md');
  }

  // Header do registro_correcoes.md (linhas até ## Registro Detalhado de Defeitos)
  const headerLines = regLines.slice(0, registroDetalhadoIdx);
  // Atualiza versão e data no cabeçalho se houver alteração
  const headerPrincipal = headerLines.join(eol);

  // Qualificar todos os bugs
  const { qualificadas, tabelaEntries } = qualificarBugs(raizDocs);

  // Extrair seções existentes no registro_correcoes.md
  const secoesPrincipal = extrairSecoes(regLines.slice(registroDetalhadoIdx).join(eol), eol);
  const mapaSecoes = new Map(); // id -> { secao, origem }

  for (const s of secoesPrincipal) {
    mapaSecoes.set(s.id, { secao: s, origem: 'registro_correcoes.md' });
  }

  // Extrair seções existentes na pasta arquivo/ (se existir)
  const arquivosExistentes = [];
  if (fs.existsSync(arquivoDir)) {
    for (const f of fs.readdirSync(arquivoDir).sort()) {
      if (!f.endsWith('.md')) continue;
      const fPath = path.join(arquivoDir, f);
      const fContent = fs.readFileSync(fPath, 'utf8');
      const fSecoes = extrairSecoes(fContent, eol);
      arquivosExistentes.push({ nome: f, caminho: fPath, secoes: fSecoes });
      for (const s of fSecoes) {
        if (mapaSecoes.has(s.id)) {
          // Duplicação encontrada!
        }
        mapaSecoes.set(s.id, { secao: s, origem: `arquivo/${f}` });
      }
    }
  }

  // Determinar alocação esperada
  const secoesEsperadasPrincipal = [];
  const secoesPorArquivoFaixa = new Map(); // nomeArquivo -> { start, end, secoes: [] }

  // Determinar maior ID para saber faixas necessárias
  let maxId = 0;
  for (const item of tabelaEntries) {
    if (item.num > maxId) maxId = item.num;
  }
  for (const [id, s] of mapaSecoes.entries()) {
    const num = s.secao.num;
    if (num > maxId) maxId = num;
  }

  // Criar faixas com base nos IDs
  const totalFaixas = Math.max(1, Math.ceil(maxId / 25));
  for (let f = 1; f <= totalFaixas; f++) {
    const start = (f - 1) * 25 + 1;
    const end = start + 24;
    const { nomeArquivo } = calcularFaixa(start);
    secoesPorArquivoFaixa.set(nomeArquivo, { start, end, secoes: [] });
  }

  // Distribuir as seções
  const divergencias = [];

  for (const [id, itemQual] of qualificadas.entries()) {
    const entrySecao = mapaSecoes.get(id);
    if (!entrySecao) {
      divergencias.push({
        id,
        tipo: 'SECAO_FALTANTE',
        mensagem: `Seção de detalhe de ${id} não encontrada nem no registro principal nem no arquivo histórico`
      });
      continue;
    }

    if (itemQual.ehTerminal) {
      const { nomeArquivo } = calcularFaixa(itemQual.num);
      let faixaEntry = secoesPorArquivoFaixa.get(nomeArquivo);
      if (!faixaEntry) {
        const { start, end } = calcularFaixa(itemQual.num);
        faixaEntry = { start, end, secoes: [] };
        secoesPorArquivoFaixa.set(nomeArquivo, faixaEntry);
      }
      faixaEntry.secoes.push(entrySecao.secao);

      if (entrySecao.origem !== `arquivo/${nomeArquivo}`) {
        divergencias.push({
          id,
          tipo: 'LOCAL_INCORRETO',
          esperado: `arquivo/${nomeArquivo}`,
          atual: entrySecao.origem,
          mensagem: `${id} é terminal (${itemQual.status}), deve estar em arquivo/${nomeArquivo}, mas está em ${entrySecao.origem}`
        });
      }
    } else {
      // Ativa
      secoesEsperadasPrincipal.push(entrySecao.secao);
      if (entrySecao.origem !== 'registro_correcoes.md') {
        divergencias.push({
          id,
          tipo: 'LOCAL_INCORRETO',
          esperado: 'registro_correcoes.md',
          atual: entrySecao.origem,
          mensagem: `${id} é ativa (${itemQual.status}), deve estar em registro_correcoes.md, mas está em ${entrySecao.origem}`
        });
      }
    }
  }

  // Ordenar seções em cada arquivo por num
  secoesEsperadasPrincipal.sort((a, b) => a.num - b.num);
  for (const faixa of secoesPorArquivoFaixa.values()) {
    faixa.secoes.sort((a, b) => a.num - b.num);
  }

  // Relatório e Gravação
  const relatorio = {
    totalBugs: tabelaEntries.length,
    ativos: secoesEsperadasPrincipal.length,
    terminais: tabelaEntries.length - secoesEsperadasPrincipal.length,
    faixas: [...secoesPorArquivoFaixa.entries()].map(([nome, f]) => ({
      nome,
      faixa: `${f.start} a ${f.end}`,
      quantidade: f.secoes.length
    })),
    divergencias,
    modificou: false
  };

  if (escrever) {
    if (!fs.existsSync(arquivoDir)) {
      fs.mkdirSync(arquivoDir, { recursive: true });
    }

    // Gravar arquivos de faixa
    const dataHoje = hojeISO().split('-').reverse().join('-');
    for (const [nomeArquivo, f] of secoesPorArquivoFaixa.entries()) {
      if (f.secoes.length === 0) continue;
      const conteudoFaixa = montarArquivoFaixa(f.start, f.end, f.secoes, eol, dataHoje);
      const destPath = path.join(arquivoDir, nomeArquivo);
      fs.writeFileSync(destPath, conteudoFaixa, 'utf8');
    }

    // Montar registro_correcoes.md enxuto
    let corpoPrincipal = '';
    corpoPrincipal += headerPrincipal + eol;
    corpoPrincipal += '## Registro Detalhado de Defeitos Ativos' + eol + eol;
    corpoPrincipal += '> **Nota:** As seções detalhadas de correções concluídas (`✅ Corrigido`) ou descartadas (`❌ Inválido`) são mantidas no diretório `project_docs/correcoes/arquivo/` em faixas de 25 IDs (ex.: `bugs_001_a_025.md`), preservando a janela de contexto dos agentes. Defeitos ativos (`🐛 Aberto`, `🔄 Em Correção`) são mantidos detalhados abaixo até sua resolução.' + eol + eol;

    if (secoesEsperadasPrincipal.length > 0) {
      corpoPrincipal += secoesEsperadasPrincipal.map(s => s.body).join(`${eol}${eol}---${eol}${eol}`) + eol;
    } else {
      corpoPrincipal += '*(Nenhum defeito ativo no momento. Todos os defeitos reportados encontram-se formalmente corrigidos e arquivados).*' + eol;
    }

    fs.writeFileSync(regPath, corpoPrincipal, 'utf8');
    relatorio.modificou = true;
  }

  return relatorio;
}

// Execução via CLI direta
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const { flags, opcoes } = parseCliArgs(process.argv.slice(2), {
    flagsValidas: ['--write', '--check', '--verbose'],
    opcoesComValor: ['--root', '--dir'],
    aceitaPosicional: false,
    uso: 'node scripts/sync_correcoes.mjs [--write] [--check] [--verbose] [--root <project_docs>] [--dir <pasta>]'
  });

  const raiz = resolverRaiz(process.argv, opcoes.get('--dir') || opcoes.get('--root'));
  const escrever = flags.has('--write');
  const verbose = flags.has('--verbose');
  const check = flags.has('--check');

  try {
    const rel = sincronizarCorrecoes({ raiz, escrever, verbose });

    console.log(`\n📊 Sincronização de Correções (Bugs):`);
    console.log(`- Total de defeitos no índice: ${rel.totalBugs}`);
    console.log(`- Defeitos ativos (arquivo principal): ${rel.ativos}`);
    console.log(`- Defeitos terminais (arquivados): ${rel.terminais}`);
    for (const f of rel.faixas) {
      console.log(`  * ${f.nome} (Faixa ${f.faixa}): ${f.quantidade} seções`);
    }

    if (rel.divergencias.length > 0) {
      console.log(`\n⚠️  Divergências detectadas (${rel.divergencias.length}):`);
      for (const d of rel.divergencias.slice(0, 10)) {
        console.log(`  - [${d.id}] ${d.mensagem}`);
      }
      if (rel.divergencias.length > 10) {
        console.log(`  ... e mais ${rel.divergencias.length - 10} divergências.`);
      }
    } else {
      console.log(`\n✅ Nenhuma divergência: seções de defeitos corretamente alocadas.`);
    }

    if (escrever) {
      console.log(`\n✅ Sincronização concluída em disco com sucesso!`);
    } else if (check && rel.divergencias.length > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error(`\n❌ Erro durante a sincronização de correções:`, err.message);
    process.exit(1);
  }
}

