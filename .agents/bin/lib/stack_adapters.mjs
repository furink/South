// Resolução centralizada do manifesto .agents/nexus.config.json e Stack Adapters multi-linguagem.
// Zero dependências externas (apenas fs e path) para manter execução Nível 0 e portabilidade.
import fs from 'fs';
import path from 'path';
import { resolverPerfil, PERFIS_SUPORTADOS } from './nexus_profiles.mjs';

export { resolverPerfil, PERFIS_SUPORTADOS };

export const STACKS_SUPORTADAS = [
  'node-typescript',
  'python',
  'go',
  'rust',
  'csharp',
  'php-laravel',
  'php',
  'generic',
];
export const HARNESS_WRITE_SCOPE_PADRAO = ['.agents/', '.claude/', '.cursor/', 'CLAUDE.md', 'AGENTS.md'];
export const WRITE_SCOPE_FALLBACK_GENERICO = ['src/', 'tests/', 'docs/', 'project_docs/', ...HARNESS_WRITE_SCOPE_PADRAO];
export const WRITE_SCOPE_FALLBACK_LITE = ['src/', 'tests/', 'docs/', ...HARNESS_WRITE_SCOPE_PADRAO];

export const OFFICE_PORT_PADRAO = 3333;
export const OFFICE_PORT_RANGE_MIN = 3334;
export const OFFICE_PORT_RANGE_MAX = 3399;

export const LIFECYCLE_DOCS_DIR_PADRAO = 'docs/features';
export const LIFECYCLE_IDENTIFICACAO_VALIDAS = ['rec', 'slug'];
export const LIFECYCLE_IDENTIFICACAO_PADRAO = 'rec';

const EXT_FALLBACK_ERRO = ['mjs', 'cjs', 'js', 'ts', 'tsx', 'php', 'py', 'go', 'rs', 'cs', 'md', 'json', 'yaml', 'yml', 'toml'];

export const STACK_ADAPTERS_PADRAO = {
  'node-typescript': {
    lint: 'npm run lint',
    test: 'npm test',
    build: 'npm run build',
    sourceExtensions: ['.ts', '.tsx', '.mjs', '.cjs', '.js', '.jsx'],
    defaultCodeDirs: ['src', 'app', 'lib', 'tests', 'scripts', 'extensions'],
    defaultUiSourceDir: 'src/renderer',
    testFilePattern: '^tests/.*\\.test\\.(?:mjs|cjs|js|ts)$',
    testExcludePrefixes: ['tests/evals/', 'tests/e2e/'],
    testFileCmd: 'node --test {files}',
    guardrails: {
      yellow: [
        'npm\\s+(i|install|uninstall|remove|rm|update|ci)\\b',
        'yarn\\s+(add|remove)',
        'pnpm\\s+(add|remove|install)',
        'electron-builder',
        'vite\\.config|tsconfig|webpack',
      ],
      red: ['npm\\s+publish', 'yarn\\s+publish', 'pnpm\\s+publish'],
    },
  },
  python: {
    lint: 'ruff check .',
    test: 'pytest',
    build: 'uv build',
    sourceExtensions: ['.py'],
    defaultCodeDirs: ['app', 'src', 'tests'],
    defaultUiSourceDir: null,
    testFilePattern: '(^|/)test_.*\\.py$|_test\\.py$',
    testExcludePrefixes: [],
    testFileCmd: 'pytest {files}',
    guardrails: {
      yellow: [
        'pip\\s+(install|uninstall)\\b',
        'uv\\s+(add|remove|pip\\s+install)\\b',
        'poetry\\s+(add|remove|install)\\b',
      ],
      red: ['twine\\s+upload', 'uv\\s+publish', 'poetry\\s+publish'],
    },
  },
  go: {
    lint: 'go vet ./...',
    test: 'go test ./...',
    build: 'go build ./...',
    sourceExtensions: ['.go'],
    defaultCodeDirs: ['cmd', 'pkg', 'internal', 'src', 'tests'],
    defaultUiSourceDir: null,
    testFilePattern: '_test\\.go$',
    testExcludePrefixes: [],
    testFileCmd: 'go test {packages}',
    guardrails: {
      yellow: [
        'go\\s+(get|install)\\b',
        'go\\s+mod\\s+(tidy|edit|download)\\b',
      ],
      red: ['goreleaser\\s+release'],
    },
  },
  rust: {
    lint: 'cargo clippy',
    test: 'cargo test',
    build: 'cargo build',
    sourceExtensions: ['.rs'],
    defaultCodeDirs: ['src', 'tests', 'crates'],
    defaultUiSourceDir: null,
    testFilePattern: '^tests/.*\\.rs$',
    testExcludePrefixes: [],
    testFileCmd: 'cargo test',
    guardrails: {
      yellow: ['cargo\\s+(add|remove|install|update)\\b', 'rustup\\b'],
      red: ['cargo\\s+(publish|yank)\\b'],
    },
  },
  csharp: {
    lint: 'dotnet format --verify-no-changes',
    test: 'dotnet test',
    build: 'dotnet build',
    sourceExtensions: ['.cs', '.csproj', '.sln'],
    defaultCodeDirs: ['src', 'tests'],
    defaultUiSourceDir: null,
    testFilePattern: 'Tests?\\.cs$',
    testExcludePrefixes: [],
    testFileCmd: 'dotnet test',
    guardrails: {
      yellow: [
        'dotnet\\s+(add|remove)\\s+package\\b',
        'dotnet\\s+tool\\s+(install|uninstall|update)\\b',
        'nuget\\s+install\\b',
      ],
      red: ['dotnet\\s+nuget\\s+push\\b', 'nuget\\s+push\\b'],
    },
  },
  'php-laravel': {
    lint: 'php -l',
    test: 'vendor/bin/phpunit',
    build: null,
    sourceExtensions: ['.php', '.blade.php', '.js', '.vue', '.ts'],
    defaultCodeDirs: ['app', 'routes', 'config', 'database', 'resources', 'tests'],
    defaultUiSourceDir: 'resources/views',
    testFilePattern: '^tests/.*Test\\.php$',
    testExcludePrefixes: [],
    testFileCmd: 'vendor/bin/phpunit {files}',
    guardrails: {
      yellow: [
        'composer\\s+(require|remove|update)\\b',
        'php\\s+artisan\\s+migrate\\b',
        'npm\\s+(i|install|update)\\b',
      ],
      red: [
        'artisan\\s+migrate:fresh\\b',
        'artisan\\s+migrate:refresh\\b',
        'artisan\\s+db:wipe\\b',
        'artisan\\s+down\\b',
      ],
    },
  },
  php: {
    lint: 'php -l',
    test: 'vendor/bin/phpunit',
    build: null,
    sourceExtensions: ['.php'],
    defaultCodeDirs: ['src', 'app', 'tests'],
    defaultUiSourceDir: null,
    testFilePattern: '^tests/.*Test\\.php$',
    testExcludePrefixes: [],
    testFileCmd: 'vendor/bin/phpunit {files}',
    guardrails: {
      yellow: ['composer\\s+(require|remove|update)\\b'],
      red: ['DROP\\s+(TABLE|DATABASE)', '\\brm\\s+-\\w*r\\w*f'],
    },
  },
  generic: {
    lint: null,
    test: null,
    build: null,
    sourceExtensions: ['.js', '.ts', '.py', '.php', '.go', '.rs', '.cs', '.java', '.rb', '.sh', '.sql', '.html', '.css'],
    defaultCodeDirs: ['src', 'app', 'lib', 'tests'],
    defaultUiSourceDir: null,
    testFilePattern: null,
    testExcludePrefixes: [],
    testFileCmd: null,
    guardrails: {
      yellow: [
        'git\\s+push\\b',
        'git\\s+(merge|rebase|checkout\\s+-b|tag)\\b',
        '\\.env\\b',
      ],
      red: [
        'git\\s+reset\\s+--hard',
        'git\\s+push\\b.*(--force\\b|-f\\b|--force-with-lease)',
        '\\brm\\s+-\\w*r\\w*f|\\brm\\s+-\\w*f\\w*r',
      ],
    },
  },
};

export function validarPortaHttp(valor) {
  if (valor === null || valor === undefined || String(valor).trim() === '') return null;
  const n = Number(valor);
  return Number.isInteger(n) && n >= 1024 && n <= 65535 ? n : null;
}

export function calcularOfficePortDeterministica(projectName, { isMotherRepo = false } = {}) {
  const norm = String(projectName || '').trim().toLowerCase();
  if (isMotherRepo || norm === 'gruppedesktop') {
    return OFFICE_PORT_PADRAO;
  }
  const chave = norm || 'projeto';
  let hash = 0x811c9dc5;
  for (let i = 0; i < chave.length; i++) {
    hash ^= chave.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const span = OFFICE_PORT_RANGE_MAX - OFFICE_PORT_RANGE_MIN + 1;
  return OFFICE_PORT_RANGE_MIN + (hash % span);
}

export function resolverOfficePortConfig(config = {}, { fallback = OFFICE_PORT_PADRAO } = {}) {
  return validarPortaHttp(config?.officePort) ?? fallback;
}

export function carregarNexusConfig(cwd) {
  try {
    const f = path.join(cwd, '.agents/nexus.config.json');
    if (!fs.existsSync(f)) return {};
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return {};
  }
}

export function normalizarDirPrefixo(dir) {
  if (typeof dir !== 'string') return null;
  const limpo = dir.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+|\/+$/g, '');
  return limpo ? `${limpo}/` : null;
}

function contemCodigoFonteJsTsDireto(dirAbs, profundidadeMax = 2, nivel = 0) {
  if (!fs.existsSync(dirAbs) || nivel > profundidadeMax) return false;
  for (const e of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const full = path.join(dirAbs, e.name);
    if (e.isFile() && /\.(?:ts|tsx|mts|cts|jsx|mjs|cjs|js)$/.test(e.name)) return true;
    if (e.isDirectory() && contemCodigoFonteJsTsDireto(full, profundidadeMax, nivel + 1)) return true;
  }
  return false;
}

function contemArquivosPorExtensaoDireto(dirAbs, regexExt, profundidadeMax = 1, nivel = 0) {
  if (!fs.existsSync(dirAbs) || nivel > profundidadeMax) return false;
  for (const e of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    if (e.name === 'vendor' || e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const full = path.join(dirAbs, e.name);
    if (e.isFile() && regexExt.test(e.name)) return true;
    if (e.isDirectory() && contemArquivosPorExtensaoDireto(full, regexExt, profundidadeMax, nivel + 1)) return true;
  }
  return false;
}

function avaliarSignalsPackageJsonNode(root, pkgJson) {
  const deps = { ...(pkgJson?.dependencies || {}), ...(pkgJson?.devDependencies || {}) };
  const temTsConfig = fs.existsSync(path.join(root, 'tsconfig.json'));
  const temEntrypointNode = Boolean(
    pkgJson?.main || pkgJson?.module || pkgJson?.bin || pkgJson?.exports || pkgJson?.workspaces,
  );
  const temFrameworkAppNode = Boolean(
    deps.electron ||
    deps.react ||
    deps['react-dom'] ||
    deps.next ||
    deps.nuxt ||
    deps['@angular/core'] ||
    deps.svelte ||
    deps.express ||
    deps.fastify ||
    deps['@nestjs/core'] ||
    deps.koa ||
    deps.hono ||
    deps.typescript,
  );

  const raizEntries = fs.existsSync(root) ? fs.readdirSync(root) : [];
  const temManifestoBackendNaoNode =
    [
      'composer.json',
      'artisan',
      'pyproject.toml',
      'requirements.txt',
      'go.mod',
      'Cargo.toml',
    ].some((arq) => fs.existsSync(path.join(root, arq))) ||
    raizEntries.some((n) => n.endsWith('.csproj') || n.endsWith('.sln'));

  const apenasPipelineMix = Boolean(
    (deps['laravel-mix'] || fs.existsSync(path.join(root, 'webpack.mix.js'))) &&
    !temEntrypointNode &&
    !temTsConfig &&
    !temFrameworkAppNode,
  );

  const scriptsValores = Object.values(pkgJson?.scripts || {}).map((v) => String(v || ''));
  const temScriptsNode = scriptsValores.some((cmd) =>
    /\b(node|tsc|tsx|ts-node|electron|next|nest|vitest|jest)\b/.test(cmd),
  );
  const temCodigoSrcJsTs = contemCodigoFonteJsTsDireto(path.join(root, 'src'));

  const isNodeApp = (() => {
    if (!pkgJson || typeof pkgJson !== 'object') return false;
    if (temManifestoBackendNaoNode && !temEntrypointNode && !temTsConfig) return false;
    if (apenasPipelineMix) return false;
    if (temEntrypointNode || temTsConfig || temFrameworkAppNode) return true;
    if (temScriptsNode) return true;
    if (temCodigoSrcJsTs) return true;
    return false;
  })();

  return {
    isNodeApp,
    temTsConfig,
    temEntrypointNode,
    temFrameworkAppNode,
    temManifestoBackendNaoNode,
    apenasPipelineMix,
    temScriptsNode,
    temCodigoSrcJsTs,
  };
}

/**
 * Distingue um `package.json` de aplicação Node/TypeScript real de um `package.json` usado apenas para pipeline de assets.
 */
export function isPackageJsonAplicacaoNode(targetRoot, pkgJson, projectStack = 'node-typescript') {
  if (!pkgJson || typeof pkgJson !== 'object' || projectStack !== 'node-typescript') {
    return false;
  }
  return avaliarSignalsPackageJsonNode(path.resolve(targetRoot), pkgJson).isNodeApp;
}

export function detectarBuildLaravel(targetRoot, pkgJson = null) {
  const root = path.resolve(targetRoot);
  let pkg = pkgJson;
  if (!pkg) {
    const pkgPath = path.join(root, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      } catch {
        pkg = null;
      }
    }
  }
  const deps = { ...(pkg?.dependencies || {}), ...(pkg?.devDependencies || {}) };
  if (deps['laravel-mix'] || fs.existsSync(path.join(root, 'webpack.mix.js'))) {
    if (pkg?.scripts?.prod && !pkg?.scripts?.production) {
      return 'npm run prod';
    }
    return 'npm run production';
  }
  const temViteConfig = ['vite.config.js', 'vite.config.ts', 'vite.config.mjs', 'vite.config.cjs']
    .some((arq) => fs.existsSync(path.join(root, arq)));
  if (deps.vite || temViteConfig) {
    return 'npm run build';
  }
  return null;
}

function lerJsonSeguro(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Heurística ponderada de detecção de stack por pontuação de manifestos.
 */
export function detectarStackPorPontuacao(targetRoot) {
  const root = path.resolve(targetRoot);
  const pontuacoes = {
    'php-laravel': 0,
    php: 0,
    python: 0,
    go: 0,
    rust: 0,
    csharp: 0,
    'node-typescript': 0,
  };
  const evidencias = [];

  const composerPath = path.join(root, 'composer.json');
  const temComposer = fs.existsSync(composerPath);
  const composerJson = lerJsonSeguro(composerPath);
  const temArtisan = fs.existsSync(path.join(root, 'artisan'));
  const temLaravelDep = Boolean(composerJson?.require?.['laravel/framework']);

  if (temComposer && (temArtisan || temLaravelDep)) {
    pontuacoes['php-laravel'] += 60;
    evidencias.push('composer.json (+60 php-laravel)');
    if (temArtisan) {
      pontuacoes['php-laravel'] += 50;
      evidencias.push('artisan (+50 php-laravel)');
    }
    if (temLaravelDep) {
      pontuacoes['php-laravel'] += 30;
      evidencias.push('laravel/framework (+30 php-laravel)');
    }
    if (fs.existsSync(path.join(root, 'routes'))) {
      pontuacoes['php-laravel'] += 10;
      evidencias.push('routes/ (+10 php-laravel)');
    }
    if (fs.existsSync(path.join(root, 'resources', 'views'))) {
      pontuacoes['php-laravel'] += 10;
      evidencias.push('resources/views/ (+10 php-laravel)');
    }
  }

  if (temComposer) {
    pontuacoes.php += 80;
    evidencias.push('composer.json (+80 php)');
    const temCodigoPhp =
      contemArquivosPorExtensaoDireto(root, /\.php$/i, 0) ||
      contemArquivosPorExtensaoDireto(path.join(root, 'src'), /\.php$/i, 1) ||
      contemArquivosPorExtensaoDireto(path.join(root, 'app'), /\.php$/i, 1);
    if (temCodigoPhp) {
      pontuacoes.php += 10;
      evidencias.push('arquivos .php (+10 php)');
    }
  }

  if (fs.existsSync(path.join(root, 'pyproject.toml'))) {
    pontuacoes.python += 90;
    evidencias.push('pyproject.toml (+90 python)');
  }
  if (fs.existsSync(path.join(root, 'requirements.txt'))) {
    pontuacoes.python += 80;
    evidencias.push('requirements.txt (+80 python)');
  }
  if (fs.existsSync(path.join(root, 'setup.py')) || fs.existsSync(path.join(root, 'Pipfile'))) {
    pontuacoes.python += 60;
    evidencias.push('setup.py/Pipfile (+60 python)');
  }

  if (fs.existsSync(path.join(root, 'go.mod'))) {
    pontuacoes.go += 95;
    evidencias.push('go.mod (+95 go)');
  }

  if (fs.existsSync(path.join(root, 'Cargo.toml'))) {
    pontuacoes.rust += 95;
    evidencias.push('Cargo.toml (+95 rust)');
  }

  const raizEntries = fs.existsSync(root) ? fs.readdirSync(root) : [];
  if (raizEntries.some((n) => n.endsWith('.csproj'))) {
    pontuacoes.csharp += 90;
    evidencias.push('*.csproj (+90 csharp)');
  }
  if (raizEntries.some((n) => n.endsWith('.sln'))) {
    pontuacoes.csharp += 85;
    evidencias.push('*.sln (+85 csharp)');
  }

  const pkgPath = path.join(root, 'package.json');
  const temPkg = fs.existsSync(pkgPath);
  const pkgJson = lerJsonSeguro(pkgPath);
  const temTsConfig = fs.existsSync(path.join(root, 'tsconfig.json'));
  let isNodeApp = false;

  if (temTsConfig) {
    pontuacoes['node-typescript'] += 45;
    evidencias.push('tsconfig.json (+45 node-typescript)');
  }
  if (temPkg && pkgJson) {
    const sinais = avaliarSignalsPackageJsonNode(root, pkgJson);
    isNodeApp = sinais.isNodeApp;
    if (sinais.isNodeApp) {
      pontuacoes['node-typescript'] += 50;
      evidencias.push('package.json app Node/TS (+50 node-typescript)');
      if (sinais.temEntrypointNode) {
        pontuacoes['node-typescript'] += 20;
        evidencias.push('entrypoint Node (+20 node-typescript)');
      }
      if (sinais.temFrameworkAppNode) {
        pontuacoes['node-typescript'] += 25;
        evidencias.push('framework Node/TS (+25 node-typescript)');
      }
      if (sinais.temScriptsNode) {
        pontuacoes['node-typescript'] += 15;
        evidencias.push('scripts Node/TS (+15 node-typescript)');
      }
      if (sinais.temCodigoSrcJsTs) {
        pontuacoes['node-typescript'] += 15;
        evidencias.push('src/ JS/TS (+15 node-typescript)');
      }
    } else {
      evidencias.push('package.json classificado como pipeline de assets (+0 node-typescript)');
    }
  } else if (temTsConfig) {
    isNodeApp = true;
  }

  let melhorStack = null;
  let maiorScore = 0;
  for (const [candidata, score] of Object.entries(pontuacoes)) {
    if (score > maiorScore) {
      maiorScore = score;
      melhorStack = candidata;
    }
  }

  const fallbackGenerico = maiorScore === 0;
  const stack = fallbackGenerico ? 'generic' : melhorStack;
  const aviso = fallbackGenerico
    ? (temPkg
      ? 'Nenhum manifesto de aplicação reconhecido (package.json classificado apenas como pipeline de assets); usando adaptador "generic". Informe --stack ou configure .agents/nexus.config.json.'
      : 'Nenhum manifesto de linguagem reconhecido no diretório; usando adaptador "generic". Informe --stack ou configure .agents/nexus.config.json.')
    : null;

  const buildDetectado = stack === 'php-laravel' ? detectarBuildLaravel(root, pkgJson) : null;
  const lintDetectado = stack === 'php-laravel'
    ? ((composerJson?.['require-dev']?.['laravel/pint'] || composerJson?.require?.['laravel/pint'])
      ? 'vendor/bin/pint --test'
      : 'php -l')
    : null;

  return {
    stack,
    pontuacoes,
    evidencias,
    fallbackGenerico,
    aviso,
    isNodeApp,
    pkgJson,
    composerJson,
    buildDetectado,
    lintDetectado,
  };
}

const SERVICOS_INFRA_REGEX = /^(mysql|mariadb|postgres|postgresql|pgsql|redis|memcached|mailhog|mailpit|minio|nginx|caddy|traefik|phpmyadmin|adminer|selenium|meilisearch|elasticsearch|rabbitmq|kafka|localstack|db|cache)$/i;

const AFINIDADE_SERVICO_POR_STACK = {
  'php-laravel': [/^(php|fpm|php-fpm|laravel|app|web|backend|api)/i, /php|laravel|fpm/i],
  php: [/^(php|fpm|php-fpm|app|web|backend|api)/i, /php|fpm/i],
  python: [/^(python|django|fastapi|flask|app|api|web|backend)/i, /python/i],
  'node-typescript': [/^(node|app|web|api|frontend|backend)/i, /node/i],
  go: [/^(go|golang|app|api|backend)/i, /golang/i],
  rust: [/^(rust|app|api|backend)/i, /rust/i],
  csharp: [/^(dotnet|aspnet|app|api|backend)/i, /dotnet|aspnet/i],
  generic: [/^(app|web|api|backend|server)/i],
};

/**
 * Inspeciona `docker-compose.yml` / `compose.yml` na raiz para sugerir runner de container (sem aplicar cegamente).
 */
export function detectarSugestaoDockerRunner(targetRoot, projectStack = 'generic') {
  const root = path.resolve(targetRoot);
  const candidatosCompose = ['docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml'];
  const arquivo = candidatosCompose.find((arq) => fs.existsSync(path.join(root, arq)));
  if (!arquivo) return null;

  let conteudo;
  try {
    conteudo = fs.readFileSync(path.join(root, arquivo), 'utf8').replace(/\r\n/g, '\n');
  } catch {
    return null;
  }

  const linhas = conteudo.split('\n');
  let emServices = false;
  let indentServices = null;
  let indentServico = null;
  let atual = null;
  const servicos = [];

  for (const linha of linhas) {
    if (!linha.trim() || /^\s*#/.test(linha)) continue;
    const indent = linha.match(/^(\s*)/)[1].length;
    const trimmed = linha.trim();

    if (/^services\s*:\s*$/.test(trimmed)) {
      emServices = true;
      indentServices = indent;
      indentServico = null;
      atual = null;
      continue;
    }

    if (!emServices) continue;
    if (indent <= indentServices) {
      emServices = false;
      atual = null;
      continue;
    }

    if (indentServico === null || indent === indentServico) {
      const mSvc = trimmed.match(/^([A-Za-z0-9_.-]+)\s*:\s*(?:#.*)?$/);
      if (mSvc) {
        indentServico = indent;
        atual = { nome: mSvc[1], containerName: null, image: null };
        servicos.push(atual);
        continue;
      }
    }

    if (atual && indent > indentServico) {
      const mContainer = trimmed.match(/^container_name\s*:\s*["']?([^"'#\s]+)["']?/);
      if (mContainer) atual.containerName = mContainer[1];
      const mImg = trimmed.match(/^image\s*:\s*["']?([^"'#\s]+)["']?/);
      if (mImg) atual.image = mImg[1];
    }
  }

  if (servicos.length === 0) return null;

  const naoInfra = servicos.filter((s) => !SERVICOS_INFRA_REGEX.test(s.nome));
  const pool = naoInfra.length > 0 ? naoInfra : servicos;
  const padroes = AFINIDADE_SERVICO_POR_STACK[projectStack] || AFINIDADE_SERVICO_POR_STACK.generic;

  let escolhido = null;
  for (const re of padroes) {
    escolhido = pool.find((s) => re.test(s.nome) || (s.image && re.test(s.image)));
    if (escolhido) break;
  }
  if (!escolhido) escolhido = pool[0];

  const runnerSugerido = { tipo: 'docker-compose', service: escolhido.nome };
  const runnerDockerAlternativo = escolhido.containerName
    ? { tipo: 'docker', container: escolhido.containerName }
    : null;

  const altTexto = runnerDockerAlternativo
    ? ` ou { "tipo": "docker", "container": "${runnerDockerAlternativo.container}" }`
    : '';

  return {
    arquivo,
    servicos: servicos.map((s) => s.nome),
    servicoSugerido: escolhido.nome,
    containerSugerido: escolhido.containerName || null,
    runnerSugerido,
    runnerDockerAlternativo,
    mensagem: `Detectado ${arquivo} (serviço candidato "${escolhido.nome}"). Para executar comandos no container, configure stackAdapters["${projectStack}"].runner = ${JSON.stringify(runnerSugerido)}${altTexto}.`,
  };
}

/**
 * Resolve a configuração opcional `lifecycle` (`docsDir` e `identificacao`) com valores padrão seguros.
 */
export function resolverLifecycleConfig(config = {}, _profileOverride = null) {
  const raw = config?.lifecycle && typeof config.lifecycle === 'object' ? config.lifecycle : {};
  const docsDirBruto = typeof raw.docsDir === 'string'
    ? raw.docsDir.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+|\/+$/g, '')
    : '';
  const docsDir = docsDirBruto || LIFECYCLE_DOCS_DIR_PADRAO;

  let identificacao = LIFECYCLE_IDENTIFICACAO_PADRAO;
  if (raw.identificacao !== undefined && raw.identificacao !== null && String(raw.identificacao).trim() !== '') {
    const norm = String(raw.identificacao).trim().toLowerCase();
    if (!LIFECYCLE_IDENTIFICACAO_VALIDAS.includes(norm)) {
      throw new Error(
        `Configuração lifecycle.identificacao "${raw.identificacao}" inválida. Use: ${LIFECYCLE_IDENTIFICACAO_VALIDAS.join(', ')}.`,
      );
    }
    identificacao = norm;
  }

  return { docsDir, identificacao };
}

export function resolverConfigProjeto(config = {}, profileOverride = null) {
  const perfil = resolverPerfil(config, profileOverride);
  return {
    projectName: config?.projectName || null,
    projectStack: config?.projectStack || 'node-typescript',
    profile: perfil.nome,
    officePort: resolverOfficePortConfig(config),
    docsDir: config?.docsDir || null,
    uiSourceDir: config?.uiSourceDir || null,
    codeDirs: Array.isArray(config?.codeDirs) ? config.codeDirs.filter(Boolean) : [],
    whatsNewFile: config?.whatsNewFile || null,
    integrations: config?.integrations || {},
    skills: config?.skills || {},
    lifecycle: resolverLifecycleConfig(config, profileOverride),
    harness: config?.harness || null,
    blastRadius: config?.blastRadius || {},
  };
}

export function resolverWriteScope(config = {}, profileOverride = null) {
  if (Array.isArray(config?.blastRadius?.writeScope) && config.blastRadius.writeScope.length) {
    return [...new Set(config.blastRadius.writeScope)];
  }
  if (Array.isArray(config?.writeScope) && config.writeScope.length) {
    return [...new Set(config.writeScope)];
  }
  const brutos = [
    ...(Array.isArray(config?.codeDirs) ? config.codeDirs : []),
    ...(config?.docsDir ? [config.docsDir] : []),
    ...(config?.lifecycle?.docsDir ? [config.lifecycle.docsDir] : []),
    ...(config?.uiSourceDir ? [config.uiSourceDir] : []),
  ];
  const entradasManifesto = brutos.map(normalizarDirPrefixo).filter(Boolean);
  if (!entradasManifesto.length) {
    const perfil = resolverPerfil(config, profileOverride);
    return perfil.nome === 'lite' ? [...WRITE_SCOPE_FALLBACK_LITE] : [...WRITE_SCOPE_FALLBACK_GENERICO];
  }
  return [...new Set([...entradasManifesto, ...HARNESS_WRITE_SCOPE_PADRAO])];
}

function normalizarComandoSpec(customVal, baseVal) {
  const raw = customVal !== undefined ? customVal : baseVal;
  if (raw === null || raw === undefined) {
    return { cmd: null, host: false, runnerOverride: undefined };
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return { cmd: trimmed || null, host: false, runnerOverride: undefined };
  }
  if (typeof raw === 'object') {
    const cmdBruto = raw.cmd ?? raw.comando ?? null;
    const cmd = typeof cmdBruto === 'string' && cmdBruto.trim() ? cmdBruto.trim() : null;
    const semRunner = raw.host === true || raw.runner === false || raw.runner === 'host' || raw.runner === 'none';
    const runnerOverride = !semRunner && raw.runner && typeof raw.runner === 'object' ? raw.runner : undefined;
    return { cmd, host: semRunner, runnerOverride };
  }
  return { cmd: null, host: false, runnerOverride: undefined };
}

export function resolverStackAdapter(config = {}, stackOverride = null) {
  const stack = stackOverride || config?.projectStack || 'node-typescript';
  const base = STACK_ADAPTERS_PADRAO[stack] || null;
  const custom = config?.stackAdapters?.[stack] || null;
  if (!base && !custom) {
    const disponiveis = Object.keys({ ...STACK_ADAPTERS_PADRAO, ...(config?.stackAdapters || {}) }).join(', ');
    throw new Error(`Stack "${stack}" não suportada. Disponíveis: ${disponiveis}`);
  }
  const b = base || {};
  const c = custom || {};

  const lintSpec = normalizarComandoSpec(c.lint, b.lint);
  const testSpec = normalizarComandoSpec(c.test, b.test);
  const buildSpec = normalizarComandoSpec(c.build, b.build);
  const testFileSpec = normalizarComandoSpec(c.testFileCmd, b.testFileCmd);

  return {
    stack,
    lint: lintSpec.cmd,
    test: testSpec.cmd,
    build: buildSpec.cmd,
    sourceExtensions: Array.isArray(c.sourceExtensions) ? [...c.sourceExtensions] : [...(b.sourceExtensions || [])],
    defaultCodeDirs: Array.isArray(c.defaultCodeDirs) ? [...c.defaultCodeDirs] : [...(b.defaultCodeDirs || ['src', 'tests'])],
    defaultUiSourceDir: c.defaultUiSourceDir !== undefined ? c.defaultUiSourceDir : (b.defaultUiSourceDir ?? null),
    testFilePattern: c.testFilePattern ?? b.testFilePattern ?? null,
    testExcludePrefixes: Array.isArray(c.testExcludePrefixes) ? [...c.testExcludePrefixes] : [...(b.testExcludePrefixes || [])],
    testFileCmd: testFileSpec.cmd,
    runner: c.runner !== undefined ? c.runner : (b.runner ?? null),
    _commandSpecs: {
      lint: lintSpec,
      test: testSpec,
      build: buildSpec,
      testFileCmd: testFileSpec,
    },
    guardrails: {
      yellow: Array.isArray(c.guardrails?.yellow) ? [...c.guardrails.yellow] : [...(b.guardrails?.yellow || [])],
      red: Array.isArray(c.guardrails?.red) ? [...c.guardrails.red] : [...(b.guardrails?.red || [])],
    },
  };
}

export function montarPrefixoRunner(runner) {
  if (!runner || typeof runner !== 'object') return null;
  if (typeof runner.prefixo === 'string' && runner.prefixo.trim()) {
    return runner.prefixo.trim();
  }
  if (runner.tipo === 'docker' && typeof runner.container === 'string' && runner.container.trim()) {
    const workdir = typeof runner.workdir === 'string' && runner.workdir.trim()
      ? ` -w ${runner.workdir.trim()}`
      : '';
    return `docker exec${workdir} ${runner.container.trim()}`;
  }
  if (runner.tipo === 'docker-compose' && typeof runner.service === 'string' && runner.service.trim()) {
    const workdir = typeof runner.workdir === 'string' && runner.workdir.trim()
      ? ` -w ${runner.workdir.trim()}`
      : '';
    return `docker compose exec -T${workdir} ${runner.service.trim()}`;
  }
  return null;
}

/**
 * Resolve centralizadamente os comandos da stack (`lint`, `test`, `build`, `testFileCmd`)
 * aplicando `stackAdapters.<stack>.runner` quando configurado e respeitando overrides no host.
 */
export function resolverComandosStack(configOrAdapter = {}, stackOverride = null) {
  const isAdapterJaResolvido = Boolean(
    configOrAdapter &&
    typeof configOrAdapter === 'object' &&
    typeof configOrAdapter.stack === 'string' &&
    !configOrAdapter.stackAdapters &&
    !configOrAdapter.projectStack,
  );

  const adapter = isAdapterJaResolvido
    ? configOrAdapter
    : resolverStackAdapter(configOrAdapter, stackOverride);

  const runner = adapter.runner || null;
  const prefixo = montarPrefixoRunner(runner);
  const hostSet = new Set([
    ...(Array.isArray(runner?.hostCommands) ? runner.hostCommands : []),
    ...(Array.isArray(runner?.skipCommands) ? runner.skipCommands : []),
  ]);

  const aplicarRunner = (chave, cmdBase) => {
    if (!cmdBase || typeof cmdBase !== 'string') return null;
    const spec = adapter._commandSpecs?.[chave];
    if (spec?.host || hostSet.has(chave)) return cmdBase;
    const prefixoEfetivo = spec?.runnerOverride
      ? montarPrefixoRunner(spec.runnerOverride)
      : prefixo;
    if (!prefixoEfetivo) return cmdBase;
    if (cmdBase === prefixoEfetivo || cmdBase.startsWith(`${prefixoEfetivo} `)) {
      return cmdBase;
    }
    return `${prefixoEfetivo} ${cmdBase}`;
  };

  return {
    stack: adapter.stack,
    runner,
    prefixo,
    lint: aplicarRunner('lint', adapter.lint),
    test: aplicarRunner('test', adapter.test),
    build: aplicarRunner('build', adapter.build),
    testFileCmd: aplicarRunner('testFileCmd', adapter.testFileCmd),
  };
}

export function filtrarTestesModificados(arquivos = [], adapter) {
  if (!adapter?.testFilePattern) return [];
  const re = new RegExp(adapter.testFilePattern);
  const excl = adapter.testExcludePrefixes || [];
  return arquivos
    .map((f) => String(f || '').replace(/\\/g, '/'))
    .filter((f) => f && re.test(f) && !excl.some((p) => f.startsWith(p)));
}

export function formatarComandoTesteArquivos(adapter, arquivos = []) {
  if (!arquivos.length || !adapter?.testFileCmd) return null;
  const cmdTemplate = resolverComandosStack(adapter).testFileCmd || adapter.testFileCmd;
  const norm = arquivos.map((f) => String(f || '').replace(/\\/g, '/'));
  if (cmdTemplate.includes('{files}')) {
    return cmdTemplate.replace('{files}', norm.join(' '));
  }
  if (cmdTemplate.includes('{packages}')) {
    const pkgs = [...new Set(norm.map((f) => {
      const dir = path.posix.dirname(f);
      return dir === '.' ? './.' : `./${dir}`;
    }))];
    return cmdTemplate.replace('{packages}', pkgs.join(' '));
  }
  return cmdTemplate;
}

export function regexLocalizacaoErro(adapter = null) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const extsAdapter = (adapter?.sourceExtensions || [])
    .map((e) => String(e).replace(/^\./, ''))
    .filter(Boolean)
    .map(esc);
  const exts = [...new Set([...extsAdapter, ...EXT_FALLBACK_ERRO])];
  return new RegExp(`([\\w./\\\\-]+\\.(?:${exts.join('|')})):(\\d+)`);
}
