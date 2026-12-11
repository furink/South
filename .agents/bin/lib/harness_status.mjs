// Estado agregado do Harness Health HUD (Nível 0, sem LLM). Lido pelo servidor do Escritório em GET /api/harness.
import fs from 'fs';
import path from 'path';
import { carregarPolitica, verificarBranch, branchAtual } from './blast_radius.mjs';
import { lerJson, lerHandoff } from './handoff.mjs';
import { resolverConfigProjeto, resolverStackAdapter } from './stack_adapters.mjs';
import { carregarManifestoHarness, listarSkillsResolvidas } from './harness_layers.mjs';

const tokens = (t) => Math.ceil(t.length / 4);
const ler = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');

export function montarStatusHarness(cwd, ideBridgeStatus = null) {
  const config = lerJson(path.join(cwd, '.agents/nexus.config.json'), {});
  const orc = config.tokenBudget || {};
  const rules = path.join(cwd, '.agents/rules');
  const fixos = [path.join(cwd, '.agents/AGENTS.md'), ...(fs.existsSync(rules) ? fs.readdirSync(rules).filter((f) => f.endsWith('.md')).map((f) => path.join(rules, f)) : [])];
  const pitfallsTxt = ler(path.join(cwd, '.agents/memory/pitfalls.md'));
  const usado = fixos.reduce((s, f) => s + tokens(ler(f)), 0) + tokens(pitfallsTxt);
  const entradas = pitfallsTxt.split(/\r?\n/).filter((l) => l.startsWith('- [scope:')).length;

  let runs = [];
  try { runs = ler(path.join(cwd, '.agents/logs/harness_runs.jsonl')).split(/\r?\n/).filter(Boolean).slice(-200).map((l) => JSON.parse(l)); } catch { /* log parcial */ }
  const loops = runs.filter((r) => r.tipo !== 'ralph');
  const ultimo = loops.at(-1) || null;
  const heal = loops.reduce((s, r) => s + (Array.isArray(r.heal) ? r.heal.filter((h) => !h.endsWith(':falhou')).length : 0), 0);

  let branch = '';
  let lock = { ok: true };
  try {
    const headTxt = ler(path.join(cwd, '.git/HEAD')).trim();
    const m = headTxt.match(/^ref:\s*refs\/heads\/(.+)$/);
    branch = m ? m[1].trim() : branchAtual(cwd);
    lock = verificarBranch(branch, carregarPolitica(config), {});
  } catch { /* sem git */ }

  const h = lerHandoff(cwd);
  const inbox = lerJson(path.join(cwd, '.agents/inbox.json'), { itens: [] }).itens || [];
  const contar = (s) => inbox.filter((i) => i.status === s).length;
  const sp = lerJson(path.join(cwd, '.agents/safe_point.json'), null);
  const projeto = resolverConfigProjeto(config);
  const adapter = resolverStackAdapter(config);
  const manifest = carregarManifestoHarness(cwd);
  const skillsRes = listarSkillsResolvidas(cwd, { config, manifest });

  return {
    gerado_em: new Date().toISOString(),
    projeto: { nome: projeto.projectName, stack: adapter.stack, perfil: projeto.profile },
    camadas: {
      manifesto_versao: manifest.version || null,
      skills_core_ativas: skillsRes.filter((s) => s.ativa && s.tier === 'core').length,
      skills_plugaveis_ativas: skillsRes.filter((s) => s.ativa && s.tier === 'pluggable').length,
      skills_custom_ativas: skillsRes.filter((s) => s.ativa && s.tier === 'custom').length,
      skills_inativas: skillsRes.filter((s) => !s.ativa).length,
    },
    orcamento: { usado, teto: orc.alwaysLoadedMaxTokens || null, pitfalls: entradas, pitfallsTeto: orc.pitfallsMaxEntries || null },
    evals: { status: ultimo ? (ultimo.resultado === 'ok' ? 'passing' : 'failing') : 'desconhecido', ultimo_em: ultimo?.ts || null, falhas: ultimo?.falhas ?? null },
    blast_radius: { branch, branch_protegida_bloqueada: !lock.ok },
    autocura: { sincronizacoes_ok: heal, execucoes: loops.length },
    ralph: {
      estado: h.estado, tarefa_id: h.tarefa_id, iteracao: h.iteracao, persona: h.persona,
      tentativas_falhas: h.failed_attempts, safe_point_ativo: Boolean(sp),
      safe_points_confirmados: runs.filter((r) => r.tipo === 'ralph' && r.resultado === 'ok').length,
      inbox: { pendente: contar('pendente'), em_execucao: contar('em_execucao'), aguardando_humano: contar('aguardando_humano'), bloqueada: contar('bloqueada') },
    },
    ide: ideBridgeStatus || {
      connected: false,
      ide: null,
      telemetry: { activeFile: null, diagnostics: { errors: 0, warnings: 0 }, branch: null }
    },
  };
}
