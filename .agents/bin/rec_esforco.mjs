#!/usr/bin/env node
/**
 * scripts/rec_esforco.mjs
 * 
 * Classificador / Sugestor de Esforço do Agente de IA (⚡ Low vs 🧠 High)
 * Baseado estritamente em project_docs/convencoes.md §9.
 * 
 * Uso:
 *   node scripts/rec_esforco.mjs --ideia IDEIA-XXX [--write] [--json] [--root <dir>]
 *   node scripts/rec_esforco.mjs --texto "Componente visual em React com Tailwind" [--json]
 *   node scripts/rec_esforco.mjs --audit [--json] [--root <dir>]
 *   npm run rec:esforco -- --ideia IDEIA-152
 */

import fs from 'fs';
import path from 'path';
import { parseCliArgs, resolverRaiz } from './lib/recursos.mjs';
import {
  classificarEsforco,
  extrairIdeiaCompleta,
  atualizarEsforcoNoRegistro
} from './lib/esforco_classificador.mjs';

const { flags, opcoes } = parseCliArgs(process.argv.slice(2), {
  flagsValidas: ['--write', '--aplicar', '--json', '--audit', '--todas'],
  opcoesComValor: ['--ideia', '--texto', '--root'],
  aceitaPosicional: false,
  uso: 'node scripts/rec_esforco.mjs (--ideia IDEIA-XXX | --texto "<texto>" | --audit) [--write] [--json] [--root <dir>]'
});

const raizDocs = resolverRaiz(process.argv);
const ideiaId = opcoes.get('--ideia') ? opcoes.get('--ideia').trim().toUpperCase() : null;
const textoAvulso = opcoes.get('--texto') || null;
const deveGravar = flags.has('--write') || flags.has('--aplicar');
const modoJson = flags.has('--json');
const modoAudit = flags.has('--audit') || flags.has('--todas');

if (!ideiaId && !textoAvulso && !modoAudit) {
  console.error('ERRO: Você deve fornecer --ideia IDEIA-XXX, --texto "<descricao>" ou --audit.');
  console.error('Exemplo: npm run rec:esforco -- --ideia IDEIA-152');
  process.exit(2);
}

// -------------------------------------------------------------
// Modo 1: Análise de Texto Avulso
// -------------------------------------------------------------
if (textoAvulso) {
  const resultado = classificarEsforco({ titulo: textoAvulso, descricao: textoAvulso });
  if (modoJson) {
    console.log(JSON.stringify(resultado, null, 2));
    process.exit(0);
  }

  console.log('\n⚡/🧠 CLASSIFICAÇÃO DE ESFORÇO — GRUPPENEXUS');
  console.log('='.repeat(55));
  console.log(`Texto analisado: "${textoAvulso}"`);
  console.log(`Esforço sugerido: ${resultado.nivel}`);
  console.log(`Scores: High = ${resultado.scoreHigh} | Low = ${resultado.scoreLow}`);
  console.log(`Etapas sugeridas no plano: ${resultado.etapasSugeridas} etapas`);
  if (resultado.justificativa.length > 0) {
    console.log('\nCritérios acionados:');
    resultado.justificativa.forEach(j => console.log(`  • ${j}`));
  }
  process.exit(0);
}

// -------------------------------------------------------------
// Modo 2: Auditoria Geral de Todas as Ideias do Roadmap
// -------------------------------------------------------------
if (modoAudit) {
  const regPath = path.join(raizDocs, 'novas_ideias', 'registro_ideias.md');
  if (!fs.existsSync(regPath)) {
    console.error(`ERRO: Arquivo não encontrado: ${regPath}`);
    process.exit(1);
  }

  const linhas = fs.readFileSync(regPath, 'utf8').split(/\r?\n/);
  const relatorio = [];

  for (const l of linhas) {
    if (/^\|\s*IDEIA-\d{3}\s*\|/.test(l)) {
      const cols = l.split('|').map(c => c.trim());
      const id = cols[1];
      const titulo = cols[2] || '';
      const status = cols[3] || '';
      const esforcoAtual = cols[4] || '⚡ Low';

      const dados = extrairIdeiaCompleta(raizDocs, id);
      const res = classificarEsforco({
        titulo: dados?.titulo || titulo,
        descricao: dados?.descricao || ''
      });

      const diverge = !esforcoAtual.includes(res.esforcoTexto);
      relatorio.push({
        id,
        titulo,
        status,
        esforcoAtual,
        esforcoSugerido: res.nivel,
        diverge,
        scoreHigh: res.scoreHigh,
        scoreLow: res.scoreLow,
        justificativa: res.justificativa
      });
    }
  }

  if (modoJson) {
    console.log(JSON.stringify(relatorio, null, 2));
    process.exit(0);
  }

  const divergencias = relatorio.filter(r => r.diverge);
  console.log('\n📊 AUDITORIA DE ESFORÇO DE IDEIAS (ROADMAP) — GRUPPENEXUS');
  console.log('='.repeat(65));
  console.log(`Total de ideias analisadas: ${relatorio.length}`);
  console.log(`Total de divergências detectadas: ${divergencias.length}`);
  console.log('='.repeat(65));

  if (divergencias.length > 0) {
    console.log('\n⚠️  IDEIAS COM POTENCIAL DIVERGÊNCIA DE ESFORÇO:');
    divergencias.forEach(d => {
      console.log(`\n• [${d.id}] ${d.titulo}`);
      console.log(`  Status: ${d.status} | Atual: ${d.esforcoAtual} ➔ Sugerido: ${d.esforcoSugerido}`);
      console.log(`  Scores: High=${d.scoreHigh} | Low=${d.scoreLow}`);
      if (d.justificativa.length > 0) {
        console.log(`  Gatilhos: ${d.justificativa.join(', ')}`);
      }
    });
    console.log('\nPara atualizar uma ideia específica execute:');
    console.log('  npm run rec:esforco -- --ideia IDEIA-XXX --write');
  } else {
    console.log('\n✔ Todas as ideias do roadmap estão com o esforço perfeitamente alinhado às convenções!');
  }
  process.exit(0);
}

// -------------------------------------------------------------
// Modo 3: Análise de Ideia Específica (--ideia IDEIA-XXX)
// -------------------------------------------------------------
const dados = extrairIdeiaCompleta(raizDocs, ideiaId);
if (!dados) {
  console.error(`ERRO: A ideia "${ideiaId}" não foi encontrada em registro_ideias.md ou na pasta arquivo/.`);
  process.exit(1);
}

const resultado = classificarEsforco({
  titulo: dados.titulo,
  descricao: dados.descricao
});

if (modoJson) {
  console.log(JSON.stringify({
    ideia: dados.id,
    titulo: dados.titulo,
    status: dados.status,
    esforcoAtual: dados.esforcoAtual,
    esforcoSugerido: resultado.nivel,
    esforcoTexto: resultado.esforcoTexto,
    etapasSugeridas: resultado.etapasSugeridas,
    scoreHigh: resultado.scoreHigh,
    scoreLow: resultado.scoreLow,
    justificativa: resultado.justificativa,
    gatilhosHigh: resultado.gatilhosHigh,
    gatilhosLow: resultado.gatilhosLow,
    detalheEtapas: resultado.detalheEtapas,
    origem: dados.arquivoOrigem
  }, null, 2));
  process.exit(0);
}

console.log('\n┌─────────────────────────────────────────────────────────────────┐');
console.log('│ ⚡/🧠 CLASSIFICADOR DE ESFORÇO DO AGENTE — GRUPPENEXUS          │');
console.log('├─────────────────────────────────────────────────────────────────┤');
console.log(`│ Ideia: ${dados.id.padEnd(8)} │ ${dados.titulo.slice(0, 48).padEnd(48)} │`);
console.log(`│ Status: ${dados.status.padEnd(20)} │ Origem: ${dados.arquivoOrigem.padEnd(28)} │`);
console.log('├─────────────────────────────────────────────────────────────────┤');
console.log(`│ Esforço Atual:    ${dados.esforcoAtual.padEnd(46)} │`);
console.log(`│ Esforço Sugerido: ${resultado.nivel.padEnd(46)} │`);
console.log(`│ Pontuação:        High: ${resultado.scoreHigh.toString().padEnd(4)} | Low: ${resultado.scoreLow.toString().padEnd(28)} │`);
console.log(`│ Etapas no Plano:  ${(resultado.etapasSugeridas + ' etapas recomendadas').padEnd(46)} │`);
console.log('├─────────────────────────────────────────────────────────────────┤');
console.log('│ CRITÉRIOS E GATILHOS DETECTADOS:                                │');
if (resultado.gatilhosHigh.length > 0) {
  resultado.gatilhosHigh.forEach(g => {
    console.log(`│ 🧠 ${g.slice(0, 60).padEnd(60)} │`);
  });
}
if (resultado.gatilhosLow.length > 0) {
  resultado.gatilhosLow.forEach(g => {
    console.log(`│ ⚡ ${g.slice(0, 60).padEnd(60)} │`);
  });
}
if (resultado.gatilhosHigh.length === 0 && resultado.gatilhosLow.length === 0) {
  console.log('│ • Nenhum termo de alta complexidade encontrado. Padrão ⚡ Low.   │');
}
console.log('├─────────────────────────────────────────────────────────────────┤');
console.log('│ ROTEIRO ESTIMADO DE DESENVOLVIMENTO:                            │');
resultado.detalheEtapas.forEach(et => {
  console.log(`│ • ${et.slice(0, 60).padEnd(60)} │`);
});
console.log('└─────────────────────────────────────────────────────────────────┘');

if (deveGravar) {
  if (dados.esforcoAtual.includes(resultado.esforcoTexto)) {
    console.log(`\nℹ O esforço de ${dados.id} já está registrado como ${resultado.nivel}. Nenhuma alteração necessária.`);
  } else {
    const resGravar = atualizarEsforcoNoRegistro(raizDocs, dados.id, resultado.nivel);
    if (resGravar.atualizado) {
      console.log(`\n✔ Esforço de ${dados.id} atualizado com sucesso para ${resultado.nivel} em ${resGravar.arquivo}!`);
    } else {
      console.log(`\n⚠️ Não foi possível atualizar ${dados.id} em ${resGravar.arquivo}.`);
    }
  }
} else if (!dados.esforcoAtual.includes(resultado.esforcoTexto)) {
  console.log(`\n💡 Dica: O esforço atual (${dados.esforcoAtual}) difere do sugerido (${resultado.nivel}).`);
  console.log(`   Para aplicar automaticamente no registro_ideias.md execute:`);
  console.log(`   npm run rec:esforco -- --ideia ${dados.id} --write`);
}

