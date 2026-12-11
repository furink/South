// Definição e resolução centralizada dos perfis modulares do GruppeNexus ('lite' vs. 'enterprise').
// Zero dependências externas para manter execução Nível 0 e portabilidade multi-repositório.

export const PERFIS_SUPORTADOS = ['lite', 'enterprise'];

export const SKILLS_ENTERPRISE_EXCLUSIVAS = [
  'auditoria-docs',
  'documentacao-projeto',
  'gerar-changelog',
  'planejar-pacote',
  'reverter-recurso',
  'sincronizar-alerta-ideias',
  'sincronizar-novidades-versao',
  'sincronizar-trello',
  'sugerir-versao',
];

export const ETAPAS_ENTERPRISE_HARNESS = {
  heal: ['sync:status', 'sync:links-recursos', 'sync:links-releases', 'sync:ideias', 'sync:correcoes', 'sync:whats-new'],
  verify: ['audit:docs', 'audit:frontmatter', 'audit:links', 'audit:whats-new'],
};

export const COMANDOS_NPM_ENTERPRISE_EXCLUSIVOS = [
  'audit:docs', 'audit:frontmatter', 'audit:links', 'audit:whats-new',
  'sync:status', 'sync:ideias', 'sync:correcoes', 'sync:links-recursos',
  'sync:links-releases', 'sync:whats-new', 'test:frontmatter',
  'proximo-id', 'rec:promover', 'rec:esforco', 'rec:testar', 'rec:testes', 'rec:concluir',
  'release:check', 'pre:release', 'migrar:titulo',
];

export const SCRIPTS_ENTERPRISE_EXCLUSIVOS = [
  'audit_docs.mjs', 'audit_frontmatter.mjs', 'audit_links.mjs',
  'sync_status.mjs', 'sync_ideias.mjs', 'sync_correcoes.mjs', 'sync_trello.mjs', 'sync_whats_new.mjs',
  'conectar_recursos_links.mjs', 'conectar_releases_links.mjs',
  'proximo_id.mjs', 'rec_promover.mjs', 'rec_esforco.mjs', 'rec_testar.mjs', 'rec_concluir.mjs',
  'release_check.mjs', 'migrar_titulo_frontmatter.mjs', 'frontmatter_recursos.mjs',
];

export const PERFIS_DEFINICAO = {
  lite: {
    nome: 'lite',
    exigeProjectDocs: false,
    exigeAlertaYaml: false,
    exigeTrello: false,
    exigeWhatsNew: false,
    exigeUiSourceDir: false,
    auditoriaDocs: {
      verificacoesAtivas: ['V9'],
      exigeDiretorioDocs: false,
    },
    evals: {
      tokenBudget: true,
      skillCrachaIntegrity: true,
      uiShield: 'se_configurado',
      goldenScenarios: ['G4'],
      blastRadius: true,
      ralphLoop: true,
      stackAdapters: true,
    },
    skillsEnterpriseExclusivas: [...SKILLS_ENTERPRISE_EXCLUSIVAS],
    etapasEnterpriseHarness: {
      heal: [...ETAPAS_ENTERPRISE_HARNESS.heal],
      verify: [...ETAPAS_ENTERPRISE_HARNESS.verify],
    },
    comandosNpmEnterpriseExclusivos: [...COMANDOS_NPM_ENTERPRISE_EXCLUSIVOS],
    scriptsEnterpriseExclusivos: [...SCRIPTS_ENTERPRISE_EXCLUSIVOS],
  },
  enterprise: {
    nome: 'enterprise',
    exigeProjectDocs: true,
    exigeAlertaYaml: true,
    exigeTrello: true,
    exigeWhatsNew: true,
    exigeUiSourceDir: true,
    auditoriaDocs: {
      verificacoesAtivas: ['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8', 'V9', 'V10', 'V11', 'V12', 'V13', 'V14'],
      exigeDiretorioDocs: true,
    },
    evals: {
      tokenBudget: true,
      skillCrachaIntegrity: true,
      uiShield: 'obrigatorio',
      goldenScenarios: ['G1', 'G2', 'G3', 'G4'],
      blastRadius: true,
      ralphLoop: true,
      stackAdapters: true,
    },
    skillsEnterpriseExclusivas: [],
    etapasEnterpriseHarness: {
      heal: [],
      verify: [],
    },
    comandosNpmEnterpriseExclusivos: [],
    scriptsEnterpriseExclusivos: [],
  },
};

function clonarPerfil(def) {
  return {
    ...def,
    auditoriaDocs: {
      ...def.auditoriaDocs,
      verificacoesAtivas: [...def.auditoriaDocs.verificacoesAtivas],
    },
    evals: {
      ...def.evals,
      goldenScenarios: [...def.evals.goldenScenarios],
    },
    skillsEnterpriseExclusivas: [...def.skillsEnterpriseExclusivas],
    etapasEnterpriseHarness: {
      heal: [...def.etapasEnterpriseHarness.heal],
      verify: [...def.etapasEnterpriseHarness.verify],
    },
    comandosNpmEnterpriseExclusivos: [...def.comandosNpmEnterpriseExclusivos],
    scriptsEnterpriseExclusivos: [...def.scriptsEnterpriseExclusivos],
  };
}

/**
 * Resolve o perfil ativo do projeto a partir do nexus.config.json (padrão: 'enterprise').
 */
export function resolverPerfil(config = {}, profileOverride = null) {
  const bruto = profileOverride ?? config?.profile ?? 'enterprise';
  const nome = typeof bruto === 'string' ? bruto.trim().toLowerCase() : '';
  if (!PERFIS_SUPORTADOS.includes(nome)) {
    throw new Error(`Perfil "${bruto}" não suportado. Disponíveis: ${PERFIS_SUPORTADOS.join(', ')}`);
  }
  return clonarPerfil(PERFIS_DEFINICAO[nome]);
}

export function isPerfilLite(config = {}, profileOverride = null) {
  return resolverPerfil(config, profileOverride).nome === 'lite';
}

export function isPerfilEnterprise(config = {}, profileOverride = null) {
  return resolverPerfil(config, profileOverride).nome === 'enterprise';
}

export function skillAtivaNoPerfil(skillName, perfil) {
  const p = typeof perfil === 'string' ? resolverPerfil({ profile: perfil }) : (perfil || resolverPerfil({}));
  return !(p.skillsEnterpriseExclusivas || []).includes(skillName);
}

export function etapaHarnessAtivaNoPerfil(etapa, tipo, perfil) {
  const p = typeof perfil === 'string' ? resolverPerfil({ profile: perfil }) : (perfil || resolverPerfil({}));
  if (Array.isArray(etapa?.profiles)) {
    return etapa.profiles.includes(p.nome);
  }
  if (typeof etapa?.profile === 'string') {
    return etapa.profile === p.nome;
  }
  return !(p.etapasEnterpriseHarness?.[tipo] || []).includes(etapa?.name);
}
