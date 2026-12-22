#!/usr/bin/env node
// Registro e controle dos lotes do /planejar-goal (Nível 0). Motor em lib/lotes.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { parseCliArgs } from './lib/recursos.mjs';
import { carregarNexusConfig, resolverConfigProjeto, resolverPerfil } from './lib/stack_adapters.mjs';
import {
  LoteError, arquivarPlano, concluirLote, iniciarLote, listarPlanos, resolverArquivoPlano,
} from './lib/lotes.mjs';

const USO = `harness:lotes -- <comando>
  listar [--json]
  validar <arquivo>
  iniciar <arquivo> --lote N [--retomar | --reexecutar]
  concluir <arquivo> --lote N
  arquivar <arquivo>`;

function imprimirPlano(p) {
  console.log(`\n📦 ${p.meta.titulo ?? p.arquivo} — ${p.resumo.executados}/${p.resumo.total} executados, ${p.resumo.concluidos} concluídos`);
  console.log(`   Arquivo: ${p.arquivo} | Branch: ${p.meta.branch ?? '—'}`);
  for (const e of p.erros) console.log(`   ⚠️ ${e}`);
  for (const l of p.lotes) {
    const extra = [
      l.itens.map((i) => i.id).join(', '),
      l.iniciadoEm && `iniciado em ${l.iniciadoEm}`,
      l.pendencias.length && `aguarda Lote ${l.pendencias.join(', ')}`,
      l.homologacaoPendente.length && `homologação pendente no Lote ${l.homologacaoPendente.join(', ')}`,
    ].filter(Boolean).join(' | ');
    console.log(`   ${l.statusLabel} · Lote ${l.numero} — ${l.titulo}${extra ? ` (${extra})` : ''}`);
  }
  if (p.valido) console.log(`   ➡️ ${p.proximo ? `Próximo: Lote ${p.proximo}` : 'Nenhum lote liberado para execução.'}`);
}

function main() {
  const { flags, opcoes, posicional } = parseCliArgs(process.argv.slice(2), {
    flagsValidas: ['--json', '--retomar', '--reexecutar'],
    opcoesComValor: ['--lote', '--root'],
    uso: USO,
  });
  const [comando = 'listar', arquivo] = posicional;
  const config = carregarNexusConfig(process.cwd());
  if (resolverPerfil(config).nome !== 'enterprise') {
    throw new LoteError('O registro de lotes está disponível apenas no perfil enterprise.');
  }
  const raiz = path.resolve(opcoes.get('--root') ?? resolverConfigProjeto(config).docsDir ?? 'project_docs');
  if (!fs.existsSync(path.join(raiz, 'checklist_master.md'))) throw new LoteError(`Documentação não encontrada em ${raiz}.`);

  if (comando === 'listar') {
    const planos = listarPlanos(raiz);
    if (flags.has('--json')) console.log(JSON.stringify(planos, null, 2));
    else if (planos.length === 0) console.log('Nenhum plano de lotes ativo.');
    else planos.forEach(imprimirPlano);
    return 0;
  }

  const exigeLote = comando === 'iniciar' || comando === 'concluir';
  const numero = Number(opcoes.get('--lote'));
  if (!['validar', 'iniciar', 'concluir', 'arquivar'].includes(comando) || !arquivo
    || (exigeLote && !(Number.isInteger(numero) && numero > 0))) {
    console.error(`Uso: ${USO}`);
    return 2;
  }

  if (comando === 'validar') {
    const nome = path.basename(resolverArquivoPlano(raiz, arquivo));
    const plano = listarPlanos(raiz).find((p) => p.arquivo === nome);
    if (!plano.valido) throw new LoteError(`Plano inválido:\n- ${plano.erros.join('\n- ')}`);
    console.log(`✅ ${nome}: plano válido (${plano.lotes.length} lote(s)).`);
  } else if (comando === 'iniciar') {
    const lote = iniciarLote(raiz, arquivo, numero, { retomar: flags.has('--retomar'), reexecutar: flags.has('--reexecutar') });
    console.log(`✅ Lote ${numero} liberado para execução: ${lote.titulo}`);
    if (lote.homologacaoPendente.length) console.log(`⚠️ Homologação pendente no Lote ${lote.homologacaoPendente.join(', ')}.`);
  } else if (comando === 'concluir') {
    concluirLote(raiz, arquivo, numero);
    console.log(`✅ Lote ${numero} concluído.`);
  } else {
    const destino = arquivarPlano(raiz, arquivo);
    console.log(`✅ Plano arquivado em ${path.relative(process.cwd(), destino)}.`);
  }
  return 0;
}

try {
  process.exitCode = main();
} catch (e) {
  if (!(e instanceof LoteError)) throw e;
  console.error(`❌ ${e.message}`);
  process.exitCode = 1;
}
