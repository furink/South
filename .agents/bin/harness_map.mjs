// Gera .agents/codebase_map.md (memória estrutural M4) em Nível 0, sem LLM.
// Execução: node scripts/harness_map.mjs  (npm run harness:map | node .agents/bin/nexus.mjs map)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  carregarNexusConfig,
  resolverStackAdapter,
  resolverComandosStack,
} from './lib/stack_adapters.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_RAIZ = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');
const RAIZ = process.env.NEXUS_ROOT_DIR?.trim()
  ? path.resolve(process.env.NEXUS_ROOT_DIR.trim())
  : DEFAULT_RAIZ;

export const IGNORAR = new Set([
  'node_modules', 'vendor', '.git', 'dist', 'dist-electron', 'release', 'out', 'build', 'coverage',
  '.claude', '.cursor', 'target', '.venv', 'venv', '__pycache__', 'bin', 'obj', 'storage',
]);
const EXT_CONFIG_DOCS = ['.json', '.md', '.yaml', '.yml', '.toml'];
const MAX_ARQ_POR_DIR = 12;
const MAX_CHAVES_ENV_EXEMPLO = 24;

const RE_ARQUIVO_SENSIVEL_MAPA = [
  /(^|\/)\.env(?:\.(?!(?:example|sample)$).+)?$/i,
  /\.(?:pem|key|pfx|p12|crt|cer)$/i,
  /(^|\/)credentials\.json$/i,
  /(^|\/)id_rsa/i,
  /\.(?:db|sqlite|sqlite3)$/i,
];

export function isArquivoSensivelMapa(relOuNome) {
  const norm = String(relOuNome || '').replace(/\\/g, '/').replace(/^\.\//, '');
  if (!norm) return false;
  return RE_ARQUIVO_SENSIVEL_MAPA.some((re) => re.test(norm));
}

function lerJsonSeguro(absPath) {
  if (!fs.existsSync(absPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(absPath, 'utf8'));
  } catch {
    return null;
  }
}

function lerTextoSeguro(absPath) {
  if (!fs.existsSync(absPath)) return null;
  const base = path.basename(absPath);
  if (isArquivoSensivelMapa(base)) return null;
  try {
    return fs.readFileSync(absPath, 'utf8');
  } catch {
    return null;
  }
}

/**
 * Extrai estritamente os nomes de variáveis de `.env.example` / `.env.sample`,
 * descartando 100% dos valores após `=` e comentários.
 */
export function extrairChavesEnvExemplo(conteudo) {
  if (typeof conteudo !== 'string' || !conteudo.trim()) return [];
  const chaves = [];
  for (const linhaBruta of conteudo.split(/\r?\n/)) {
    const linha = linhaBruta.trim();
    if (!linha || linha.startsWith('#')) continue;
    const semExport = linha.replace(/^export\s+/, '');
    const m = semExport.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (m && !chaves.includes(m[1])) {
      chaves.push(m[1]);
    }
  }
  return chaves;
}

function montarRegexExtensoes(adapter) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exts = [...new Set([...(adapter?.sourceExtensions || []), ...EXT_CONFIG_DOCS])]
    .map((e) => esc(String(e).replace(/^\./, '')))
    .filter(Boolean);
  if (!exts.length) return /\.(?:json|md|yaml|yml|toml)$/i;
  return new RegExp(`\\.(?:${exts.join('|')})$`, 'i');
}

function contar(dir, extRe) {
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORAR.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      n += contar(p, extRe);
    } else if (!isArquivoSensivelMapa(e.name) && extRe.test(e.name)) {
      n += 1;
    }
  }
  return n;
}

function listar(dir, prof, maxProf, linhas, extRe) {
  const ents = fs.readdirSync(dir, { withFileTypes: true }).filter(
    (e) => !IGNORAR.has(e.name) && !e.name.startsWith('.') && !isArquivoSensivelMapa(e.name),
  );
  const pastas = ents.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name));
  const arqs = ents.filter((e) => e.isFile() && extRe.test(e.name)).sort((a, b) => a.name.localeCompare(b.name));
  const ind = '  '.repeat(prof);
  for (const p of pastas) {
    linhas.push(`${ind}- \`${p.name}/\` (${contar(path.join(dir, p.name), extRe)} arq.)`);
    if (prof + 1 < maxProf) listar(path.join(dir, p.name), prof + 1, maxProf, linhas, extRe);
  }
  if (arqs.length && arqs.length <= MAX_ARQ_POR_DIR) {
    for (const a of arqs) linhas.push(`${ind}- ${a.name}`);
  } else if (arqs.length) {
    linhas.push(`${ind}- (${arqs.length} arquivos)`);
  }
}

function extrairServicosCompose(cwd) {
  const candidatos = ['docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml'];
  const arq = candidatos.find((n) => fs.existsSync(path.join(cwd, n)));
  if (!arq) return { arquivo: null, servicos: [] };

  const txt = lerTextoSeguro(path.join(cwd, arq));
  if (!txt) return { arquivo: arq, servicos: [] };

  let emServices = false;
  let indentServices = null;
  let indentSvc = null;
  let atual = null;
  const servicos = [];

  for (const linha of txt.replace(/\r\n/g, '\n').split('\n')) {
    if (!linha.trim() || /^\s*#/.test(linha)) continue;
    const indent = linha.match(/^(\s*)/)[1].length;
    const trimmed = linha.trim();
    if (/^services\s*:\s*$/.test(trimmed)) {
      emServices = true;
      indentServices = indent;
      indentSvc = null;
      atual = null;
      continue;
    }
    if (!emServices) continue;
    if (indent <= indentServices) {
      emServices = false;
      atual = null;
      continue;
    }
    if (indentSvc === null || indent === indentSvc) {
      const m = trimmed.match(/^([A-Za-z0-9_.-]+)\s*:\s*(?:#.*)?$/);
      if (m) {
        indentSvc = indent;
        atual = { nome: m[1], image: null };
        servicos.push(atual);
        continue;
      }
    }
    if (atual && indent > indentSvc) {
      const mImg = trimmed.match(/^image\s*:\s*["']?([^"'#\s]+)["']?/);
      if (mImg) atual.image = mImg[1];
    }
  }
  return { arquivo: arq, servicos };
}

function contarArquivosRecursivo(dirAbs, filtroNome = null, maxProf = 5, nivel = 0) {
  if (!fs.existsSync(dirAbs) || nivel > maxProf) return 0;
  let total = 0;
  for (const e of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    if (IGNORAR.has(e.name) || e.name.startsWith('.')) continue;
    const full = path.join(dirAbs, e.name);
    if (e.isDirectory()) {
      total += contarArquivosRecursivo(full, filtroNome, maxProf, nivel + 1);
    } else if (e.isFile() && !isArquivoSensivelMapa(e.name)) {
      if (!filtroNome || filtroNome(e.name, full)) total += 1;
    }
  }
  return total;
}

function localizarArquivosTokensUi(cwd) {
  const encontrados = new Set();
  const configsRaiz = [
    'tailwind.config.js', 'tailwind.config.cjs', 'tailwind.config.mjs', 'tailwind.config.ts',
    'webpack.mix.js',
    'vite.config.js', 'vite.config.ts', 'vite.config.mjs', 'vite.config.cjs',
    'postcss.config.js', 'postcss.config.cjs', 'postcss.config.mjs',
  ];
  for (const arq of configsRaiz) {
    if (fs.existsSync(path.join(cwd, arq))) encontrados.add(arq);
  }

  const dirsEstilo = ['src', 'resources', 'styles', 'assets'];
  const varrer = (dirAbs, prof = 0) => {
    if (!fs.existsSync(dirAbs) || prof > 4 || encontrados.size >= 10) return;
    for (const e of fs.readdirSync(dirAbs, { withFileTypes: true })) {
      if (IGNORAR.has(e.name) || e.name.startsWith('.')) continue;
      const full = path.join(dirAbs, e.name);
      if (e.isDirectory()) {
        varrer(full, prof + 1);
      } else if (e.isFile() && /\.(?:css|scss|sass|less)$/i.test(e.name) && !isArquivoSensivelMapa(e.name)) {
        const rel = path.relative(cwd, full).replace(/\\/g, '/');
        if (/(?:_?variables|tokens|theme|design[-_]?system)\.(?:css|scss|sass|less)$/i.test(e.name)) {
          encontrados.add(rel);
        } else {
          const amostra = lerTextoSeguro(full)?.slice(0, 8192) || '';
          if (/:root\s*\{[\s\S]*?--[a-z0-9_-]+/i.test(amostra)) {
            encontrados.add(rel);
          }
        }
      }
      if (encontrados.size >= 10) break;
    }
  };

  for (const d of dirsEstilo) varrer(path.join(cwd, d), 0);
  return [...encontrados].sort();
}

/**
 * Scanner determinístico Nível 0 (zero tokens, 100% blindado contra segredos).
 * Inspeciona manifestos e estrutura real sem jamais abrir `.env`, `*.pem`, `*.key` ou `credentials.json`.
 */
export function escanearPerfilTecnicoNivel0(cwd = RAIZ, { config = null, adapter = null } = {}) {
  const root = path.resolve(cwd);
  const cfg = config || carregarNexusConfig(root);
  const ad = adapter || resolverStackAdapter(cfg);

  const stackVersoes = [];
  const baseUi = [];
  const inventarioEstrutural = [];

  const pkg = lerJsonSeguro(path.join(root, 'package.json'));
  const pkgDeps = { ...(pkg?.dependencies || {}), ...(pkg?.devDependencies || {}) };
  const composer = lerJsonSeguro(path.join(root, 'composer.json'));
  const composerDeps = { ...(composer?.require || {}), ...(composer?.['require-dev'] || {}) };
  const pyprojectTxt = lerTextoSeguro(path.join(root, 'pyproject.toml'));
  const reqTxt = lerTextoSeguro(path.join(root, 'requirements.txt'));
  const goModTxt = lerTextoSeguro(path.join(root, 'go.mod'));
  const cargoTxt = lerTextoSeguro(path.join(root, 'Cargo.toml'));

  // 1. Stack & Versões reais
  if (composer) {
    const partes = [];
    if (composerDeps.php) partes.push(`PHP \`${composerDeps.php}\``);
    if (composerDeps['laravel/framework']) partes.push(`Laravel \`${composerDeps['laravel/framework']}\``);
    if (composerDeps['phpunit/phpunit']) partes.push(`PHPUnit \`${composerDeps['phpunit/phpunit']}\``);
    if (partes.length) stackVersoes.push(`**Backend PHP (\`composer.json\`):** ${partes.join(', ')}`);
  }

  if (pkg) {
    const partes = [];
    if (pkg.engines?.node) partes.push(`Node \`${pkg.engines.node}\``);
    for (const [dep, label] of [
      ['electron', 'Electron'],
      ['react', 'React'],
      ['vue', 'Vue'],
      ['next', 'Next.js'],
      ['nuxt', 'Nuxt'],
      ['express', 'Express'],
      ['fastify', 'Fastify'],
      ['@nestjs/core', 'NestJS'],
      ['typescript', 'TypeScript'],
    ]) {
      if (pkgDeps[dep]) partes.push(`${label} \`${pkgDeps[dep]}\``);
    }
    if (partes.length) stackVersoes.push(`**Ecossistema JS/TS (\`package.json\`):** ${partes.join(', ')}`);

    const bundlers = [];
    if (pkgDeps.vite || ['vite.config.ts', 'vite.config.js', 'vite.config.mjs'].some((f) => fs.existsSync(path.join(root, f)))) {
      bundlers.push(pkgDeps.vite ? `Vite \`${pkgDeps.vite}\`` : 'Vite');
    }
    if (pkgDeps['laravel-mix'] || fs.existsSync(path.join(root, 'webpack.mix.js'))) {
      bundlers.push(pkgDeps['laravel-mix'] ? `Laravel Mix \`${pkgDeps['laravel-mix']}\`` : 'Laravel Mix');
    }
    if (pkgDeps.webpack) bundlers.push(`Webpack \`${pkgDeps.webpack}\``);
    if (bundlers.length) stackVersoes.push(`**Bundler / Assets:** ${bundlers.join(', ')}`);
  }

  if (pyprojectTxt || reqTxt) {
    const partesPy = [];
    const mReqPy = pyprojectTxt?.match(/requires-python\s*=\s*["']([^"']+)["']/);
    if (mReqPy) partesPy.push(`Python \`${mReqPy[1]}\``);
    const combinadoPy = `${pyprojectTxt || ''}\n${reqTxt || ''}`;
    for (const [re, label] of [
      [/\bfastapi\b/i, 'FastAPI'],
      [/\bdjango\b/i, 'Django'],
      [/\bflask\b/i, 'Flask'],
      [/\bsqlalchemy\b/i, 'SQLAlchemy'],
      [/\bpydantic\b/i, 'Pydantic'],
      [/\bpytest\b/i, 'Pytest'],
      [/\bruff\b/i, 'Ruff'],
    ]) {
      if (re.test(combinadoPy)) partesPy.push(label);
    }
    stackVersoes.push(`**Python:** ${partesPy.length ? partesPy.join(', ') : 'manifesto detectado'}`);
  }

  if (goModTxt) {
    const mGo = goModTxt.match(/^\s*go\s+(\S+)/m);
    const mMod = goModTxt.match(/^\s*module\s+(\S+)/m);
    stackVersoes.push(`**Go (\`go.mod\`):** ${[mMod ? `módulo \`${mMod[1]}\`` : null, mGo ? `Go \`${mGo[1]}\`` : null].filter(Boolean).join(', ') || 'detectado'}`);
  }

  if (cargoTxt) {
    const mEd = cargoTxt.match(/^\s*edition\s*=\s*["']([^"']+)["']/m);
    const mRv = cargoTxt.match(/^\s*rust-version\s*=\s*["']([^"']+)["']/m);
    stackVersoes.push(`**Rust (\`Cargo.toml\`):** ${[mEd ? `edition \`${mEd[1]}\`` : null, mRv ? `MSRV \`${mRv[1]}\`` : null].filter(Boolean).join(', ') || 'detectado'}`);
  }

  // Bancos de dados / Persistência / Cache inferidos de dependências
  const bancos = [];
  if (pkgDeps['better-sqlite3'] || pkgDeps.sqlite3) bancos.push('SQLite');
  if (pkgDeps.pg || composerDeps['doctrine/dbal'] || /\bpsycopg/i.test(`${pyprojectTxt || ''}\n${reqTxt || ''}`)) bancos.push('PostgreSQL/DBAL');
  if (pkgDeps.mysql2 || pkgDeps.mysql) bancos.push('MySQL');
  if (pkgDeps.prisma || pkgDeps['@prisma/client']) bancos.push('Prisma ORM');
  if (pkgDeps['drizzle-orm']) bancos.push('Drizzle ORM');
  if (composerDeps['predis/predis'] || pkgDeps.ioredis || pkgDeps.redis) bancos.push('Redis');

  const compose = extrairServicosCompose(root);
  if (compose.arquivo) {
    const descSvcs = compose.servicos.map((s) => (s.image ? `\`${s.nome}\` (${s.image})` : `\`${s.nome}\``));
    stackVersoes.push(`**Containers (\`${compose.arquivo}\`):** ${descSvcs.length ? descSvcs.join(', ') : 'arquivo presente'}`);
    for (const s of compose.servicos) {
      const img = `${s.nome} ${s.image || ''}`;
      if (/mysql|mariadb/i.test(img) && !bancos.includes('MySQL/MariaDB')) bancos.push('MySQL/MariaDB');
      if (/postgres/i.test(img) && !bancos.includes('PostgreSQL')) bancos.push('PostgreSQL');
      if (/redis/i.test(img) && !bancos.includes('Redis')) bancos.push('Redis');
    }
  }
  if (bancos.length) {
    stackVersoes.push(`**Dados & Persistência:** ${[...new Set(bancos)].join(', ')}`);
  }

  // Leitura estritamente restrita a `.env.example` / `.env.sample` (apenas nomes de chaves, nunca valores)
  const arqEnvSeguro = ['.env.example', '.env.sample'].find((n) => fs.existsSync(path.join(root, n)));
  const chavesEnvExemplo = arqEnvSeguro
    ? extrairChavesEnvExemplo(fs.readFileSync(path.join(root, arqEnvSeguro), 'utf8'))
    : [];
  if (arqEnvSeguro && chavesEnvExemplo.length > 0) {
    const exibidas = chavesEnvExemplo.slice(0, MAX_CHAVES_ENV_EXEMPLO).map((k) => `\`${k}\``).join(', ');
    const sufixo = chavesEnvExemplo.length > MAX_CHAVES_ENV_EXEMPLO
      ? ` (+${chavesEnvExemplo.length - MAX_CHAVES_ENV_EXEMPLO} chaves)`
      : '';
    stackVersoes.push(`**Variáveis declaradas em \`${arqEnvSeguro}\` (somente chaves):** ${exibidas}${sufixo}`);
  }

  if (stackVersoes.length === 0) {
    stackVersoes.push(`Stack configurada: \`${ad.stack}\` (sem manifestos específicos adicionais na raiz).`);
  }

  // 2. Base de UI / Design System
  const frameworksUi = [];
  if (pkgDeps.tailwindcss || ['tailwind.config.js', 'tailwind.config.cjs', 'tailwind.config.mjs', 'tailwind.config.ts'].some((f) => fs.existsSync(path.join(root, f)))) {
    frameworksUi.push('Tailwind CSS');
  }
  if (pkgDeps.bootstrap || composerDeps['twbs/bootstrap']) frameworksUi.push('Bootstrap');
  if (pkgDeps.sass || pkgDeps['node-sass']) frameworksUi.push('Sass/SCSS');
  if (pkgDeps.react) frameworksUi.push('React');
  if (pkgDeps.vue) frameworksUi.push('Vue');
  if (contarArquivosRecursivo(path.join(root, 'resources', 'views'), (n) => n.endsWith('.blade.php'), 4) > 0) {
    frameworksUi.push('Blade Templates');
  }
  if (frameworksUi.length) {
    baseUi.push(`**Frameworks UI/CSS:** ${[...new Set(frameworksUi)].join(', ')}`);
  }

  const arquivosTokens = localizarArquivosTokensUi(root);
  if (arquivosTokens.length) {
    baseUi.push(`**Configurações & Tokens Visuais:** ${arquivosTokens.map((f) => `\`${f}\``).join(', ')}`);
  }

  const candidatosPastasUi = [
    cfg?.uiSourceDir,
    'src/renderer/components',
    'src/renderer/pages',
    'src/components',
    'resources/views/layouts',
    'resources/views/components',
    'resources/views',
    'resources/js/components',
    'templates',
  ].filter(Boolean);
  const pastasUiExistentes = [...new Set(candidatosPastasUi.map((d) => d.replace(/\\/g, '/').replace(/\/+$/, '')))]
    .filter((d) => fs.existsSync(path.join(root, d)) && fs.statSync(path.join(root, d)).isDirectory());
  if (pastasUiExistentes.length) {
    baseUi.push(`**Pastas de UI / Layouts / Componentes:** ${pastasUiExistentes.map((d) => `\`${d}/\``).join(', ')}`);
  }
  if (baseUi.length === 0) {
    baseUi.push('Sem camada dedicada de UI/Design System detectada (serviço backend/CLI ou estrutura mínima).');
  }

  // 3. Inventário Estrutural
  const contadores = [
    ['Rotas (`routes/`)', contarArquivosRecursivo(path.join(root, 'routes'))],
    ['Routers Python (`app/routers/`)', contarArquivosRecursivo(path.join(root, 'app', 'routers'), (n) => n.endsWith('.py'))],
    ['Controllers (`app/Http/Controllers/`)', contarArquivosRecursivo(path.join(root, 'app', 'Http', 'Controllers'))],
    ['Models (`app/Models/` / `app/models/`)',
      contarArquivosRecursivo(path.join(root, 'app', 'Models')) + contarArquivosRecursivo(path.join(root, 'app', 'models'))],
    ['Migrations (`database/migrations/` / `migrations/`)',
      contarArquivosRecursivo(path.join(root, 'database', 'migrations')) + contarArquivosRecursivo(path.join(root, 'migrations'))],
    ['Jobs / Filas (`app/Jobs/`)', contarArquivosRecursivo(path.join(root, 'app', 'Jobs'))],
    ['Serviços (`src/main/` / `app/Services/` / `app/services/`)',
      contarArquivosRecursivo(path.join(root, 'src', 'main'))
      + contarArquivosRecursivo(path.join(root, 'app', 'Services'))
      + contarArquivosRecursivo(path.join(root, 'app', 'services'))],
    ['Componentes React/Vue (`src/` / `resources/`)',
      contarArquivosRecursivo(path.join(root, 'src'), (n) => /\.(?:tsx|jsx|vue)$/i.test(n))
      + contarArquivosRecursivo(path.join(root, 'resources'), (n) => /\.(?:tsx|jsx|vue)$/i.test(n))],
    ['Views Blade (`resources/views/`)',
      contarArquivosRecursivo(path.join(root, 'resources', 'views'), (n) => n.endsWith('.blade.php'))],
    ['Testes (`tests/`)', contarArquivosRecursivo(path.join(root, 'tests'))],
  ];

  for (const [label, qtd] of contadores) {
    if (qtd > 0) inventarioEstrutural.push(`**${label}:** ${qtd} arquivo(s)`);
  }
  if (inventarioEstrutural.length === 0) {
    inventarioEstrutural.push('Estrutura enxuta / genérica (consulte a árvore em `## Estrutura` abaixo).');
  }

  return {
    stack: ad.stack,
    stackVersoes,
    baseUi,
    inventarioEstrutural,
    chavesEnvExemplo,
  };
}

export function gerarMapa(cwd = RAIZ) {
  const root = path.resolve(cwd);
  const config = carregarNexusConfig(root);
  const adapter = resolverStackAdapter(config);
  const comandos = resolverComandosStack(adapter);
  const extRe = montarRegexExtensoes(adapter);

  const pkgPath = path.join(root, 'package.json');
  const pkg = lerJsonSeguro(pkgPath);
  const usaNpmCmd = adapter.stack === 'node-typescript'
    && config?.installMode !== 'local'
    && Boolean(pkg?.scripts?.['harness:map']);
  const cmdRegenerar = usaNpmCmd ? 'npm run harness:map' : 'node .agents/bin/nexus.mjs map';

  const linhas = [`# Codebase Map (gerado — não editar; \`${cmdRegenerar}\`)`, ''];

  // 1. Comandos da Stack (a partir do Stack Adapter + Runner quando presente)
  linhas.push('## Comandos da Stack (`lint` / `test` / `build`)', '');
  linhas.push(`- **Stack ativa:** \`${adapter.stack}\``);
  if (comandos.prefixo) {
    const hostCmds = Array.isArray(comandos.runner?.hostCommands) && comandos.runner.hostCommands.length
      ? ` *(host: ${comandos.runner.hostCommands.join(', ')})*`
      : '';
    linhas.push(`- **Runner de container/ambiente:** \`${comandos.prefixo}\`${hostCmds}`);
  }
  linhas.push(`- **lint:** \`${comandos.lint || '(não configurado)'}\``);
  linhas.push(`- **test:** \`${comandos.test || '(não configurado)'}\``);
  linhas.push(`- **build:** \`${comandos.build || '(não configurado)'}\``);
  linhas.push('');

  // 2. Perfil Técnico (Scanner Nível 0 com blindagem de segredos)
  const perfilTecnico = escanearPerfilTecnicoNivel0(root, { config, adapter });
  linhas.push('## Perfil Técnico (Scanner Nível 0)', '');
  linhas.push('### Stack & Versões');
  for (const item of perfilTecnico.stackVersoes) linhas.push(`- ${item}`);
  linhas.push('', '### Base de UI & Design System');
  for (const item of perfilTecnico.baseUi) linhas.push(`- ${item}`);
  linhas.push('', '### Inventário Estrutural');
  for (const item of perfilTecnico.inventarioEstrutural) linhas.push(`- ${item}`);
  linhas.push('');

  // 3. Scripts npm — renderizado apenas quando a stack for node-typescript
  if (adapter.stack === 'node-typescript' && pkg && typeof pkg.scripts === 'object' && pkg.scripts) {
    linhas.push('## Scripts npm', '');
    for (const k of Object.keys(pkg.scripts).sort()) linhas.push(`- \`${k}\``);
    linhas.push('');
  }

  // 4. Estrutura de diretórios filtrada por sourceExtensions
  linhas.push('## Estrutura', '');
  const codeDirs = Array.isArray(config.codeDirs) && config.codeDirs.length
    ? config.codeDirs
    : (adapter.defaultCodeDirs?.length ? adapter.defaultCodeDirs : ['src', 'scripts', 'tests']);
  const raizes = [...new Set([...codeDirs, ...(config.docsDir ? [config.docsDir] : []), '.agents'])];
  for (const raiz of raizes) {
    const p = path.join(root, raiz);
    if (!fs.existsSync(p) || !fs.statSync(p).isDirectory()) continue;
    linhas.push(`- \`${raiz}/\` (${contar(p, extRe)} arq.)`);
    listar(p, 1, raiz === 'src' || raiz === 'app' ? 4 : 2, linhas, extRe);
  }
  return linhas.join('\n') + '\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const idxRoot = args.indexOf('--root');
  const rootDir = idxRoot >= 0 && args[idxRoot + 1] ? path.resolve(args[idxRoot + 1]) : RAIZ;
  const destino = path.join(rootDir, '.agents', 'codebase_map.md');
  const conteudo = gerarMapa(rootDir);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, conteudo);
  console.log(`✅ codebase_map.md gerado (${conteudo.length} caracteres)`);
}
