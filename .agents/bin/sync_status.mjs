// sync:status — deriva o campo `status` das especificações a partir do checklist_master.md
// (fonte única do status do recurso; ver project_docs/convencoes.md §2.1.3).
//
// Uso:
//   npm run sync:status              grava o status derivado nas especificacao.md que divergem
//   npm run sync:status -- --check   só verifica; código de saída 1 se houver divergência ou erro
//   (opções) --root <project_docs> [--dir <pasta>] [especificacao.md]
//
// Arquivos sem frontmatter são ignorados. Só a linha `status:` é tocada (ou inserida antes de
// `criado:` se faltar); o restante do arquivo, inclusive o fim de linha, é preservado byte a byte.

import fs from 'fs';
import {
  listarArquivos, lerRecurso, carregarChecklist, statusDoChecklist, resolverRaiz,
  parseCliArgs, resolverArquivosEscopo,
} from './lib/recursos.mjs';

const { flags, opcoes, posicional } = parseCliArgs(process.argv.slice(2), {
  flagsValidas: ['--check'],
  opcoesComValor: ['--root', '--dir'],
  aceitaPosicional: true,
  uso: 'node scripts/sync_status.mjs [--check] [--root <project_docs>] [--dir <pasta>] [especificacao.md]'
});

const check = flags.has('--check');
const dirFiltro = opcoes.get('--dir') || null;
const raiz = resolverRaiz(process.argv, posicional[0] || dirFiltro);
const checklist = carregarChecklist(raiz);

const divergentes = [];
const erros = [];
let ignorados = 0;
let ok = 0;
let total = 0;

const arquivos = resolverArquivosEscopo(raiz, {
  posicional,
  dir: dirFiltro,
  filtroTipo: 'especificacao'
});

for (const a of arquivos) {
  total++;
  const r = lerRecurso(a.caminho, a.rel);
  if (r.frontmatter === null) { ignorados++; continue; }
  if (r.erro) { erros.push(`${a.rel}: frontmatter fora do subconjunto — linha ${r.erro.line}: ${r.erro.detail}`); continue; }
  const entrada = checklist.get(a.rec);
  if (!entrada) { erros.push(`${a.rel}: ${a.rec} não consta do checklist_master.md`); continue; }
  if (entrada.duplicados) { erros.push(`${a.rel}: ${a.rec} aparece mais de uma vez no checklist (linhas ${entrada.linha}, ${entrada.duplicados.map(d => d.linha).join(', ')})`); continue; }
  const esperado = statusDoChecklist(entrada);
  if (esperado === null) { erros.push(`${a.rel}: ${a.rec} com seção/ícone do checklist não mapeável (${entrada.secao} ${entrada.icone || '(vazio)'})`); continue; }
  const atual = r.data.status;
  if (atual === esperado) { ok++; continue; }
  divergentes.push({ a, atual, esperado, r });
}

if (!check) {
  for (const d of divergentes) {
    const { r, esperado } = d;
    const eol = r.eol ?? '\n';
    const fmLinhas = r.frontmatter.split(/\r?\n/);
    const idx = fmLinhas.findIndex(l => /^status:/.test(l));
    let novoFm;
    if (idx >= 0) {
      fmLinhas[idx] = `status: ${esperado}`;
      novoFm = fmLinhas.join(eol);
    } else {
      const c = fmLinhas.findIndex(l => /^criado:/.test(l));
      if (c < 0) { erros.push(`${d.a.rel}: sem "status:" nem "criado:" para ancorar a inserção`); d.falhou = true; continue; }
      fmLinhas.splice(c, 0, `status: ${esperado}`);
      novoFm = fmLinhas.join(eol);
    }
    fs.writeFileSync(d.a.caminho, Buffer.from(novoFm + r.texto.slice(r.frontmatter.length), 'utf8'));
  }
}

const rotulo = check ? 'verificação' : 'sincronização';
console.log(`sync:status — ${rotulo} de ${total} especificações (ignoradas sem frontmatter: ${ignorados}; coerentes: ${ok}; divergentes: ${divergentes.length}; erros: ${erros.length})`);
for (const d of divergentes) console.log(`  ${check ? 'DIVERGE' : d.falhou ? 'FALHOU ' : 'ATUALIZADO'} ${d.a.rel}: ${d.atual ?? '(ausente)'} -> ${d.esperado}`);
for (const e of erros) console.log(`  ERRO ${e}`);

if (erros.length || (check && divergentes.length)) process.exit(1);
