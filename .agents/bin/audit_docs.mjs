// audit:docs — Motor unificado de auditoria de integridade da documentação (V1 a V14).
// Implementa as verificações descritas em .agents/skills/auditoria-docs/SKILL.md.
//
// Uso: node scripts/audit_docs.mjs [--root <project_docs>] [--repo <raiz_repo>] [--profile <lite|enterprise>] [--verbose]
// Saída: Relatório em Markdown estruturado; código de saída 1 em caso de erro, 0 se aprovado.

import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { resolverRaiz, parseCliArgs } from './lib/recursos.mjs';
import { auditarV1, auditarV2, auditarV3 } from './lib/audit_recursos.mjs';
import { auditarV4, auditarV5 } from './lib/audit_glossario.mjs';
import { auditarV6, auditarV7 } from './lib/audit_correcoes_alerta.mjs';
import { auditarV10 } from './lib/audit_colisoes.mjs';
import { auditarV14 } from './lib/audit_links.mjs';
import { carregarNexusConfig } from './lib/stack_adapters.mjs';
import { resolverPerfil } from './lib/nexus_profiles.mjs';

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const RAIZ_REPO = SCRIPTS_DIR.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(SCRIPTS_DIR, '..', '..')
  : path.resolve(SCRIPTS_DIR, '..');

function criarVerificacoes({ repoRoot, raiz, perfil, config, verbose }) {
  return [
    { id: 'V1', nome: 'Checklist ↔ Especificação Geral', fn: () => auditarV1(raiz) },
    { id: 'V2', nome: 'Recursos ↔ Diretórios e Ideias de Origem', fn: () => auditarV2(raiz) },
    { id: 'V3', nome: 'Recursos em Desenvolvimento ↔ Implementados', fn: () => auditarV3(raiz) },
    { id: 'V4', nome: 'Glossário — Termos Órfãos', fn: () => auditarV4(raiz) },
    { id: 'V5', nome: 'Glossário — Termos Faltantes', fn: () => auditarV5(raiz) },
    { id: 'V6', nome: 'Bugs ↔ Checklist', fn: () => auditarV6(raiz) },
    { id: 'V7', nome: '.alerta.yaml — IDs Válidos e Sincronização de Status', fn: () => auditarV7(raiz, { repoRoot, config }) },
    {
      id: 'V8',
      nome: 'Modal de Novidades (releasesData.ts) ↔ Versão Atual (package.json)',
      fn: () => {
        if (!config?.whatsNewFile) return [];
        const whatsNewAbs = path.join(repoRoot, config.whatsNewFile);
        if (!fs.existsSync(whatsNewAbs)) {
          return [{ nivel: 'erro', regra: 'V8', detalhe: `whatsNewFile configurado não encontrado: ${config.whatsNewFile}`, arquivo: config.whatsNewFile }];
        }
        const whatsNewScript = path.join(SCRIPTS_DIR, 'sync_whats_new.mjs');
        if (path.resolve(repoRoot) !== path.resolve(RAIZ_REPO) || !fs.existsSync(whatsNewScript)) return [];
        const r = spawnSync(process.execPath, [whatsNewScript, '--check'], { cwd: repoRoot, encoding: 'utf8' });
        if (r.status !== 0) {
          return [{ nivel: 'erro', regra: 'V8', detalhe: (r.stderr || r.stdout || 'Falha na validação do Modal de Novidades').trim(), arquivo: config.whatsNewFile }];
        }
        return [];
      }
    },
    {
      id: 'V9',
      nome: 'Harness Multiplataforma (.agents/ ↔ Claude Code / Cursor)',
      fn: () => {
        const r = spawnSync(
          process.execPath,
          [path.join(SCRIPTS_DIR, 'sync_harness.mjs'), '--check', '--root', repoRoot, '--profile', perfil.nome],
          { cwd: repoRoot, encoding: 'utf8' }
        );
        if (r.status !== 0) {
          return [{ nivel: 'erro', regra: 'V9', detalhe: (r.stderr || r.stdout || 'Harness desatualizado em relação a .agents/').trim(), arquivo: '.agents/' }];
        }
        return [];
      }
    },
    { id: 'V10', nome: 'Colisões de Identificadores', fn: () => auditarV10(raiz) },
    {
      id: 'V11',
      nome: 'Metadados (frontmatter) dos Arquivos de Recurso',
      fn: () => {
        const achados = [];
        const rFm = spawnSync(process.execPath, [path.join(SCRIPTS_DIR, 'audit_frontmatter.mjs'), '--check', '--root', raiz], { encoding: 'utf8' });
        if (rFm.status !== 0) {
          achados.push({ nivel: 'erro', regra: 'V11', detalhe: 'Erros de validação de frontmatter detectados (execute npm run audit:frontmatter)', arquivo: 'project_docs/' });
        }
        const rSt = spawnSync(process.execPath, [path.join(SCRIPTS_DIR, 'sync_status.mjs'), '--check', '--root', raiz], { encoding: 'utf8' });
        if (rSt.status !== 0) {
          achados.push({ nivel: 'erro', regra: 'V11', detalhe: 'Divergência entre status do frontmatter e checklist (execute npm run sync:status)', arquivo: 'checklist_master.md' });
        }
        return achados;
      }
    },
    {
      id: 'V12',
      nome: 'Colocação e Sincronização de Seções de Ideias',
      fn: () => {
        // Se novas_ideias/arquivo ainda não existe no ambiente (como no Bloco 1 antes da escrita),
        // a verificação é no-op para não ficar vermelha antes do commit de dados (Ajuste 4).
        const arqDir = path.join(raiz, 'novas_ideias', 'arquivo');
        if (!fs.existsSync(arqDir)) return [];

        const achados = [];
        const rSync = spawnSync(process.execPath, [path.join(SCRIPTS_DIR, 'sync_ideias.mjs'), '--check', '--root', raiz], { encoding: 'utf8' });
        if (rSync.status !== 0) {
          achados.push({
            nivel: 'erro',
            regra: 'V12',
            detalhe: 'Divergência na colocação de seções de ideias (execute npm run sync:ideias -- --write)',
            arquivo: 'novas_ideias/registro_ideias.md'
          });
        }
        return achados;
      }
    },
    {
      id: 'V13',
      nome: 'Colocação e Sincronização de Seções de Correções',
      fn: () => {
        const arqDir = path.join(raiz, 'correcoes', 'arquivo');
        if (!fs.existsSync(arqDir)) return [];

        const achados = [];
        const rSync = spawnSync(process.execPath, [path.join(SCRIPTS_DIR, 'sync_correcoes.mjs'), '--check', '--root', raiz], { encoding: 'utf8' });
        if (rSync.status !== 0) {
          achados.push({
            nivel: 'erro',
            regra: 'V13',
            detalhe: 'Divergência na colocação de seções de correções (execute npm run sync:correcoes -- --write)',
            arquivo: 'correcoes/registro_correcoes.md'
          });
        }
        return achados;
      }
    },
    {
      id: 'V14',
      nome: 'Integridade de Links Internos (Broken Links)',
      fn: () => auditarV14(raiz, { verbose })
    }
  ];
}

export function executarAuditoriaDocs({ repoRoot = RAIZ_REPO, docsRoot = null, profileOverride = null, verbose = false } = {}) {
  const repoResolvido = path.resolve(repoRoot);
  const config = carregarNexusConfig(repoResolvido);
  const perfil = resolverPerfil(config, profileOverride);
  const raiz = docsRoot
    ? path.resolve(docsRoot)
    : path.resolve(repoResolvido, config.docsDir || 'project_docs');

  const dHoje = new Date();
  const pZero = n => String(n).padStart(2, '0');
  const dataFormatada = `${pZero(dHoje.getDate())}-${pZero(dHoje.getMonth() + 1)}-${dHoje.getFullYear()}`;

  const verificacoes = criarVerificacoes({ repoRoot: repoResolvido, raiz, perfil, config, verbose });
  const ativas = new Set(perfil.auditoriaDocs.verificacoesAtivas);

  const resultados = [];
  const ignoradas = [];
  let totalErros = 0;
  let totalAlertas = 0;

  for (const v of verificacoes) {
    if (!ativas.has(v.id)) {
      ignoradas.push({ id: v.id, nome: v.nome });
      continue;
    }
    let itens = [];
    try {
      itens = v.fn();
    } catch (err) {
      itens = [{ nivel: 'erro', regra: v.id, detalhe: `Erro inesperado durante a execução da verificação: ${err.message}`, arquivo: '—' }];
    }
    const erros = itens.filter(i => i.nivel === 'erro');
    const alertas = itens.filter(i => i.nivel === 'alerta');
    totalErros += erros.length;
    totalAlertas += alertas.length;
    resultados.push({ ...v, itens, erros, alertas, ok: itens.length === 0 });
  }

  return {
    perfil,
    repoRoot: repoResolvido,
    raiz,
    dataFormatada,
    verificacoes,
    resultados,
    ignoradas,
    semInconsistencias: resultados.filter(r => r.ok),
    comInconsistencias: resultados.filter(r => !r.ok),
    totalErros,
    totalAlertas,
  };
}

export function formatarRelatorioAuditoria(res, { verbose = false } = {}) {
  const { perfil, repoRoot, raiz, dataFormatada, resultados, ignoradas, semInconsistencias, comInconsistencias, totalErros, totalAlertas } = res;
  const linhas = [];
  linhas.push('### 🔍 Relatório de Auditoria da Documentação\n');
  linhas.push(`**Data da auditoria:** ${dataFormatada}`);
  linhas.push(`**Perfil ativo:** \`${perfil.nome}\``);
  if (perfil.auditoriaDocs.exigeDiretorioDocs || fs.existsSync(raiz)) {
    linhas.push(`**Raiz dos documentos:** \`${path.relative(repoRoot, raiz) || 'project_docs'}\`\n`);
  } else {
    linhas.push(`**Raiz dos documentos:** \`— (dispensado no perfil ${perfil.nome})\`\n`);
  }
  linhas.push('---\n');

  if (semInconsistencias.length > 0) {
    linhas.push('#### ✅ Verificações sem inconsistências:');
    for (const r of semInconsistencias) {
      linhas.push(`- ${r.id}: ${r.nome}`);
    }
    linhas.push('');
  }

  if (comInconsistencias.length > 0) {
    linhas.push('#### ⚠️ Inconsistências encontradas:\n');
    for (const r of comInconsistencias) {
      linhas.push(`##### ${r.id}: ${r.nome}`);
      linhas.push('| Nível | Arquivo | Detalhe |');
      linhas.push('|---|---|---|');
      const limite = verbose ? Infinity : 10;
      r.itens.slice(0, limite).forEach(item => {
        linhas.push(`| ${item.nivel === 'erro' ? '❌ Erro' : '⚠️ Alerta'} | \`${item.arquivo}\` | ${item.detalhe} |`);
      });
      if (r.itens.length > limite) {
        linhas.push(`| … | … | (+${r.itens.length - limite} ocorrências adicionais — use --verbose para listar todas) |`);
      }
      linhas.push('');
    }
  }

  if (ignoradas.length > 0) {
    linhas.push(`#### ⏭️ Verificações não aplicáveis ao perfil \`${perfil.nome}\` (${ignoradas.length}):`);
    linhas.push(`- ${ignoradas.map(i => i.id).join(', ')}\n`);
  }

  linhas.push('---');
  linhas.push('#### 📊 Resumo:');
  linhas.push(`- **Total de verificações executadas:** ${resultados.length}`);
  if (ignoradas.length > 0) {
    linhas.push(`- **Ignoradas pelo perfil \`${perfil.nome}\`:** ${ignoradas.length}`);
  }
  linhas.push(`- **Sem inconsistências:** ${semInconsistencias.length}`);
  linhas.push(`- **Com inconsistências:** ${comInconsistencias.length}`);
  linhas.push(`- **Total de erros:** ${totalErros}`);
  linhas.push(`- **Total de alertas:** ${totalAlertas}`);
  return linhas.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { flags, opcoes } = parseCliArgs(process.argv.slice(2), {
    flagsValidas: ['--verbose', '--check'],
    opcoesComValor: ['--root', '--repo', '--profile'],
    aceitaPosicional: false,
    uso: 'node scripts/audit_docs.mjs [--root <project_docs>] [--repo <raiz_repo>] [--profile <lite|enterprise>] [--verbose]'
  });

  const verbose = flags.has('--verbose');
  const profileOverride = opcoes.get('--profile') || null;
  let repoRoot = RAIZ_REPO;
  let docsRoot = opcoes.has('--root') ? path.resolve(opcoes.get('--root')) : null;

  if (opcoes.has('--repo')) {
    repoRoot = path.resolve(opcoes.get('--repo'));
  } else if (docsRoot) {
    if (fs.existsSync(path.join(docsRoot, '.agents', 'nexus.config.json'))) {
      repoRoot = docsRoot;
      docsRoot = null;
    } else if (fs.existsSync(path.join(path.dirname(docsRoot), '.agents', 'nexus.config.json'))) {
      repoRoot = path.dirname(docsRoot);
    }
  } else {
    docsRoot = resolverRaiz(process.argv);
  }

  const res = executarAuditoriaDocs({ repoRoot, docsRoot, profileOverride, verbose });
  console.log(formatarRelatorioAuditoria(res, { verbose }));
  process.exit(res.totalErros > 0 ? 1 : 0);
}
