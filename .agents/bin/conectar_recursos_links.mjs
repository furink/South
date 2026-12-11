// Conexão da tríade interna de recursos, registro implementado, ideias de origem e requisitos funcionais.
// Uso: node scripts/conectar_recursos_links.mjs [--write] [--check] [--verbose] [--root <project_docs>]

import fs from 'fs';
import path from 'path';
import { resolverRaiz, parseCliArgs, lerRecurso } from './lib/recursos.mjs';

const { flags, opcoes } = parseCliArgs(process.argv.slice(2), {
  flagsValidas: ['--write', '--check', '--verbose'],
  opcoesComValor: ['--root'],
  aceitaPosicional: false,
  uso: 'node scripts/conectar_recursos_links.mjs [--write] [--check] [--verbose] [--root <project_docs>]'
});

const raiz = resolverRaiz(process.argv, opcoes.get('--root'));
const escrever = flags.has('--write');
const verbose = flags.has('--verbose');

const dirNovos = path.join(raiz, 'novos_recursos');
const dirImp = path.join(raiz, 'recursos_implementados');
const ni = path.join(raiz, 'novas_ideias');
const egPath = path.join(raiz, 'especificacao_geral_sistema.md');

if (!fs.existsSync(dirNovos) || !fs.existsSync(dirImp) || !fs.existsSync(ni) || !fs.existsSync(egPath)) {
  console.error(`ERRO: Diretórios obrigatórios não encontrados em "${raiz}"`);
  process.exit(2);
}

// 1. Mapear Ideias (arquivo e título)
const mapaIdeias = new Map();
const regTxt = fs.readFileSync(path.join(ni, 'registro_ideias.md'), 'utf8');
for (const m of regTxt.matchAll(/^###\s+(IDEIA-\d{3}):\s*(.+)$/gm)) {
  mapaIdeias.set(m[1], { relPath: 'registro_ideias.md', title: m[2].trim() });
}
const arqDir = path.join(ni, 'arquivo');
if (fs.existsSync(arqDir)) {
  for (const f of fs.readdirSync(arqDir)) {
    if (!f.endsWith('.md')) continue;
    const txt = fs.readFileSync(path.join(arqDir, f), 'utf8');
    for (const m of txt.matchAll(/^###\s+(IDEIA-\d{3}):\s*(.+)$/gm)) {
      mapaIdeias.set(m[1], { relPath: `arquivo/${f}`, title: m[2].trim() });
    }
  }
}

// 2. Mapear RFs
const egTxt = fs.readFileSync(egPath, 'utf8');
const mapaRFs = new Map();
for (const m of egTxt.matchAll(/\|\s*(RF-\d{3}(?:\.\d+)?)\s*\|\s*([^|]+)\|/g)) {
  mapaRFs.set(m[1], m[2].trim());
}

// 3. Mapear pastas de novos_recursos
const pastasNovos = fs.readdirSync(dirNovos)
  .filter(d => /^rec_\d{3}_/.test(d) && fs.statSync(path.join(dirNovos, d)).isDirectory())
  .sort();

// 4. Mapear arquivos implementados
const arqsImp = new Map();
for (const f of fs.readdirSync(dirImp)) {
  const m = /^rec_(\d{3})_.*\.md$/.exec(f);
  if (m) arqsImp.set(m[1], f);
}

let totalArquivosVerificados = 0;
let arquivosModificados = 0;

function removerBlocoNavegacao(conteudo) {
  return conteudo.replace(/(?:\r?\n)+---\s*(?:\r?\n)+## (?:Navegação do Recurso|Documentação Técnica de Origem)(?:\r?\n)[\s\S]*$/, '');
}

function formatarLinksIdeias(listaIdeias, prefixoRel) {
  if (!listaIdeias || listaIdeias.length === 0) return null;
  const links = [];
  for (const id of listaIdeias) {
    const info = mapaIdeias.get(id);
    const anchor = `#${id.toLowerCase()}`;
    if (info) {
      const relDest = `${prefixoRel}novas_ideias/${info.relPath}${anchor}`;
      const rotulo = listaIdeias.length === 1 ? `${id}: ${info.title}` : id;
      links.push(`[${rotulo}](${relDest})`);
    } else {
      links.push(id);
    }
  }
  const rotuloCampo = listaIdeias.length === 1 ? '**Ideia de Origem:**' : '**Ideias de Origem:**';
  return `- ${rotuloCampo} ${links.join(', ')}`;
}

function formatarLinksRFs(listaRFs, prefixoRel) {
  if (!listaRFs || listaRFs.length === 0) return null;
  const links = [];
  for (const rf of listaRFs) {
    const title = mapaRFs.get(rf);
    const relDest = `${prefixoRel}especificacao_geral_sistema.md#6-requisitos-funcionais`;
    const rotulo = listaRFs.length === 1 && title && title.length <= 60 ? `${rf}: ${title}` : rf;
    links.push(`[${rotulo}](${relDest})`);
  }
  const rotuloCampo = listaRFs.length === 1 ? '**Requisito Funcional:**' : '**Requisitos Funcionais:**';
  return `- ${rotuloCampo} ${links.join(', ')}`;
}

function processarArquivo(caminho, itens, tituloSecao) {
  totalArquivosVerificados++;
  const buf = fs.readFileSync(caminho);
  const textoOriginal = buf.toString('utf8');
  const eol = textoOriginal.includes('\r\n') ? '\r\n' : '\n';

  const limpo = removerBlocoNavegacao(textoOriginal).trimEnd();
  const blocoNav = `${eol}${eol}---${eol}${eol}## ${tituloSecao}${eol}${itens.join(eol)}${eol}`;
  const novoConteudo = limpo + blocoNav;

  if (novoConteudo !== textoOriginal) {
    arquivosModificados++;
    if (verbose) {
      console.log(`[ATUALIZAR] ${path.relative(raiz, caminho).split(path.sep).join('/')}`);
    }
    if (escrever) {
      fs.writeFileSync(caminho, novoConteudo, 'utf8');
    }
  }
}

// 5. Processar pastas em novos_recursos
for (const pasta of pastasNovos) {
  const num = pasta.split('_')[1];
  const caminhoPasta = path.join(dirNovos, pasta);
  const arqEsp = path.join(caminhoPasta, 'especificacao.md');
  const arqPlano = path.join(caminhoPasta, 'plano_desenvolvimento.md');
  const arqTestes = path.join(caminhoPasta, 'testes.md');

  const temEsp = fs.existsSync(arqEsp);
  const temPlano = fs.existsSync(arqPlano);
  const temTestes = fs.existsSync(arqTestes);

  const nomeImp = arqsImp.get(num);
  const arqImpExiste = nomeImp && fs.existsSync(path.join(dirImp, nomeImp));

  // Extrair metadados de ideia e RF para compartilhar entre os artefatos do recurso
  let ideiasRec = [];
  let rfsRec = [];

  if (temEsp) {
    const rEsp = lerRecurso(arqEsp, path.relative(raiz, arqEsp));
    if (rEsp.data) {
      if (Array.isArray(rEsp.data.ideia)) ideiasRec.push(...rEsp.data.ideia);
      if (Array.isArray(rEsp.data.rf)) rfsRec.push(...rEsp.data.rf);
    }
  }
  if (arqImpExiste) {
    const fImp = path.join(dirImp, nomeImp);
    const rImp = lerRecurso(fImp, path.relative(raiz, fImp));
    if (rImp.data) {
      if (Array.isArray(rImp.data.ideia)) ideiasRec.push(...rImp.data.ideia);
      if (Array.isArray(rImp.data.rf)) rfsRec.push(...rImp.data.rf);
    }
  }

  ideiasRec = [...new Set(ideiasRec)];
  rfsRec = [...new Set(rfsRec)];

  const linkIdeiasNovos = formatarLinksIdeias(ideiasRec, '../../');
  const linkRFsNovos = formatarLinksRFs(rfsRec, '../../');

  // A. especificacao.md
  if (temEsp) {
    const itens = [];
    if (temPlano) itens.push('- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)');
    if (temTestes) itens.push('- **Roteiro de Testes:** [testes.md](testes.md)');
    if (arqImpExiste) itens.push(`- **Registro de Implementação:** [${nomeImp}](../../recursos_implementados/${nomeImp})`);
    if (linkIdeiasNovos) itens.push(linkIdeiasNovos);
    if (linkRFsNovos) itens.push(linkRFsNovos);
    if (itens.length > 0) {
      processarArquivo(arqEsp, itens, 'Navegação do Recurso');
    }
  }

  // B. plano_desenvolvimento.md
  if (temPlano) {
    const itens = [];
    if (temEsp) itens.push('- **Especificação Técnica:** [especificacao.md](especificacao.md)');
    if (temTestes) itens.push('- **Roteiro de Testes:** [testes.md](testes.md)');
    if (arqImpExiste) itens.push(`- **Registro de Implementação:** [${nomeImp}](../../recursos_implementados/${nomeImp})`);
    if (linkIdeiasNovos) itens.push(linkIdeiasNovos);
    if (linkRFsNovos) itens.push(linkRFsNovos);
    if (itens.length > 0) {
      processarArquivo(arqPlano, itens, 'Navegação do Recurso');
    }
  }

  // C. testes.md
  if (temTestes) {
    const itens = [];
    if (temEsp) itens.push('- **Especificação Técnica:** [especificacao.md](especificacao.md)');
    if (temPlano) itens.push('- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)');
    if (arqImpExiste) itens.push(`- **Registro de Implementação:** [${nomeImp}](../../recursos_implementados/${nomeImp})`);
    if (linkIdeiasNovos) itens.push(linkIdeiasNovos);
    if (linkRFsNovos) itens.push(linkRFsNovos);
    if (itens.length > 0) {
      processarArquivo(arqTestes, itens, 'Navegação do Recurso');
    }
  }
}

// 6. Processar arquivos em recursos_implementados
for (const [num, nomeImp] of arqsImp.entries()) {
  const caminhoImp = path.join(dirImp, nomeImp);
  const pastaCorrespondente = pastasNovos.find(d => d.startsWith(`rec_${num}_`));

  let ideiasRec = [];
  let rfsRec = [];

  const rImp = lerRecurso(caminhoImp, path.relative(raiz, caminhoImp));
  if (rImp.data) {
    if (Array.isArray(rImp.data.ideia)) ideiasRec.push(...rImp.data.ideia);
    if (Array.isArray(rImp.data.rf)) rfsRec.push(...rImp.data.rf);
  }

  const itens = [];

  if (pastaCorrespondente) {
    const caminhoPasta = path.join(dirNovos, pastaCorrespondente);
    const arqEsp = path.join(caminhoPasta, 'especificacao.md');
    const arqPlano = path.join(caminhoPasta, 'plano_desenvolvimento.md');
    const arqTestes = path.join(caminhoPasta, 'testes.md');

    if (fs.existsSync(arqEsp)) {
      itens.push(`- **Especificação Técnica:** [especificacao.md](../novos_recursos/${pastaCorrespondente}/especificacao.md)`);
      const rEsp = lerRecurso(arqEsp, path.relative(raiz, arqEsp));
      if (rEsp.data) {
        if (Array.isArray(rEsp.data.ideia)) ideiasRec.push(...rEsp.data.ideia);
        if (Array.isArray(rEsp.data.rf)) rfsRec.push(...rEsp.data.rf);
      }
    }
    if (fs.existsSync(arqPlano)) itens.push(`- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/${pastaCorrespondente}/plano_desenvolvimento.md)`);
    if (fs.existsSync(arqTestes)) itens.push(`- **Roteiro de Testes:** [testes.md](../novos_recursos/${pastaCorrespondente}/testes.md)`);
  }

  ideiasRec = [...new Set(ideiasRec)];
  rfsRec = [...new Set(rfsRec)];

  const linkIdeiasImp = formatarLinksIdeias(ideiasRec, '../');
  const linkRFsImp = formatarLinksRFs(rfsRec, '../');

  if (linkIdeiasImp) itens.push(linkIdeiasImp);
  if (linkRFsImp) itens.push(linkRFsImp);

  if (itens.length > 0) {
    processarArquivo(caminhoImp, itens, 'Documentação Técnica de Origem');
  }
}

if (escrever) {
  console.log(`✅ Conexão concluída: ${arquivosModificados} de ${totalArquivosVerificados} arquivos atualizados com vínculos de ideias e requisitos.`);
} else {
  console.log(`ℹ️ Verificação: ${arquivosModificados} de ${totalArquivosVerificados} arquivos necessitam de conexão.`);
  if (arquivosModificados > 0 && flags.has('--check')) {
    process.exit(1);
  }
}
