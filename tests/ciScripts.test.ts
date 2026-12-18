import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

interface LocalPathFinding {
  linha: number;
  texto: string;
  padrao: string;
}

interface PreCommitModule {
  detectarCaminhosLocais: (relPath: string, conteudo: string) => LocalPathFinding[];
}

interface StdinRef {
  localRef: string;
  localSha: string;
  remoteRef: string;
  remoteSha: string;
}

interface PrePushResult {
  ok: boolean;
  pulado?: boolean;
  motivo?: string;
  erros: string[];
  avisos: string[];
  duracaoMs: number;
}

interface PrePushModule {
  parseStdinRefs: (stdinText: string) => StdinRef[];
  executarPrePush: (opcoes?: { repoRoot?: string; refs?: StdinRef[] }) => PrePushResult;
}

async function loadPreCommitModule(): Promise<PreCommitModule> {
  const url = pathToFileURL(path.resolve(process.cwd(), 'scripts/pre_commit_check.mjs')).href;
  return (await import(url)) as PreCommitModule;
}

async function loadPrePushModule(): Promise<PrePushModule> {
  const url = pathToFileURL(path.resolve(process.cwd(), 'scripts/pre_push_check.mjs')).href;
  return (await import(url)) as PrePushModule;
}

describe('pre_commit_check — detectarCaminhosLocais', () => {
  it('bloqueia caminhos absolutos de usuário Windows, file:/// e Unix', async () => {
    const { detectarCaminhosLocais } = await loadPreCommitModule();

    const conteudo = [
      'const a = "C:\\Users\\joao\\projeto";',
      'const b = "file:///C:/Users/joao/projeto/readme.md";',
      'const c = "/home/joao/workspace/south";',
    ].join('\n');

    const achados = detectarCaminhosLocais('src/renderer/exemplo.ts', conteudo);
    expect(achados).toHaveLength(3);
    expect(achados.map((item) => item.padrao)).toEqual([
      'Windows User Path',
      'file:/// URL Local',
      'Unix Home Path',
    ]);
  });

  it('ignora placeholders genéricos com reticências, tests/ e historico_harness/', async () => {
    const { detectarCaminhosLocais } = await loadPreCommitModule();

    const conteudoPlaceholders = [
      'Exemplo: C:\\Users\\...\\South',
      'Exemplo: c:/Users/.../South',
      'Exemplo: /home/.../south',
      'URL: file:///...',
    ].join('\n');

    expect(detectarCaminhosLocais('project_docs/convencoes.md', conteudoPlaceholders)).toEqual([]);
    expect(detectarCaminhosLocais('tests/exemplo.test.ts', 'C:\\Users\\joao\\repo')).toEqual([]);
    expect(
      detectarCaminhosLocais('project_docs/historico_harness/2026-12-16_log.md', '/home/joao/repo'),
    ).toEqual([]);
  });
});

describe('pre_push_check — parseStdinRefs e deleção de branch', () => {
  it('faz parse correto das linhas enviadas pelo Git no stdin', async () => {
    const { parseStdinRefs } = await loadPrePushModule();

    const stdin = [
      'refs/heads/feat/ci abc123 refs/heads/feat/ci 0000000000000000000000000000000000000000',
      '(delete) 0000000000000000000000000000000000000000 refs/heads/old-branch def456',
    ].join('\n');

    expect(parseStdinRefs(stdin)).toEqual([
      {
        localRef: 'refs/heads/feat/ci',
        localSha: 'abc123',
        remoteRef: 'refs/heads/feat/ci',
        remoteSha: '0000000000000000000000000000000000000000',
      },
      {
        localRef: '(delete)',
        localSha: '0000000000000000000000000000000000000000',
        remoteRef: 'refs/heads/old-branch',
        remoteSha: 'def456',
      },
    ]);
  });

  it('dispensa validações ao detectar deleção exclusiva de branch remota (ZERO_SHA)', async () => {
    const { executarPrePush } = await loadPrePushModule();

    const resultado = executarPrePush({
      refs: [
        {
          localRef: '(delete)',
          localSha: '0000000000000000000000000000000000000000',
          remoteRef: 'refs/heads/antiga',
          remoteSha: '1234567890abcdef1234567890abcdef12345678',
        },
      ],
    });

    expect(resultado.ok).toBe(true);
    expect(resultado.pulado).toBe(true);
    expect(resultado.erros).toEqual([]);
  });
});
