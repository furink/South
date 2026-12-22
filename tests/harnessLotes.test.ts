import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

interface Lote {
  numero: number;
  status: string;
  prompt: string;
  iniciadoEm: string | null;
  concluidoEm: string | null;
  pendencias: number[];
  homologacaoPendente: number[];
}
interface Plano {
  arquivo: string;
  valido: boolean;
  erros: string[];
  lotes: Lote[];
  proximo: number | null;
  resumo: { total: number; executados: number; concluidos: number };
}
interface OpcoesInicio {
  branchAtual?: string;
  retomar?: boolean;
  reexecutar?: boolean;
  hoje?: string;
}
interface LotesModule {
  listarPlanos: (raiz: string) => Plano[];
  iniciarLote: (raiz: string, arquivo: string, numero: number, opcoes?: OpcoesInicio) => Lote;
  concluirLote: (raiz: string, arquivo: string, numero: number, opcoes?: { hoje?: string }) => void;
  arquivarPlano: (raiz: string, arquivo: string) => string;
  resolverArquivoPlano: (raiz: string, arquivo: string) => string;
}

const ARQUIVO = '2026-12-22_teste.md';
const BRANCH = 'feature/teste';
let mod: LotesModule;
let raiz: string;

function gravar(rel: string, texto: string): void {
  const alvo = path.join(raiz, rel);
  fs.mkdirSync(path.dirname(alvo), { recursive: true });
  fs.writeFileSync(alvo, texto, 'utf8');
}

/** Checklist com ícone por recurso; ✅ e ❌ ficam nas respectivas seções. */
function checklist(recs: Record<string, string>): void {
  const linhas = (icones: string[]): string =>
    Object.entries(recs)
      .filter(([, i]) => icones.includes(i))
      .map(([r, i]) => `| ${r} | Nome | ${i} | — |`)
      .join('\n');
  gravar('checklist_master.md', [
    '## Recursos — Em Desenvolvimento', linhas(['⬜', '🔄', '🧪', '⏸']),
    '## Recursos — Implementados', linhas(['✅']),
    '## Recursos — Cancelados', linhas(['❌']),
  ].join('\n'));
}

function lote(n: number, itens = '—', depende = '—', iniciado = '—', concluido = '—'): string {
  return [
    `## Lote ${n} — Título ${n}`, '',
    `- **Itens:** ${itens}`,
    `- **Depende de:** ${depende}`,
    `- **Iniciado em:** ${iniciado}`,
    `- **Concluído em:** ${concluido}`, '',
    '### Prompt', '', '```text', `Executar ${n}`, '## Lote 99 — Dentro do prompt', '```', '',
  ].join('\n');
}

function plano(lotes: string[], arquivo = ARQUIVO, eol = '\n'): void {
  const texto = ['---', 'tipo: plano_lotes', 'titulo: Teste', `branch: ${BRANCH}`, 'criado: 2026-12-20', 'atualizado: 2026-12-20', '---', '', '# Teste', '', ...lotes].join('\n');
  gravar(`planos/lotes/${arquivo}`, texto.replace(/\n/g, eol));
}

const ler = (): string => fs.readFileSync(path.join(raiz, 'planos/lotes', ARQUIVO), 'utf8');
const obter = (): Plano => mod.listarPlanos(raiz)[0]!;
const status = (): string[] => obter().lotes.map((l) => l.status);

beforeAll(async () => {
  mod = (await import(pathToFileURL(path.resolve('.agents/bin/lib/lotes.mjs')).href)) as LotesModule;
});
beforeEach(() => {
  raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'south-lotes-'));
  checklist({});
});
afterEach(() => fs.rmSync(raiz, { recursive: true, force: true }));

describe('lotes — cálculo do status', () => {
  it.each([
    ['⬜', '⬜', 'pendente'],
    ['🔄', '⬜', 'em_execucao'],
    ['✅', '⬜', 'em_execucao'],
    ['🧪', '✅', 'em_testes'],
    ['✅', '✅', 'concluido'],
    ['⏸', '✅', 'pausado'],
    ['❌', '✅', 'concluido'],
    ['❌', '❌', 'cancelado'],
  ])('%s + %s = %s', (a, b, esperado) => {
    checklist({ 'REC-001': a, 'REC-002': b });
    plano([lote(1, 'REC-001, REC-002')]);
    expect(obter().erros).toEqual([]);
    expect(status()).toEqual([esperado]);
  });

  it('acompanha o checklist sem editar o plano', () => {
    plano([lote(1, 'REC-001'), lote(2, 'REC-002', 'Lote 1')]);
    checklist({ 'REC-001': '⬜', 'REC-002': '⬜' });
    expect(status()).toEqual(['pendente', 'bloqueado']);
    checklist({ 'REC-001': '🧪', 'REC-002': '⬜' });
    expect(status()).toEqual(['em_testes', 'pendente']);
    expect(obter().lotes[1]!.homologacaoPendente).toEqual([1]);
    expect(obter().proximo).toBe(2);
    expect(obter().resumo).toEqual({ total: 2, executados: 1, concluidos: 0 });
  });

  it('segue a ideia até o recurso promovido', () => {
    gravar('novas_ideias/registro_ideias.md', '| IDEIA-001 | Nome | 📋 Planejada |');
    plano([lote(1, 'IDEIA-001')]);
    expect(status()).toEqual(['pendente']);
    gravar('novos_recursos/rec_001_nome/especificacao.md', '---\ntipo: especificacao\nrec: REC-001\nideia:\n  - IDEIA-001\n---\n');
    checklist({ 'REC-001': '🧪' });
    expect(status()).toEqual(['em_testes']);
  });

  it('considera correções de defeitos', () => {
    gravar('correcoes/registro_correcoes.md', '| BUG-001 | Nome | ✅ Corrigido | Média |\n| BUG-002 | Nome | 🧪 Em Testes | Média |');
    plano([lote(1, 'BUG-001'), lote(2, 'BUG-002')]);
    expect(status()).toEqual(['concluido', 'em_testes']);
  });

  it('usa as datas do plano em lote sem itens', () => {
    plano([lote(1, '—', '—', '20-12-2026', '21-12-2026'), lote(2, '—', '—', '21-12-2026'), lote(3)]);
    expect(status()).toEqual(['concluido', 'em_execucao', 'pendente']);
  });
});

describe('lotes — validação', () => {
  it('não confunde títulos dentro do prompt com lotes', () => {
    plano([lote(1)]);
    expect(obter().lotes).toHaveLength(1);
    expect(obter().lotes[0]!.prompt).toContain('## Lote 99');
  });

  it.each<[string, string[], RegExp]>([
    ['dependência circular', [lote(1, '—', 'Lote 2'), lote(2, '—', 'Lote 1')], /circular/],
    ['dependência inexistente', [lote(1, '—', 'Lote 7')], /não existe/],
    ['item inexistente', [lote(1, 'REC-999')], /não encontrado/],
    ['item malformado', [lote(1, 'REC-1')], /item inválido/],
    ['lote repetido', [lote(1), lote(1)], /Lote 1 repetido/],
    ['data inválida', [lote(1, '—', '—', '31-02-2026')], /data inválida/],
    ['título malformado', ['## Lote um\n'], /fora do formato/],
    ['prompt ausente', [lote(1).split('### Prompt')[0]!], /Prompt/],
    ['campo ausente', [lote(1).replace(/- \*\*Itens.*\n/, '')], /"Itens" ausente/],
    ['bloco sem fechamento', [`${lote(1)}\n\`\`\`text\n`], /sem fechamento/],
  ])('rejeita %s', (_nome, lotes, erro) => {
    plano(lotes);
    expect(obter().valido).toBe(false);
    expect(obter().erros.join('\n')).toMatch(erro);
  });

  it('rejeita item repetido entre lotes e entre planos', () => {
    checklist({ 'REC-001': '⬜' });
    plano([lote(1, 'REC-001'), lote(2, 'REC-001')]);
    expect(obter().erros.join()).toMatch(/aparece nos lotes 1 e 2/);
    plano([lote(1, 'REC-001')]);
    plano([lote(1, 'REC-001')], '2026-12-23_outro.md');
    expect(mod.listarPlanos(raiz).map((p) => p.valido)).toEqual([false, false]);
  });

  it('mantém o acesso restrito ao diretório de lotes', () => {
    expect(() => mod.resolverArquivoPlano(raiz, '../../checklist_master.md')).toThrow(/inválido/);
  });
});

describe('lotes — execução', () => {
  const opcoes = { branchAtual: BRANCH, hoje: '2026-12-22' };

  it('grava o início e preserva o restante, inclusive CRLF', () => {
    plano([lote(1), lote(2)], ARQUIVO, '\r\n');
    const antes = ler();
    mod.iniciarLote(raiz, ARQUIVO, 2, opcoes);
    const [a, b] = antes.split('## Lote 2 — Título 2');
    expect(ler()).toBe(
      `${a!.replace('atualizado: 2026-12-20', 'atualizado: 2026-12-22')}## Lote 2 — Título 2${b!.replace('**Iniciado em:** —', '**Iniciado em:** 22-12-2026')}`,
    );
  });

  it('recusa branch incorreta e dependência pendente, mesmo com --retomar', () => {
    plano([lote(1), lote(2, '—', 'Lote 1', '20-12-2026')]);
    expect(() => mod.iniciarLote(raiz, ARQUIVO, 1, { ...opcoes, branchAtual: 'main' })).toThrow(/Branch incorreta/);
    expect(() => mod.iniciarLote(raiz, ARQUIVO, 2, { ...opcoes, retomar: true })).toThrow(/bloqueado/);
  });

  it('exige --retomar em lote iniciado e mantém a data original', () => {
    plano([lote(1, '—', '—', '20-12-2026')]);
    expect(() => mod.iniciarLote(raiz, ARQUIVO, 1, opcoes)).toThrow(/--retomar/);
    mod.iniciarLote(raiz, ARQUIVO, 1, { ...opcoes, retomar: true });
    expect(obter().lotes[0]!.iniciadoEm).toBe('20-12-2026');
  });

  it('exige --reexecutar em lote já executado', () => {
    plano([lote(1, '—', '—', '20-12-2026', '21-12-2026')]);
    expect(() => mod.iniciarLote(raiz, ARQUIVO, 1, { ...opcoes, retomar: true })).toThrow(/--reexecutar/);
    mod.iniciarLote(raiz, ARQUIVO, 1, { ...opcoes, reexecutar: true });
    expect(obter().lotes[0]).toMatchObject({ status: 'em_execucao', iniciadoEm: '22-12-2026', concluidoEm: null });
  });

  it('conclui manualmente somente lote sem itens e em execução', () => {
    checklist({ 'REC-001': '🔄' });
    plano([lote(1, 'REC-001'), lote(2)]);
    expect(() => mod.concluirLote(raiz, ARQUIVO, 1)).toThrow(/tem itens/);
    expect(() => mod.concluirLote(raiz, ARQUIVO, 2)).toThrow(/não está em execução/);
    mod.iniciarLote(raiz, ARQUIVO, 2, opcoes);
    mod.concluirLote(raiz, ARQUIVO, 2, opcoes);
    expect(status()[1]).toBe('concluido');
  });

  it('arquiva via Git somente com todos os lotes encerrados', () => {
    const git = (...args: string[]): void => {
      expect(spawnSync('git', args, { cwd: raiz }).status).toBe(0);
    };
    git('init', '-q');
    plano([lote(1)]);
    expect(() => mod.arquivarPlano(raiz, ARQUIVO)).toThrow(/em aberto/);
    plano([lote(1, '—', '—', '20-12-2026', '21-12-2026')]);
    git('add', '.');
    expect(fs.existsSync(mod.arquivarPlano(raiz, ARQUIVO))).toBe(true);
    expect(mod.listarPlanos(raiz)).toEqual([]);
  });
});
