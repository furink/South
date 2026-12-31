// Blast Radius CLI. Uso:
//   node scripts/blast_radius.mjs --cmd "git push" [--stack python]  -> classifica comando (exit 0 verde, 3 amarelo, 4 vermelho)
//   node scripts/blast_radius.mjs --branch                           -> valida Protected Branch Lock (exit 5 se bloqueada)
//   node scripts/blast_radius.mjs --scope [dir,dir]                  -> valida Write Jail sobre git status (exit 6 se violação)
import path from 'path';
import { fileURLToPath } from 'url';
import { carregarPolitica, classificarComando, verificarBranch, verificarEscopo, branchAtual, arquivosAlterados } from './lib/blast_radius.mjs';
import { carregarCracha } from './lib/crachas.mjs';
import { carregarNexusConfig } from './lib/stack_adapters.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_RAIZ = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const val = (f) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null; };
const RAIZ = val('--root')
  ? path.resolve(val('--root'))
  : (process.env.NEXUS_ROOT_DIR?.trim() ? path.resolve(process.env.NEXUS_ROOT_DIR.trim()) : DEFAULT_RAIZ);
const config = carregarNexusConfig(RAIZ);
const politica = carregarPolitica(config, { stackOverride: val('--stack'), rootDir: RAIZ });

if (args.includes('--cmd')) {
  const r = classificarComando(val('--cmd') || '', politica);
  console.log(JSON.stringify(r));
  process.exit({ verde: 0, amarelo: 3, vermelho: 4 }[r.nivel]);
} else if (args.includes('--branch')) {
  const r = verificarBranch(branchAtual(RAIZ), politica, { permitirProtegida: args.includes('--allow-protected') });
  console.log(JSON.stringify(r));
  process.exit(r.ok ? 0 : 5);
} else if (args.includes('--scope')) {
  const extra = val('--scope')?.split(',');
  const personaId = val('--persona');
  const cracha = personaId ? carregarCracha(RAIZ, personaId, { config }) : null;
  const r = verificarEscopo(arquivosAlterados(RAIZ), politica, extra, {
    escopoPersona: cracha?.writeScope ?? null,
  });
  console.log(JSON.stringify(r));
  process.exit(r.ok ? 0 : 6);
} else {
  console.error('Uso: blast_radius.mjs --cmd "<comando>" [--stack nome] | --branch | --scope [dirs] [--persona AGT-XXX]');
  process.exit(2);
}
