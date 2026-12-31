---
name: gerar-changelog
description: >
  Gera o changelog detalhado para uma nova versão (release) analisando os
  commits, diffs e recursos implementados desde a última release/tag. Cria
  o arquivo individual em project_docs/releases/vX.Y.Z.md, atualiza o
  CHANGELOG.md consolidado na raiz, realiza o commit e push das alterações
  e fornece o comando para o GitHub Releases. Acionada quando o usuário
  usa o comando /gerar-changelog ou pede para gerar o changelog / release notes de uma versão.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/gerar-changelog/SKILL.md — NÃO EDITAR. Edite a fonte e execute: npm run sync:harness -->

# Gerar Changelog (Release Notes)

> 🔎 **Persona Líder no Escritório Virtual (`GruppeNexus`):** **Dante Scout (`AGT-007`)** — ao iniciar, acione `npm run agt:status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Geração de Changelog e Release Notes"`; ao concluir, libere via `npm run agt:status -- --liberar-id AGT-007`.

Automatiza a extração e estruturação do histórico de alterações entre versões seguindo o padrão **Keep a Changelog** e as convenções do projeto (`project_docs/convencoes.md`).

---

## Passos de Execução

### Passo 1 — Identificar Versão Alvo e Intervalo Git

0. **Antes** dos comandos Git, acione `AGT-007` (`Dante Scout`) no escritório virtual:
   ```bash
   npm run agt:status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Geração de Changelog e Release Notes" --progresso "Identificando versão alvo e intervalo Git"
   ```
1. Consultar tags existentes e aplicar **regra de sanidade**:
   ```bash
   git describe --tags --abbrev=0
   git tag --sort=-creatordate
   git tag --sort=-v:refname
   git for-each-ref --sort=-creatordate --format='%(refname:short) %(creatordate:short)' refs/tags
   ```
   - Comparar a tag mais recente por **data** (`--sort=-creatordate`) com a mais recente por **ordem semântica** (`--sort=-v:refname`) e conferir se há salto anômalo em relação à penúltima tag por data.
   - Se divergirem ou houver anomalia, **alertar** e confirmar qual tag-base utilizar via seleção de opções (`ask_question` no Antigravity, `AskUserQuestion` no Claude Code ou lista numerada no Cursor) antes de prosseguir.
2. Obter e **sanitizar** a URL do remote antes de montar links de comparação ou releases:
   ```bash
   git remote get-url origin
   ```
   - Remover quaisquer credenciais/tokens embutidos (`https://<usuario>:<token>@host/...` → `https://host/...`, ou SSH `git@host:org/repo.git` → `https://host/org/repo`). **Nunca** gravar senha, token ou App Password nos markdowns.
3. Ler a versão atual de destino em `package.json` (`version`) ou a informada pelo usuário (ex: `1.8.0`).
4. Mapear o intervalo de commits:
   ```bash
   git log <ultima_tag>..HEAD --oneline
   ```
5. **Mapear os arquivos realmente modificados/adicionados no intervalo:**
   ```bash
   git diff <ultima_tag>..HEAD --name-only
   ```

### Passo 2 — Coletar e Validar Modificações (Estrita Fidelidade ao Git)

> ⚠️ **REGRA DE OURO — A FONTE DA VERDADE É O HISTÓRICO GIT:**
> - O changelog e as release notes **DEVEM refletir única e exclusivamente os commits que foram efetivamente mesclados no branch da release (`<ultima_tag>..HEAD`)**.
> - **NUNCA** incluir um recurso (`REC-*`) ou correção (`BUG-*`) apenas porque ele consta com status `✅ Concluído` ou com data recente em `project_docs/checklist_master.md` ou `project_docs/correcoes/registro_correcoes.md`.
> - Recursos e correções desenvolvidos em branches paralelas ou pacotes futuros (`feature/pacote-atualizacoes-*`, etc.) que **ainda não foram mesclados em `HEAD` NÃO FAZEM PARTE DA RELEASE** e devem ser ignorados.

**Checklist obrigatório de validação para cada item:**
1. Listar novos arquivos de recursos implementados adicionados no intervalo da release:
   ```bash
   git diff <ultima_tag>..HEAD --name-only --diff-filter=A -- project_docs/recursos_implementados/
   ```
2. Mapear commits de correções (Bugfixes) no intervalo:
   ```bash
   git log <ultima_tag>..HEAD --grep="BUG-" --oneline
   ```
3. Se um item não tiver commits de código nem novos arquivos em `project_docs/recursos_implementados/` dentro do `git diff <ultima_tag>..HEAD`, ele **NÃO DEVE** constar no changelog.

Classificar as mudanças acumuladas e validadas nas seguintes seções, respeitando a **segregação estrita entre entregas para o usuário final e entregas internas** (`project_docs/convencoes.md` §8.4 e §8.5):

> ⚠️ **REGRA DE ESCOPO DO MODAL DE NOVIDADES (USUÁRIO FINAL):**
> - **Somente** recursos, melhorias e correções que **pertencem ou afetam diretamente o South** e **influenciam diretamente a usabilidade do usuário final** devem ser classificados em `Novos Recursos`, `Modificações e Melhorias` e `Correções de Falhas` (que alimentam automaticamente o Modal de Novidades `WhatsNewModal`), bem como citados em `## 🌟 Destaques desta Versão`.
> - Recursos (`REC-*`), melhorias e correções do **Escritório Virtual (GruppeNexus)**, do **Harness de Agentes** (`.agents/`, skills, scripts, evals, Ralph Loop) ou da **estrutura interna do projeto** **NÃO** devem ir nessas seções nem nos Destaques; devem ser registrados exclusivamente em **`### 🛠️ Harness, Escritório Virtual e Estrutura Interna`**.
> - Caso a release seja 100% interna (sem novidades de usuário final), omitir as 3 seções de usuário final e redigir `## 🌟 Destaques desta Versão` em linguagem neutra de manutenção (ex.: *"Esta versão traz aprimoramentos internos de estabilidade e manutenção contínua do South."*), sem mencionar Harness ou GruppeNexus.

- **🚀 Novos Recursos (`Added`):** Novos módulos, telas, widgets ou novos fluxos **do South com impacto direto no usuário final** (`REC-*` confirmados no diff).
- **🔄 Modificações e Melhorias (`Changed`):** Alterações em comportamentos existentes, melhorias de UI/UX, transições e refatorações **percebidas pelo usuário final** confirmadas no diff.
- **🐛 Correções de Falhas (`Fixed`):** Resolução de bugs **do South que afetam o usuário final** com commits presentes no intervalo (`BUG-*`).
- **🔒 Segurança e Autenticação (`Security`):** Ajustes de autenticação, credenciais, permissões e segurança.
- **🛠️ Harness, Escritório Virtual e Estrutura Interna:** Entregas (`REC-*`, `BUG-*` ou melhorias) do Escritório Virtual (**GruppeNexus**), Harness de Agentes (`.agents/`, skills, scripts, evals, Ralph Loop) e infraestrutura interna do repositório (excluídas do Modal de Novidades).
- **📚 Documentação e Governança (`Documentation`):** Atualizações em `project_docs/`, regras do projeto ou skills.

### Passo 3 — Gerar o Arquivo Individual da Release

Criar o arquivo `project_docs/releases/v<versao>.md` (ex: `project_docs/releases/v1.1.0.md`) com o formato canônico:

```markdown
# Release v<versao> — <Nome ou Destaque Principal>

> **Data de Lançamento:** DD-MM-YYYY  
> **Tag Git:** `v<versao>`  
> **Commit Base:** `<hash_ou_branch>`

---

## 🌟 Destaques desta Versão
<Breve resumo executivo de 2 a 3 frases explicando o valor principal da entrega exclusivamente para o usuário final do South — nunca citar Harness, agentes ou Escritório Virtual GruppeNexus>.

---

## 📋 Detalhamento de Alterações

### 🚀 Novos Recursos
- **<Título do Recurso de Usuário Final> (<ID>):** <Descrição detalhada do que foi entregue e como utilizar>.

### 🔄 Modificações e Melhorias
- **<Melhoria de Usuário Final>:** <Descrição do ajuste realizado>.

### 🐛 Correções de Falhas
- **<Correção de Usuário Final>:** <Descrição do problema corrigido e comportamento esperado>.

### 🔒 Segurança e Integração
- **<Item de Segurança>:** <Descrição>.

### 🛠️ Harness, Escritório Virtual e Estrutura Interna
- **<Melhoria/Recurso Interno> (<ID>):** <Descrição da evolução interna do GruppeNexus, Harness ou estrutura do projeto — excluída do Modal de Novidades>.

---

## 📦 Artefatos de Instalação / Entrega (Builds Gerados)
- **Artefato principal:** `<nome-do-artefato>-<versao>` (conforme plataforma/empacotador do projeto)

---

## 🚀 Como Atualizar
- **Automático / Manual:** Consultar as instruções de atualização ou baixar a release diretamente em `<url-do-repositorio>/releases`.
```

### Passo 4 — Atualizar o `CHANGELOG.md` na Raiz

1. Inserir o bloco da nova versão no topo de `CHANGELOG.md` (imediatamente após o cabeçalho), mantendo a cronologia decrescente.
2. **Atualizar os Links de Comparação no Rodapé:**
   - Adicionar o link de comparação da nova versão no rodapé do `CHANGELOG.md` seguindo o padrão do GitHub:
     ```markdown
     [<versao_nova>]: <url-do-repositorio>/compare/v<versao_anterior>...v<versao_nova>
     ```
   - Para a versão inicial (`1.0.0`), manter o link direto da release (`<url-do-repositorio>/releases/tag/v1.0.0`).

### Passo 5 — Autocura e Validação Completa de Prontidão (release:check)

1. Executar o motor unificado de prontidão do GruppeNexus:
   ```bash
   npm run release:check
   ```
   *(Executa a autocura idempotente de `sync:whats-new`, `sync:status`, `sync:harness`, `sync:links-*`, seguida de auditoria estrita de documentação, testes unitários e linter).*

### Passo 6 — Commit e Push dos Arquivos de Release e Changelog

1. Fazer stage dos arquivos gerados/modificados:
   ```bash
   git add project_docs/releases/v<versao>.md CHANGELOG.md src/renderer/components/WhatsNewModal/releasesData.ts
   ```
2. Executar o commit com mensagem padronizada:
   ```bash
   git commit -m "docs(release): gerar changelog e release notes para v<versao>"
   ```
3. Efetuar o push para o branch atual no repositório remoto:
   ```bash
   git push origin <branch_atual>
   ```

---

### Passo 7 — Apresentar ao Usuário

Exibir o resumo gerado e fornecer o comando pronto para criar a release no GitHub via CLI ou interface web:

```bash
gh release create v<versao> -F project_docs/releases/v<versao>.md --title "v<versao> — <Destaque>"
```

**Obrigatório ao concluir (inclusive em caso de erro ou interrupção):** liberar `AGT-007` (`Dante Scout`) para a área de lazer:
```bash
npm run agt:status -- --liberar-id AGT-007 --mensagem "Geração de changelog concluída por Dante Scout."
```

---

## Exemplo de Uso

> **Comando do Usuário:**
> `/gerar-changelog` — ou — "gerar o changelog da versão 1.5.0"

## Saída Esperada

> ```
> ✅ Changelog gerado para v1.5.0:
>
> - Arquivo criado: `project_docs/releases/v1.5.0.md`
> - `CHANGELOG.md` atualizado (nova entrada no topo)
> - Modal de Novidades sincronizado e auditado: `src/renderer/components/WhatsNewModal/releasesData.ts`
> - Commit realizado: `docs(release): gerar changelog e release notes para v1.5.0`
> - Push efetuado para `release/v1.5.0`
>
> 🚀 Comando para GitHub Release:
> gh release create v1.5.0 -F project_docs/releases/v1.5.0.md --title "v1.5.0 — Painel de Configurações e Filtros Avançados"
> ```
