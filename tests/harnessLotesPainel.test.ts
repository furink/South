import fs from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

interface LotePainel {
  numero: number;
  status: string;
  acao: string | null;
  impedimento: string | null;
  disparado: boolean;
  instrucao: string;
}
interface Estado {
  habilitado: boolean;
  planos: { arquivo: string; valido: boolean; lotes: LotePainel[] }[];
}
interface Escritorio {
  server: Server;
  liveChat: {
    registrarHeartbeatIde: (dados: { clientId: string }) => unknown;
    listarAcoesPendentes: () => { type?: string }[];
  };
  fecharServidor: () => unknown;
}
interface ServerModule {
  criarServidorEscritorio: (opcoes: Record<string, unknown>) => Escritorio;
}
interface Resposta {
  status: number;
  body: { ok: boolean; erro?: string; enviado?: boolean; prompt?: string };
}

const ARQUIVO = '2026-12-22_teste.md';
let criar: ServerModule['criarServidorEscritorio'];
let root: string;
let escritorio: Escritorio;
let base: string;

function gravar(rel: string, texto: string): void {
  const alvo = path.join(root, rel);
  fs.mkdirSync(path.dirname(alvo), { recursive: true });
  // Mesma técnica de gravação atômica usada pelas ferramentas do harness.
  fs.writeFileSync(`${alvo}.tmp`, texto, 'utf8');
  fs.renameSync(`${alvo}.tmp`, alvo);
}

function checklist(a: string, b = '⬜'): void {
  gravar('project_docs/checklist_master.md', `## Recursos — Em Desenvolvimento\n| REC-001 | Um | ${a} | — |\n| REC-002 | Dois | ${b} | — |\n`);
}

function plano(branch = 'feature/teste'): void {
  const lote = (n: number, dep: string): string =>
    `## Lote ${n} — Título\n\n- **Itens:** REC-00${n}\n- **Depende de:** ${dep}\n- **Iniciado em:** —\n- **Concluído em:** —\n\n### Prompt\n\n\`\`\`text\nTrabalho ${n}\n\`\`\`\n`;
  gravar(`project_docs/planos/lotes/${ARQUIVO}`, `---\ntipo: plano_lotes\ntitulo: Teste\nbranch: ${branch}\ncriado: 2026-12-22\natualizado: 2026-12-22\n---\n\n${lote(1, '—')}\n${lote(2, 'Lote 1')}`);
}

async function obter(): Promise<LotePainel[]> {
  const estado = (await (await fetch(`${base}/api/lotes`)).json()) as Estado;
  return estado.planos[0]!.lotes;
}

async function executar(lote: number, acao: string, extra: object = {}): Promise<Resposta> {
  const res = await fetch(`${base}/api/lotes/executar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ arquivo: ARQUIVO, lote, acao, ...extra }),
  });
  return { status: res.status, body: (await res.json()) as Resposta['body'] };
}

async function abrir(profile = 'enterprise'): Promise<void> {
  gravar('.agents/nexus.config.json', JSON.stringify({ profile, projectName: 'Teste', projectStack: 'node-typescript', docsDir: 'project_docs' }));
  escritorio = criar({ rootDir: root, port: 0, enableWatchers: true, transcriptSearchDirs: [] });
  await new Promise<void>((resolve) => { escritorio.server.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${(escritorio.server.address() as AddressInfo).port}`;
}

const conectarIde = (): unknown => escritorio.liveChat.registrarHeartbeatIde({ clientId: 'teste' });

beforeAll(async () => {
  // Carregamento nativo do Node: o Vitest não transforma módulos iniciados por #!.
  const nativo = createRequire(path.resolve('package.json'));
  criar = (nativo('./.agents/bin/escritorio/server.mjs') as ServerModule).criarServidorEscritorio;
}, 30000);
beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'south-painel-'));
  spawnSync('git', ['init', '-q', '-b', 'feature/teste'], { cwd: root });
  checklist('⬜');
  plano();
  await abrir();
});
afterEach(async () => {
  await escritorio.fecharServidor();
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

describe('painel de lotes', () => {
  it('expõe ação e impedimento de cada lote', async () => {
    const lotes = await obter();
    expect(lotes[0]).toMatchObject({ status: 'pendente', acao: 'executar', impedimento: null });
    expect(lotes[1]).toMatchObject({ status: 'bloqueado', acao: null });
    expect(lotes[1]!.impedimento).toMatch(/aguarda Lote 1/);
  });

  it('sem editor conectado, devolve o prompt para cópia, sem travar nem usar a Inbox', async () => {
    const r = await executar(1, 'executar');
    expect(r.body).toMatchObject({ ok: true, enviado: false });
    expect(r.body.prompt).toContain(`project_docs/planos/lotes/${ARQUIVO}`);
    expect(r.body.prompt).toContain(`iniciar ${ARQUIVO} --lote 1\``);
    expect((await obter())[0]!.disparado).toBe(false);
    expect(fs.existsSync(path.join(root, '.agents/inbox.json'))).toBe(false);
  });

  it('com editor conectado, cliques simultâneos geram um único envio', async () => {
    conectarIde();
    const r = await Promise.all([executar(1, 'executar'), executar(1, 'executar')]);
    expect(r.map((x) => x.status).sort()).toEqual([200, 409]);
    expect(escritorio.liveChat.listarAcoesPendentes()).toHaveLength(1);
    expect((await obter())[0]!.disparado).toBe(true);
  });

  it('libera a trava quando o início é registrado', async () => {
    conectarIde();
    await executar(1, 'executar');
    checklist('🔄');
    expect((await obter())[0]).toMatchObject({ status: 'em_execucao', acao: 'retomar', disparado: false });
    const r = await executar(1, 'retomar');
    expect(r.body.prompt).toContain('--retomar');
  });

  it('recusa bloqueado, tela desatualizada e reexecução sem confirmação', async () => {
    conectarIde();
    expect((await executar(2, 'executar')).body.erro).toMatch(/bloqueado/);
    checklist('🧪');
    expect((await executar(1, 'executar')).body.erro).toMatch(/mudou/);
    expect((await executar(1, 'reexecutar')).status).toBe(400);
    expect((await executar(9, 'executar')).status).toBe(404);
    expect(escritorio.liveChat.listarAcoesPendentes()).toHaveLength(0);
    expect((await executar(1, 'reexecutar', { confirmado: true })).body.enviado).toBe(true);
  });

  it('recusa branch diferente da planejada', async () => {
    plano('feature/outra');
    const r = await executar(1, 'executar');
    expect(r.status).toBe(409);
    expect(r.body.erro).toMatch(/Branch incorreta/);
  });

  it('avisa as telas abertas a cada gravação do checklist', async () => {
    const ctrl = new AbortController();
    const res = await fetch(`${base}/events`, { signal: ctrl.signal });
    const leitor = res.body!.getReader();
    const dec = new TextDecoder();
    let texto = '';
    const aguardar = async (trecho: string): Promise<void> => {
      while (!texto.includes(trecho)) {
        const { value, done } = await leitor.read();
        if (done) throw new Error('Conexão encerrada antes do evento.');
        texto += dec.decode(value, { stream: true });
      }
      texto = '';
    };
    await aguardar('event: qa_update');
    checklist('🔄');
    await aguardar('"status":"em_execucao"');
    checklist('🧪');
    await aguardar('"status":"em_testes"');
    ctrl.abort();
  }, 10000);

  it('fica indisponível fora do perfil enterprise', async () => {
    await escritorio.fecharServidor();
    await abrir('lite');
    const estado = (await (await fetch(`${base}/api/lotes`)).json()) as Estado;
    expect(estado).toMatchObject({ habilitado: false, planos: [] });
    expect((await executar(1, 'executar')).status).toBe(403);
  });
});
