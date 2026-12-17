---
name: sincronizar-novidades-versao
description: >
  Audita e sincroniza o Modal de Novidades (src/renderer/components/WhatsNewModal/releasesData.ts)
  com a versão atual do package.json, project_docs/releases/vX.Y.Z.md e CHANGELOG.md.
  Detecta descompassos de versão, valida a integridade do histórico de lançamentos e automatiza
  a sincronização dos dados da release. Acionada quando o usuário usa o comando
  /sincronizar-novidades-versao, pergunta sobre descompasso no modal de novidades,
  ou durante o fluxo da skill /gerar-changelog. Aliases (somente Antigravity e
  linguagem natural): /auditar-novidades.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/sincronizar-novidades-versao/SKILL.md — NÃO EDITAR. Edite a fonte e execute: node .agents/bin/nexus.mjs sync -->

# Sincronizar e Auditar Novidades da Versão (What's New Sync & Audit)

Garante alinhamento estrito, contínuo e determinístico entre a versão ativa do sistema (`package.json`), o arquivo individual de release (`project_docs/releases/vX.Y.Z.md`), o `CHANGELOG.md` e os dados do Modal de Novidades em `src/renderer/components/WhatsNewModal/releasesData.ts`.

---

## 🎯 Objetivo e Contexto

O modal de novidades corporativo (`WhatsNewModal`) utiliza os dados declarados em `releasesData.ts` para:
1. **Apresentação Imediata:** Exibir automaticamente as novidades para o consultor na primeira abertura pós-atualização (comparando `VERSAO_ATUAL` com `last_seen_version`).
2. **Identificação da Versão Instalada:** Exibir no rodapé da janela e na badge **"ATUAL"** a versão em execução no desktop.
3. **Histórico Navegável:** Permitir alternar entre abas de versões anteriores e filtrar por categoria (`recurso`, `melhoria`, `correcao`).

> ⚠️ **Causa Raiz de Descompassos Frequentes:**  
> Quando uma nova release é lançada (ou a versão é alterada em `package.json`), a atualização manual de `releasesData.ts` frequentemente resulta em:
> - Atualização apenas da constante `VERSAO_ATUAL`, esquecendo de adicionar o objeto correspondente no array `RELEASES_DATA`.
> - Ausência completa da versão no arquivo, fazendo com que o modal selecione a release anterior (ex: v1.19.0) enquanto o rodapé exibe a versão instalada (ex: v1.20.0).
> - Erros de tipagem, formatação de datas fora do padrão `DD-MM-YYYY` ou categorias inválidas.

Para eliminar falhas manuais, a manutenção é centralizada e automatizada através do script:
```bash
scripts/sync_whats_new.mjs
```

---

## 📋 Regras Canônicas de Consistência

1. **Constante `VERSAO_ATUAL`:**
   - Deve corresponder exatamente ao campo `"version"` do `package.json` na raiz do projeto.
2. **Primeiro Elemento de `RELEASES_DATA`:**
   - O primeiro item (`RELEASES_DATA[0].versao`) **deve ser idêntico a `VERSAO_ATUAL`**.
3. **Ordenação SemVer Decrescente:**
   - As releases no array `RELEASES_DATA` devem estar estritamente ordenadas da mais recente para a mais antiga.
4. **Formato dos Dados:**
   - `versao`: SemVer string válida (ex: `'1.20.0'`).
   - `data`: Formato estrito `DD-MM-YYYY` (ex: `'04-11-2026'`).
   - `titulo`: Nome corporativo e objetivo da versão.
   - `destaque`: Resumo executivo em 1 a 2 parágrafos sem tags técnicas nem menções internas vazando para a interface.
   - `itens`: Array não vazio contendo objetos com `tipo` (`'recurso' | 'melhoria' | 'correcao'`), `titulo` e `descricao`.
5. **Escopo Estrito de Usuário Final (vigente para releases posteriores à `v1.26.0`):**
   - Apenas recursos, melhorias e correções que pertencem ou afetam diretamente o **GruppeDesktop** e influenciam a usabilidade do usuário final entram em `releasesData.ts`.
   - O script `sync_whats_new.mjs` extrai exclusivamente as seções `### 🚀 Novos Recursos`, `### 🔄 Modificações e Melhorias` e `### 🐛 Correções de Falhas`, ignorando `### 🛠️ Harness, Escritório Virtual e Estrutura Interna` e `### 📚 Documentação e Governança`.
   - Em releases puramente internas (nenhum item nas 3 seções de usuário final), o script gera automaticamente 1 item neutro de manutenção (*"Manutenção e Estabilidade da Plataforma"*) para preservar o alinhamento com `package.json`.
   - No modo `--check`, o script bloqueia com erro qualquer menção a termos internos de Harness/Escritório Virtual (`GruppeNexus`, `Escritório Virtual`, `Harness`, `AGT-00x`, `Ralph Loop`, `Gruppe Arcade`, `SKILL.md`, `.agents/`, `inbox.json`) em releases posteriores à `v1.26.0`.

---

## 🔄 Fluxos de Execução

### Fluxo 1 — Modo Auditoria (Audit / Check)
Acionado via `/auditar-novidades` ou rotinas de integridade:

1. Executar o script de auditoria:
   ```bash
   node scripts/sync_whats_new.mjs --check
   ```
   *(ou `npm run audit:whats-new`)*
2. O script avalia:
   - Equivalência entre `package.json` (`version`) e `VERSAO_ATUAL`.
   - Equivalência entre `package.json` (`version`) e `RELEASES_DATA[0].versao`.
   - Presença da release atual no array `RELEASES_DATA`.
   - Existência de `project_docs/releases/v<versao>.md` e presença no `CHANGELOG.md`.
   - Ordenação SemVer decrescente e integridade dos campos obrigatórios.
3. Se tudo estiver correto, exibe `✅ AUDITORIA APROVADA` e encerra com código `0`. Se houver qualquer divergência, lista os erros detalhados e encerra com código `1`.

### Fluxo 2 — Modo Sincronização Automática (Sync / Fix)
Acionado via `/sincronizar-novidades-versao` ou durante `/gerar-changelog`:

1. Executar a sincronização automatizada:
   ```bash
   node scripts/sync_whats_new.mjs --sync
   ```
   *(ou `npm run sync:whats-new`)*
2. O script realiza:
   - Leitura de `package.json` para obter a versão alvo.
   - Leitura e extração estruturada de título, data, destaque e itens de `project_docs/releases/v<versao>.md` (com fallback para `CHANGELOG.md`).
   - Atualização da constante `VERSAO_ATUAL`.
   - Inserção ou substituição cirúrgica do bloco da versão no início de `RELEASES_DATA`, preservando a integridade das releases anteriores.
   - Execução imediata da auditoria pós-gravação para confirmar que o arquivo ficou 100% íntegro.
3. Validar sintaxe e tipagem:
   ```bash
   npm run lint
   ```

---

## 🔗 Integração com Outras Skills

- **`/gerar-changelog`:** O Passo 5 da geração de changelog deve **obrigatoriamente** rodar `node scripts/sync_whats_new.mjs --sync` seguido de `--check`.
- **`/auditoria-docs`:** O Passo 2 da auditoria de documentação inclui a verificação `V8` chamando `node scripts/sync_whats_new.mjs --check`.

---

## 🛠️ Comandos Disponíveis

| Comando | Descrição |
|---|---|
| `/auditar-novidades` | Alias (somente Antigravity e linguagem natural). Executa a verificação completa e reporta o estado do modal sem alterar arquivos. |
| `/sincronizar-novidades-versao` | Extrai os dados da release e atualiza `releasesData.ts` automaticamente. |
| `npm run audit:whats-new` | Atalho npm para auditoria via terminal ou CI. |
| `npm run sync:whats-new` | Atalho npm para sincronização via terminal. |
