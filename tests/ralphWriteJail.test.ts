import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

interface RalphExecResult {
  resultado: string;
  processados: Array<{ id: string; resultado: string }>;
  diagnostico?: Array<{ error_signature?: string }>;
}

interface RalphCoreModule {
  capturarAssinaturasArquivos: (cwd: string, arquivos: string[]) => Map<string, string>;
  detectarArquivosAlteradosNaIteracao: (cwd: string, antes: Map<string, string>, depois: string[]) => string[];
  executarRalph: (opts: {
    cwd: string;
    config: Record<string, unknown>;
    maxRetries: number;
    exigirEntrega: boolean;
    executarAgente: () => Promise<{ code: number }>;
    verificar: () => Promise<{ ok: boolean }>;
  }) => Promise<RalphExecResult>;
}

let ralphCore: RalphCoreModule;

beforeAll(async () => {
  const caminho = path.resolve(process.cwd(), '.agents/bin/lib/ralph_core.mjs');
  ralphCore = (await import(/* @vite-ignore */ pathToFileURL(caminho).href)) as RalphCoreModule;
});

const tempDirs: string[] = [];

function criarTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'south-ralph-writejail-'));
  tempDirs.push(dir);
  return dir;
}

function escreverArquivo(dir: string, rel: string, conteudo: string): void {
  const abs = path.join(dir, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, conteudo, 'utf8');
}

function git(dir: string, args: string[]): void {
  execFileSync('git', args, { cwd: dir, stdio: 'pipe', windowsHide: true });
}

function inicializarRepoRalph(dir: string): void {
  git(dir, ['init', '-b', 'feature/teste-write-jail']);
  git(dir, ['config', 'user.email', 'test@south.local']);
  git(dir, ['config', 'user.name', 'South Test']);

  escreverArquivo(dir, '.gitignore', '.agents/handoff.json\n.agents/inbox.json\n.agents/safe_point.json\n.agents/locks/\n.agents/logs/\n');
  escreverArquivo(dir, 'src/renderer/App.tsx', 'export const App = () => "v1";\n');
  escreverArquivo(dir, 'project_docs/checklist_master.md', '# Checklist\n');
  escreverArquivo(
    dir,
    '.agents/crachas/AGT-002-sofia-auditore.md',
    [
      '---',
      'id: AGT-002',
      'nome: Sofia Auditore',
      'writeScope:',
      '  - "tests/"',
      '  - "project_docs/"',
      '  - ".agents/"',
      '---',
      '# AGT-002',
      '',
    ].join('\n'),
  );
  escreverArquivo(
    dir,
    '.agents/nexus.config.json',
    JSON.stringify({
      projectName: 'SouthTest',
      projectStack: 'node-typescript',
      profile: 'enterprise',
      docsDir: 'project_docs',
      uiSourceDir: 'src/renderer',
      blastRadius: {
        writeScope: ['src/', 'tests/', 'project_docs/', '.agents/'],
      },
    }),
  );

  git(dir, ['add', '.']);
  git(dir, ['commit', '-m', 'init']);
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('ralph_core Write Jail por delta da iteração', () => {
  it('ignora arquivos previamente sujos que não foram tocados e detecta novos, alterados e removidos', () => {
    const dir = criarTempDir();
    escreverArquivo(dir, 'src/renderer/App.tsx', 'sujo-antes\n');
    escreverArquivo(dir, 'src/renderer/other.ts', 'sujo-modificado\n');
    escreverArquivo(dir, 'src/renderer/deleted.ts', 'sujo-removido\n');

    const antes = ralphCore.capturarAssinaturasArquivos(dir, [
      'src/renderer/App.tsx',
      'src/renderer/other.ts',
      'src/renderer/deleted.ts',
    ]);

    // Untouched
    // Modified
    escreverArquivo(dir, 'src/renderer/other.ts', 'sujo-modificado-de-novo\n');
    // Reverted/disappeared from alteradosDepois with different signature
    escreverArquivo(dir, 'src/renderer/deleted.ts', 'restaurado\n');
    // Newly dirty
    escreverArquivo(dir, 'project_docs/novo.md', '# Novo\n');

    const delta = ralphCore.detectarArquivosAlteradosNaIteracao(dir, antes, [
      'src/renderer/App.tsx',
      'src/renderer/other.ts',
      'project_docs/novo.md',
    ]);

    expect(delta).not.toContain('src/renderer/App.tsx');
    expect(delta).toContain('src/renderer/other.ts');
    expect(delta).toContain('src/renderer/deleted.ts');
    expect(delta).toContain('project_docs/novo.md');
  });

  it('permite AGT-002 concluir item quando src/renderer/App.tsx já estava sujo antes da iteração', async () => {
    const dir = criarTempDir();
    inicializarRepoRalph(dir);

    // Simula alteração legítima deixada por item anterior (AGT-001)
    escreverArquivo(dir, 'src/renderer/App.tsx', 'export const App = () => "v2-inb016";\n');
    escreverArquivo(dir, 'src/renderer/utils/sidebarGroups.ts', 'export const x = 1;\n');
    escreverArquivo(
      dir,
      '.agents/inbox.json',
      JSON.stringify({
        ultima_atualizacao: new Date().toISOString(),
        itens: [
          {
            id: 'INB-018',
            tipo: 'governanca',
            status: 'pendente',
            personaSugerida: 'AGT-002',
            texto: 'Atualizar documentação',
          },
        ],
      }),
    );

    const resultado = await ralphCore.executarRalph({
      cwd: dir,
      config: {
        projectName: 'SouthTest',
        projectStack: 'node-typescript',
        profile: 'enterprise',
        docsDir: 'project_docs',
        uiSourceDir: 'src/renderer',
        blastRadius: {
          writeScope: ['src/', 'tests/', 'project_docs/', '.agents/'],
        },
      },
      maxRetries: 1,
      exigirEntrega: true,
      executarAgente: async () => {
        escreverArquivo(dir, 'project_docs/checklist_master.md', '# Checklist\n- REC-054 em testes\n');
        return { code: 0 };
      },
      verificar: async () => ({ ok: true }),
    });

    expect(resultado.resultado).toBe('ok');
    expect(resultado.processados[0]?.resultado).toBe('concluida');
  }, 20000);

  it('bloqueia AGT-002 se modificar novamente um arquivo fora do escopo que já estava sujo', async () => {
    const dir = criarTempDir();
    inicializarRepoRalph(dir);

    // Arquivo fora do escopo já estava sujo antes da iteração
    escreverArquivo(dir, 'src/renderer/App.tsx', 'export const App = () => "v2-inb016";\n');
    escreverArquivo(
      dir,
      '.agents/inbox.json',
      JSON.stringify({
        ultima_atualizacao: new Date().toISOString(),
        itens: [
          {
            id: 'INB-018',
            tipo: 'governanca',
            status: 'pendente',
            personaSugerida: 'AGT-002',
            texto: 'Não deve editar src/',
          },
        ],
      }),
    );

    const resultado = await ralphCore.executarRalph({
      cwd: dir,
      config: {
        projectName: 'SouthTest',
        projectStack: 'node-typescript',
        profile: 'enterprise',
        docsDir: 'project_docs',
        uiSourceDir: 'src/renderer',
        blastRadius: {
          writeScope: ['src/', 'tests/', 'project_docs/', '.agents/'],
        },
      },
      maxRetries: 1,
      exigirEntrega: true,
      executarAgente: async () => {
        escreverArquivo(dir, 'src/renderer/App.tsx', 'export const App = () => "adulterado";\n');
        return { code: 0 };
      },
      verificar: async () => ({ ok: true }),
    });

    expect(resultado.resultado).toBe('bloqueada');
    expect(resultado.diagnostico?.[0]?.error_signature).toContain('write_jail');
    expect(resultado.diagnostico?.[0]?.error_signature).toContain('src/renderer/App.tsx');
  }, 20000);
});
