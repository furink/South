import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { carregarNexusConfig } from './lib/stack_adapters.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');

const PATHS = {
  packageJson: path.join(ROOT_DIR, 'package.json'),
  releasesDataTs: path.join(ROOT_DIR, 'src', 'renderer', 'components', 'WhatsNewModal', 'releasesData.ts'),
  changelogMd: path.join(ROOT_DIR, 'CHANGELOG.md'),
  releasesDir: path.join(ROOT_DIR, 'project_docs', 'releases'),
};

/**
 * Lê o package.json e retorna a versão atual do sistema.
 */
function getPackageVersion() {
  if (!fs.existsSync(PATHS.packageJson)) {
    throw new Error(`package.json não encontrado em: ${PATHS.packageJson}`);
  }
  const content = JSON.parse(fs.readFileSync(PATHS.packageJson, 'utf-8'));
  return content.version;
}

/**
 * Lê e avalia o arquivo releasesData.ts de forma segura.
 */
function loadReleasesDataTs() {
  if (!fs.existsSync(PATHS.releasesDataTs)) {
    throw new Error(`releasesData.ts não encontrado em: ${PATHS.releasesDataTs}`);
  }

  const raw = fs.readFileSync(PATHS.releasesDataTs, 'utf-8');

  // Extrair VERSAO_ATUAL declarada
  const matchVersaoAtual = raw.match(/export\s+const\s+VERSAO_ATUAL\s*=\s*['"]([^'"]+)['"]/);
  const versaoAtualDeclarada = matchVersaoAtual ? matchVersaoAtual[1] : null;

  // Avaliar RELEASES_DATA via vm
  let code = raw.replace(/import type.*?;/g, '');
  code = code.replace(/:\s*VersaoRelease\[\]/g, '');
  code = code.replace(/export\s+const\s+/g, 'const ');
  code += '\nmodule.exports = { VERSAO_ATUAL, RELEASES_DATA };';

  const sandbox = { module: { exports: {} } };
  try {
    vm.runInNewContext(code, sandbox);
  } catch (err) {
    throw new Error(`Erro ao avaliar releasesData.ts: ${err.message}`);
  }

  const { VERSAO_ATUAL, RELEASES_DATA } = sandbox.module.exports;

  return {
    raw,
    versaoAtualDeclarada,
    versaoAtual: VERSAO_ATUAL,
    releasesData: RELEASES_DATA || [],
  };
}

/**
 * Versão de corte a partir da qual a blindagem de escopo do usuário final
 * (exclusão de itens de Harness / Escritório Virtual GruppeNexus) é auditada.
 * Definida por projeto em `whatsNewScopeCutoff` (.agents/nexus.config.json): releases até essa
 * versão são preservadas como histórico publicado. Sem a chave, todas são auditadas.
 */
const USER_SCOPE_CUTOFF_VERSION = carregarNexusConfig(ROOT_DIR)?.whatsNewScopeCutoff || '0.0.0';

/**
 * Padrões de termos internos (Harness, Escritório Virtual GruppeNexus e governança)
 * que não devem vazar para o Modal de Novidades do usuário final.
 */
const INTERNAL_SCOPE_PATTERNS = [
  { label: 'GruppeNexus', regex: /\bGruppeNexus\b/i },
  { label: 'Escritório Virtual', regex: /\bEscrit[óo]rio Virtual\b/i },
  { label: 'Harness', regex: /\bHarness\b/i },
  { label: 'Crachá de Agente (AGT-00x)', regex: /\bAGT-0\d{2}\b/i },
  { label: 'Ralph Loop', regex: /\bRalph Loop\b/i },
  { label: 'Gruppe Arcade', regex: /\bGruppe Arcade\b/i },
  { label: 'Artefato interno (.agents/ / SKILL.md / inbox.json)', regex: /(\.agents\/|SKILL\.md|\binbox\.json\b)/i },
];

function findInternalScopeMatches(text) {
  if (!text || typeof text !== 'string') return [];
  return INTERNAL_SCOPE_PATTERNS.filter(({ regex }) => regex.test(text)).map(({ label }) => label);
}

/**
 * Compara duas versões SemVer para ordenação (maior primeiro).
 */
function compareSemVer(v1, v2) {
  const parse = (v) => v.split('.').map((n) => parseInt(n, 10) || 0);
  const [maj1, min1, pat1] = parse(v1);
  const [maj2, min2, pat2] = parse(v2);

  if (maj1 !== maj2) return maj2 - maj1;
  if (min1 !== min2) return min2 - min1;
  return pat2 - pat1;
}

/**
 * Realiza a auditoria completa de consistência e alinhamento do Modal de Novidades.
 */
export function auditReleases(options = {}) {
  const { quiet = false } = options;
  const pkgVersion = getPackageVersion();
  const { versaoAtualDeclarada, versaoAtual, releasesData } = loadReleasesDataTs();

  const errors = [];
  const warnings = [];
  const infos = [];

  // 1. Validar VERSAO_ATUAL vs package.json
  if (!versaoAtualDeclarada) {
    errors.push('Constante `VERSAO_ATUAL` não foi encontrada em `releasesData.ts`.');
  } else if (versaoAtualDeclarada !== pkgVersion) {
    errors.push(
      `Descompasso de VERSAO_ATUAL: releasesData.ts declara 'v${versaoAtualDeclarada}', mas package.json define 'v${pkgVersion}'.`
    );
  }

  // 2. Validar RELEASES_DATA não vazio
  if (!Array.isArray(releasesData) || releasesData.length === 0) {
    errors.push('Array `RELEASES_DATA` está vazio ou corrompido em `releasesData.ts`.');
  } else {
    // 3. Validar se o primeiro item é a versão atual
    const firstRelease = releasesData[0];
    if (firstRelease.versao !== pkgVersion) {
      errors.push(
        `Descompasso no topo do histórico: O primeiro item de RELEASES_DATA é 'v${firstRelease.versao}', mas a versão instalada é 'v${pkgVersion}'.`
      );
    }

    // 4. Verificar se a versão do package.json existe no histórico
    const hasCurrentInHistory = releasesData.some((r) => r.versao === pkgVersion);
    if (!hasCurrentInHistory) {
      errors.push(
        `Versão atual ausente: A versão 'v${pkgVersion}' não possui entrada no array RELEASES_DATA.`
      );
    }

    // 5. Validar ordenação decrescente do histórico (SemVer)
    for (let i = 0; i < releasesData.length - 1; i++) {
      const vCurr = releasesData[i].versao;
      const vNext = releasesData[i + 1].versao;
      if (compareSemVer(vCurr, vNext) > 0) {
        warnings.push(
          `Histórico desordenado: Versão 'v${vCurr}' aparece antes de 'v${vNext}', violando a ordem decrescente.`
        );
      }
    }

    // 6. Validar conformidade de cada release
    releasesData.forEach((rel, idx) => {
      const prefix = `[Release v${rel.versao || `index_${idx}`}]`;

      if (!rel.versao) errors.push(`${prefix} Propriedade 'versao' obrigatória ausente.`);
      if (!rel.data || !/^\d{2}-\d{2}-\d{4}$/.test(rel.data)) {
        errors.push(`${prefix} Data inválida '${rel.data}'. Formato esperado: DD-MM-YYYY.`);
      }
      if (!rel.titulo || typeof rel.titulo !== 'string' || !rel.titulo.trim()) {
        errors.push(`${prefix} Propriedade 'titulo' ausente ou vazia.`);
      }
      if (!rel.destaque || typeof rel.destaque !== 'string' || !rel.destaque.trim()) {
        errors.push(`${prefix} Propriedade 'destaque' ausente ou vazia.`);
      }

      if (!Array.isArray(rel.itens) || rel.itens.length === 0) {
        errors.push(`${prefix} Array 'itens' vazio ou ausente.`);
      } else {
        rel.itens.forEach((item, itemIdx) => {
          const itemPrefix = `${prefix} [item ${itemIdx + 1}]`;
          if (!['recurso', 'melhoria', 'correcao'].includes(item.tipo)) {
            errors.push(`${itemPrefix} Tipo inválido '${item.tipo}'. Esperado: recurso, melhoria ou correcao.`);
          }
          if (!item.titulo || typeof item.titulo !== 'string' || !item.titulo.trim()) {
            errors.push(`${itemPrefix} Título ausente ou vazio.`);
          }
          if (!item.descricao || typeof item.descricao !== 'string' || !item.descricao.trim()) {
            errors.push(`${itemPrefix} Descrição ausente ou vazia.`);
          }
        });
      }

      // 6.1. Blindagem de escopo do usuário final (vigente para releases posteriores à versão de corte)
      if (rel.versao && compareSemVer(rel.versao, USER_SCOPE_CUTOFF_VERSION) < 0) {
        const headerLeaks = [
          ...findInternalScopeMatches(rel.titulo),
          ...findInternalScopeMatches(rel.destaque),
        ];
        if (headerLeaks.length > 0) {
          errors.push(
            `${prefix} Vazamento de escopo interno (Harness/GruppeNexus) no título ou destaque: ${[...new Set(headerLeaks)].join(', ')}. O Modal de Novidades aceita apenas entregas voltadas ao usuário final do sistema.`
          );
        }

        if (Array.isArray(rel.itens)) {
          rel.itens.forEach((item, itemIdx) => {
            const itemLeaks = [
              ...findInternalScopeMatches(item.titulo),
              ...findInternalScopeMatches(item.descricao),
            ];
            if (itemLeaks.length > 0) {
              errors.push(
                `${prefix} [item ${itemIdx + 1}] Vazamento de escopo interno (Harness/GruppeNexus): ${[...new Set(itemLeaks)].join(', ')}. Mover item para '### 🛠️ Harness, Escritório Virtual e Estrutura Interna' no release notes.`
              );
            }
          });
        }
      }
    });
  }

  // 7. Validar existência do arquivo de release em project_docs/releases/
  const releaseDocPath = path.join(PATHS.releasesDir, `v${pkgVersion}.md`);
  if (!fs.existsSync(releaseDocPath)) {
    warnings.push(
      `Arquivo individual de release não encontrado: project_docs/releases/v${pkgVersion}.md`
    );
  } else {
    infos.push(`Arquivo de release individual presente: project_docs/releases/v${pkgVersion}.md`);
  }

  // 8. Validar presença no CHANGELOG.md
  if (fs.existsSync(PATHS.changelogMd)) {
    const changelogContent = fs.readFileSync(PATHS.changelogMd, 'utf-8');
    const changelogRegex = new RegExp(`##\\s+\\[${pkgVersion.replace(/\./g, '\\.')}\\]`, 'm');
    if (!changelogRegex.test(changelogContent)) {
      warnings.push(`Versão 'v${pkgVersion}' não encontrada no topo do CHANGELOG.md.`);
    } else {
      infos.push(`Versão 'v${pkgVersion}' documentada no CHANGELOG.md.`);
    }
  }

  const ok = errors.length === 0;

  if (!quiet) {
    console.log('\n======================================================');
    console.log('🔍 AUDITORIA DO MODAL DE NOVIDADES (WhatsNewModal)');
    console.log('======================================================');
    console.log(`• Versão Real do Sistema (package.json): v${pkgVersion}`);
    console.log(`• VERSAO_ATUAL em releasesData.ts:       v${versaoAtual || 'N/A'}`);
    console.log(
      `• Primeira Release no Histórico:         v${
        releasesData && releasesData[0] ? releasesData[0].versao : 'N/A'
      }`
    );
    console.log(`• Total de Releases Registradas:         ${releasesData ? releasesData.length : 0}`);
    console.log('------------------------------------------------------');

    if (ok && warnings.length === 0) {
      console.log('✅ AUDITORIA APROVADA: Modal de Novidades perfeitamente alinhado com o sistema!');
    } else {
      if (errors.length > 0) {
        console.log(`❌ INCONSISTÊNCIAS CRÍTICAS DETECTADAS (${errors.length}):`);
        errors.forEach((err, idx) => console.log(`   ${idx + 1}. ${err}`));
      }
      if (warnings.length > 0) {
        console.log(`⚠️ AVISOS DE ATENÇÃO (${warnings.length}):`);
        warnings.forEach((warn, idx) => console.log(`   ${idx + 1}. ${warn}`));
      }

      if (!ok) {
        console.log('\n💡 AÇÃO RECOMENDADA:');
        console.log('   Execute a sincronização automática para corrigir o histórico:');
        console.log('   node scripts/sync_whats_new.mjs --sync');
      }
    }
    console.log('======================================================\n');
  }

  return {
    ok,
    pkgVersion,
    versaoAtual,
    firstReleaseVersao: releasesData && releasesData[0] ? releasesData[0].versao : null,
    totalReleases: releasesData ? releasesData.length : 0,
    errors,
    warnings,
    infos,
  };
}

/**
 * Remove formatações Markdown simples para textos limpos.
 */
function cleanMarkdown(text) {
  if (!text) return '';
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extrai dados da release a partir do arquivo project_docs/releases/v<versao>.md ou CHANGELOG.md.
 */
export function extractReleaseDataFromMarkdown(version) {
  const releaseDocPath = path.join(PATHS.releasesDir, `v${version}.md`);
  let content = '';

  if (fs.existsSync(releaseDocPath)) {
    content = fs.readFileSync(releaseDocPath, 'utf-8');
  } else if (fs.existsSync(PATHS.changelogMd)) {
    const changelog = fs.readFileSync(PATHS.changelogMd, 'utf-8');
    const startIdx = changelog.indexOf(`## [${version}]`);
    if (startIdx !== -1) {
      const nextIdx = changelog.indexOf('\n## [', startIdx + 5);
      content = nextIdx !== -1 ? changelog.slice(startIdx, nextIdx) : changelog.slice(startIdx);
    }
  }

  if (!content) {
    throw new Error(
      `Não foi possível localizar notas da versão 'v${version}' nem em project_docs/releases/v${version}.md nem no CHANGELOG.md.`
    );
  }

  // 1. Título
  let titulo = '';
  const titleMatch = content.match(/^#\s+Release\s+v[0-9.]+\s+[—–-]\s+(.+)$/m);
  if (titleMatch) {
    titulo = cleanMarkdown(titleMatch[1]);
  } else {
    const fallbackTitle = content.match(/##\s+\[[0-9.]+\]\s+[—–-]\s+(.+)$/m);
    titulo = fallbackTitle ? cleanMarkdown(fallbackTitle[1]) : `Atualização do GruppeDesktop v${version}`;
  }

  // 2. Data
  let data = '';
  const dateMatch = content.match(/>\s*\*\*Data de Lançamento:\*\*\s*([0-9]{2}-[0-9]{2}-[0-9]{4})/i);
  if (dateMatch) {
    data = dateMatch[1];
  } else {
    const changelogDate = content.match(/##\s+\[[0-9.]+\]\s*-\s*([0-9]{2}-[0-9]{2}-[0-9]{4})/);
    if (changelogDate) {
      data = changelogDate[1];
    } else {
      const today = new Date();
      const dd = String(today.getDate()).padStart(2, '0');
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      const yyyy = today.getFullYear();
      data = `${dd}-${mm}-${yyyy}`;
    }
  }

  // 3. Destaque
  let destaque = '';
  const destaqueMatch = content.match(/##\s+🌟\s+Destaques desta Versão\s*\n([\s\S]*?)(?=\n---|\n##|$)/);
  if (destaqueMatch) {
    destaque = cleanMarkdown(destaqueMatch[1]);
  } else {
    destaque = `Esta versão v${version} traz novos recursos e aprimoramentos para maior produtividade e estabilidade do GruppeDesktop.`;
  }

  // 4. Itens (recurso, melhoria, correcao)
  const itens = [];

  // Mapear seções
  const sections = [
    { regex: /###\s+🚀\s+Novos Recursos([\s\S]*?)(?=\n###|\n---|\n##|$)/i, tipo: 'recurso' },
    { regex: /###\s+🔄\s+Modificações e Melhorias([\s\S]*?)(?=\n###|\n---|\n##|$)/i, tipo: 'melhoria' },
    { regex: /###\s+🐛\s+Correções de Falhas([\s\S]*?)(?=\n###|\n---|\n##|$)/i, tipo: 'correcao' },
  ];

  sections.forEach(({ regex, tipo }) => {
    const match = content.match(regex);
    if (!match) return;
    const block = match[1];

    // Dividir em tópicos principais iniciados por "- **"
    const topicMatches = block.split(/\n-\s+\*\*/);
    topicMatches.forEach((chunk, idx) => {
      if (idx === 0 && !chunk.trim().startsWith('- **') && !chunk.trim().startsWith('**')) return;
      const cleanChunk = chunk.startsWith('- **') ? chunk.slice(4) : chunk.startsWith('**') ? chunk.slice(2) : chunk;

      const colonIdx = cleanChunk.indexOf(':**');
      const starIdx = cleanChunk.indexOf('**');
      const splitPoint = colonIdx !== -1 ? colonIdx : starIdx;

      if (splitPoint === -1) return;

      const rawTitulo = cleanChunk.slice(0, splitPoint);
      const rawDescricao = cleanChunk.slice(splitPoint + (colonIdx !== -1 ? 3 : 2));

      let itemTitulo = cleanMarkdown(rawTitulo);
      // Remover referências a RF ou nomes técnicos extras caso necessário, mantendo REC e BUG
      itemTitulo = itemTitulo.replace(/\s*\/\s*RF-\d+/g, '');

      // Extrair descrição
      const descLines = rawDescricao
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.length > 0)
        .map((l) => l.replace(/^[-*]\s+/, ''));

      let itemDescricao = cleanMarkdown(descLines.slice(0, 3).join(' '));
      if (!itemDescricao) {
        itemDescricao = `Implementação e aprimoramentos relacionados a ${itemTitulo}.`;
      }

      itens.push({
        tipo,
        titulo: itemTitulo,
        descricao: itemDescricao,
      });
    });
  });

  // Se nenhum item voltado ao usuário final foi extraído (release puramente interna),
  // registrar 1 item neutro de manutenção para manter o alinhamento com package.json
  // sem expor detalhes internos de Harness ou Escritório Virtual.
  if (itens.length === 0) {
    itens.push({
      tipo: 'melhoria',
      titulo: 'Manutenção e Estabilidade da Plataforma',
      descricao:
        'Aprimoramentos internos de infraestrutura, estabilidade e manutenção contínua do GruppeDesktop.',
    });
    if (findInternalScopeMatches(destaque).length > 0) {
      destaque = `Esta versão v${version} traz aprimoramentos internos de estabilidade e manutenção contínua do GruppeDesktop.`;
    }
  }

  return {
    versao: version,
    data,
    titulo,
    destaque,
    itens,
  };
}

/**
 * Formata um objeto de release em TypeScript compatível com releasesData.ts.
 */
function formatReleaseTsObject(release) {
  const escapeStr = (str) => str.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  const itemsTs = release.itens
    .map(
      (item) => `      {
        tipo: '${item.tipo}',
        titulo: '${escapeStr(item.titulo)}',
        descricao:
          '${escapeStr(item.descricao)}',
      },`
    )
    .join('\n');

  return `  {
    versao: '${release.versao}',
    data: '${release.data}',
    titulo: '${escapeStr(release.titulo)}',
    destaque:
      '${escapeStr(release.destaque)}',
    itens: [
${itemsTs}
    ],
  },`;
}

/**
 * Sincroniza e atualiza releasesData.ts com a versão atual do sistema.
 */
export function syncReleases(options = {}) {
  const { version: targetVersionOpt, dryRun = false } = options;
  const targetVersion = targetVersionOpt || getPackageVersion();

  console.log(`\nIniciando sincronização do Modal de Novidades para a versão v${targetVersion}...`);

  const { raw, versaoAtual, releasesData } = loadReleasesDataTs();
  const releaseData = extractReleaseDataFromMarkdown(targetVersion);

  const formattedBlock = formatReleaseTsObject(releaseData);

  // 1. Atualizar VERSAO_ATUAL
  let newContent = raw.replace(
    /export\s+const\s+VERSAO_ATUAL\s*=\s*['"][^'"]+['"];/,
    `export const VERSAO_ATUAL = '${targetVersion}';`
  );

  // 2. Verificar se a versão já existe em RELEASES_DATA
  const existingIdx = releasesData.findIndex((r) => r.versao === targetVersion);

  if (existingIdx === -1) {
    // Inserir no início do array RELEASES_DATA
    const arrayStartMatch = newContent.match(/(export\s+const\s+RELEASES_DATA:\s*VersaoRelease\[\]\s*=\s*\[\r?\n)/);
    if (!arrayStartMatch) {
      throw new Error("Não foi possível localizar o início de 'export const RELEASES_DATA' em releasesData.ts");
    }

    const insertPos = arrayStartMatch.index + arrayStartMatch[0].length;
    newContent = newContent.slice(0, insertPos) + formattedBlock + '\n' + newContent.slice(insertPos);
    console.log(`➕ Release v${targetVersion} inserida no topo de RELEASES_DATA.`);
  } else {
    console.log(`ℹ️ Release v${targetVersion} já consta em RELEASES_DATA. Atualizando bloco existente...`);
    // Localizar e substituir o bloco específico da versão (exatamente 2 espaços no fechamento do objeto release)
    const regexVersao = new RegExp(
      `(\\n?  \\{\\s*\\r?\\n    versao:\\s*['"]${targetVersion.replace(
        /\./g,
        '\\.'
      )}['"][\\s\\S]*?\\r?\\n  \\},)`,
      'g'
    );
    if (regexVersao.test(newContent)) {
      newContent = newContent.replace(regexVersao, '\n' + formattedBlock);
      console.log(`🔄 Release v${targetVersion} atualizada em RELEASES_DATA.`);
    } else {
      console.log(`⚠️ Não foi possível isolar o bloco da v${targetVersion} via regex. Mantendo estrutura atual.`);
    }
  }

  if (dryRun) {
    console.log('\n[DRY RUN] Alterações NÃO foram gravadas no disco.');
    return { ok: true, dryRun: true };
  }

  fs.writeFileSync(PATHS.releasesDataTs, newContent, 'utf-8');
  console.log(`💾 Arquivo '${path.relative(ROOT_DIR, PATHS.releasesDataTs)}' salvo com sucesso!`);

  // Executar auditoria para validação pós-escrita
  const auditResult = auditReleases({ quiet: false });
  return auditResult;
}

// Execução CLI
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const args = process.argv.slice(2);
  const isAudit = args.includes('--check') || args.includes('--audit') || args.includes('-c');
  const isSync = args.includes('--sync') || args.includes('--fix') || args.includes('-s');
  const isDryRun = args.includes('--dry-run');

  const versionArg = args.find((a) => a.startsWith('--version='));
  const targetVersion = versionArg ? versionArg.split('=')[1] : undefined;

  if (isAudit) {
    const res = auditReleases();
    process.exit(res.ok ? 0 : 1);
  } else if (isSync) {
    try {
      const res = syncReleases({ version: targetVersion, dryRun: isDryRun });
      process.exit(res.ok ? 0 : 1);
    } catch (err) {
      console.error(`\n❌ ERRO NA SINCRONIZAÇÃO: ${err.message}\n`);
      process.exit(1);
    }
  } else {
    console.log(`
Uso: node scripts/sync_whats_new.mjs [opções]

Opções:
  --check, --audit, -c       Executa auditoria de integridade e consistência (sem alterar arquivos)
  --sync, --fix, -s          Sincroniza e alinha releasesData.ts com package.json e project_docs/releases
  --version=X.Y.Z            Define explicitamente a versão alvo (padrão: version de package.json)
  --dry-run                  Simula as alterações sem gravar no disco

Exemplos:
  node scripts/sync_whats_new.mjs --check
  node scripts/sync_whats_new.mjs --sync
    `);
    process.exit(0);
  }
}

