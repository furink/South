#!/usr/bin/env node
// Helper Nível 0 para o agente reportar progresso granular durante uma execução do Ralph Loop.
// Uso: npm run ralph:progress -- --passo 2 --total 5 --etapa "Editando componente X"
import path from 'path';
import { fileURLToPath } from 'url';
import { gravarHandoff, lerHandoff } from './lib/handoff.mjs';
import {
  calcularPercentualAgente,
  normalizarEtapaTexto,
  registrarEventoRalphLive,
} from './lib/ralph_live.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RAIZ_PADRAO = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');

/**
 * Registra marco de progresso do agente no ralph_live.jsonl e no handoff.json.
 */
export function registrarProgressoRalph({
  cwd = RAIZ_PADRAO,
  passo = null,
  total = null,
  pct = null,
  etapa = '',
  id = null,
  tentativa = null,
} = {}) {
  const h = lerHandoff(cwd);
  const itemId = id || h.tarefa_id || null;
  const tent = Number(tentativa) || Number(h.iteracao) || 1;
  const tNum = Number(total);
  const pNum = Number(passo);
  const temPassos = Number.isFinite(tNum) && tNum > 0 && Number.isFinite(pNum) && pNum >= 0;
  const totalNorm = temPassos ? Math.round(tNum) : 0;
  const passoNorm = temPassos ? Math.min(totalNorm, Math.max(0, Math.round(pNum))) : 0;
  const percentual = calcularPercentualAgente({
    passo: temPassos ? passoNorm : null,
    total: temPassos ? totalNorm : null,
    percentual: pct,
  });
  const etapaTexto = normalizarEtapaTexto(
    etapa || (temPassos ? `Etapa ${passoNorm}/${totalNorm}` : `Progresso ${percentual}%`)
  );

  const evento = {
    tipo: 'evento',
    evento: 'progresso',
    id: itemId,
    tentativa: tent,
    passo: passoNorm,
    total: totalNorm,
    percentual,
    etapa: etapaTexto,
    origem: 'agente',
  };

  registrarEventoRalphLive(cwd, evento);
  gravarHandoff(cwd, {
    progresso_atual: {
      percentual,
      passo: passoNorm,
      total: totalNorm,
      etapa: etapaTexto,
      atualizado_em: new Date().toISOString(),
    },
  });

  return evento;
}

function main() {
  const args = process.argv.slice(2);
  const val = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
  };

  if (args.includes('--help') || args.includes('-h')) {
    console.log(
      'Uso: npm run ralph:progress -- --passo <n> --total <n> --etapa "<descrição>" [--pct <10-85>] [--id <itemId>]'
    );
    process.exit(0);
  }

  const cwd = val('--cwd') ? path.resolve(val('--cwd')) : RAIZ_PADRAO;
  const res = registrarProgressoRalph({
    cwd,
    passo: val('--passo'),
    total: val('--total'),
    pct: val('--pct') ?? val('--percentual'),
    etapa: val('--etapa') || '',
    id: val('--id'),
    tentativa: val('--tentativa'),
  });

  console.log(
    `📊 Progresso registrado [${res.id || 'TAREFA'}]: ${res.percentual}%${res.total ? ` (${res.passo}/${res.total})` : ''} — ${res.etapa}`
  );
}

const isEntrypoint = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isEntrypoint) {
  main();
}
