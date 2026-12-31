---
name: sugerir-versao
description: >
  Analisa o histórico de commits, diffs e recursos implementados desde a
  última tag de release com regra de sanidade (data vs. ordem semântica e
  manifesto), sugere o próximo número SemVer (MAJOR, MINOR ou PATCH) com
  base em project_docs/convencoes.md, conduz confirmação interativa por
  opções (versão, tipo release/hotfix e publicação remota) e cria a branch
  correspondente com guardrails de segurança (sem gerar tag). Acionada
  quando o usuário usa /sugerir-versao ou pergunta qual versão adotar.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/sugerir-versao/SKILL.md — NÃO EDITAR. Edite a fonte e execute: npm run sync:harness -->

# Sugerir Versão (SemVer & Release)

> 🔎 **Persona Líder no Escritório Virtual (`GruppeNexus`):** **Dante Scout (`AGT-007`)** — ao iniciar, acione `npm run agt:status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Análise SemVer e sugestão de versão" --hold-segundos 25`.

Analisa as modificações acumuladas desde a última release e recomenda o próximo número de versão conforme o **Semantic Versioning 2.0.0** (`MAJOR.MINOR.PATCH`) definido em `project_docs/convencoes.md`. Após a análise, conduz confirmação interativa com seleção de opções e, se o usuário aceitar, cria a branch `release/<tag_versao>` ou `hotfix/<tag_versao>` com validações prévias. A criação da tag e o merge final permanecem sob controle do usuário.

---

## Passos de Execução

### Passo 1 — Tags de Referência, Manifesto e Regra de Sanidade

1. **Manifesto de versão (opcional, agnóstico de stack):** se existir `package.json` na raiz com o campo `version`, registrar o valor encontrado. Se o projeto não utilizar `package.json` (ou não mantiver `version` nele), considerar **apenas as tags Git** como fonte de versão.
2. **Consultar tags e branches base do repositório:**
   ```bash
   git tag --sort=-creatordate
   git tag --sort=-v:refname
   git for-each-ref --sort=-creatordate --format='%(refname:short) %(creatordate:short)' refs/tags
   git branch -a
   ```
3. **Detectar convenções automaticamente a partir do repositório:**
   - **Prefixo de tag:** verificar as tags existentes — se utilizarem prefixo `v` (ex.: `v1.5.0`), manter `v<versao>`; se não utilizarem prefixo (ex.: `2.29.2`), manter `<versao>`. Caso não existam tags ainda, assumir prefixo `v` e base `0.0.0` (sugerindo `v1.0.0` ou a versão que o usuário definir).
   - **Branch de desenvolvimento (`<branch_dev>`):** detectar entre `dev`, `develop` ou `desenvolvimento` (preferindo a que existir no repositório).
   - **Branch de produção (`<branch_main>`):** detectar entre `main` ou `master` (preferindo a que existir no repositório).

| Referência | Como obter |
|---|---|
| Mais recente por **data** | Primeira tag de `--sort=-creatordate` |
| Mais recente por **ordem semântica** | Primeira tag de `--sort=-v:refname` |
| Penúltima por **data** | Segunda tag de `--sort=-creatordate` |
| Versão no **manifesto** | Campo `version` de `package.json` (se existir) |

#### Regra de Sanidade (obrigatória)

Antes de sugerir qualquer incremento:

- **Data vs. Ordem semântica:** se a tag mais recente por data **divergir** da mais recente por ordem semântica, **ALERTAR** e não incrementar às cegas. Exibir ambas as tags, suas datas e pedir qual série seguir.
- **Salto anômalo na série:** mesmo quando coincidirem, comparar a última tag por data com a penúltima por data. Se o salto parecer erro de digitação em relação à série vigente (ex.: penúltima `2.29.2` e última `2.92.3`, quando o esperado seria `2.29.3`), **ALERTAR** e não incrementar a tag anômala sem confirmação explícita.
- **Manifesto vs. Tag:** se `package.json` possuir `version` e divergir da última tag de release (desconsiderando o prefixo `v`), **ALERTAR** e informar ambos os valores (ex.: release anterior já bumpada mas sem tag, ou tag criada sem atualizar o manifesto).

Se houver qualquer alerta de sanidade, **omitir uma única "Versão recomendada" oficial** e usar a ferramenta de opções (veja Passo 5) para perguntar qual série/tag-base seguir antes de prosseguir para o Passo 2.

---

### Passo 2 — Mapear Modificações Acumuladas desde a Tag-Base

Utilizar como `<tag_base>` a tag confirmada no Passo 1 (nunca uma tag anômala sem confirmação explícita).

1. Listar os commits desde a tag-base:
   ```bash
   git log <tag_base>..HEAD --oneline
   ```
2. Mapear os arquivos realmente modificados/adicionados no intervalo:
   ```bash
   git diff <tag_base>..HEAD --name-only
   ```
3. Identificar novos arquivos de recursos adicionados na branch atual:
   ```bash
   git diff <tag_base>..HEAD --name-only --diff-filter=A -- project_docs/recursos_implementados/
   ```
4. Consultar, quando relevante para classificar o impacto, `project_docs/checklist_master.md` e `project_docs/correcoes/registro_correcoes.md` apenas para os IDs citados no intervalo.

> ⚠️ **IMPORTANTE:** Considere **apenas** os recursos e correções cujos commits e arquivos estejam no intervalo `<tag_base>..HEAD` da branch atual. Não considere recursos registrados apenas em documentos de planejamento ou branches paralelas ainda não mescladas.

---

### Passo 3 — Classificar o Nível de Incremento (SemVer 2.0.0)

Seguir as regras da **Seção 8 de `project_docs/convencoes.md`**:

| Nível | Critérios de Detecção | Ação no Versionamento |
|---|---|---|
| **MAJOR** | • Quebras de contrato de API ou CLI<br>• Migrações de banco de dados ou formatos de dados não retrocompatíveis<br>• Redesign arquitetural estrutural | Incrementar o primeiro dígito (`X.0.0`) e zerar os demais.<br>*Ex.: `1.2.4` ➔ `2.0.0`* |
| **MINOR** | • Novos recursos funcionais (`REC-*`)<br>• Novas telas, views, módulos ou widgets<br>• Novos campos, opções ou integrações mantendo retrocompatibilidade | Incrementar o segundo dígito (`X.Y.0`) e zerar o patch.<br>*Ex.: `1.0.0` ➔ `1.1.0`* |
| **PATCH** | • Correções de bugs e falhas operacionais (`BUG-*`)<br>• Ajustes finos de CSS, layout, espaçamentos ou texto<br>• Correções de fuso horário, tipagem ou refatorações internas sem novas features | Incrementar o terceiro dígito (`X.Y.Z`).<br>*Ex.: `1.0.0` ➔ `1.0.1`* |

*Nota: Havendo múltiplos tipos de alteração no período, prevalece o incremento de maior hierarquia (`MAJOR` > `MINOR` > `PATCH`).*

---

### Passo 4 — Apresentar Sugestão Estruturada

Formatar a resposta no padrão abaixo (omitir a linha do manifesto se o projeto não possuir `version` em `package.json`):

```markdown
### 🏷️ Sugestão de Versionamento (SemVer)

- **Versão Atual (`package.json`):** `<versao_manifesto>`
- **Tag mais recente por data:** `<tag_data>` (<data>)
- **Tag mais recente por SemVer:** `<tag_semver>`
- **Sanidade:** ✅ coincidem | ⚠️ DIVERGEM — <explicação objetiva>
- **Tag-base de referência:** `<tag_base>`
- **Versão Recomendada:** `<tag_versao_sugerida>`
- **Tipo de Incremento:** **`MAJOR`** | **`MINOR`** | **`PATCH`**

#### 📋 Justificativa das Mudanças:
- 🚀 **Novos Recursos:** <listar recursos REC-* ou novas funcionalidades no intervalo>
- 🐛 **Correções / Ajustes:** <listar correções BUG-* ou melhorias visuais no intervalo>
- ⚠️ **Breaking Changes (se houver):** <listar quebras de compatibilidade>
```

---

### Passo 5 — Confirmação Interativa (Seleção de Opções)

Conduzir as perguntas **uma de cada vez**, aguardando a resposta do usuário. Utilizar obrigatoriamente a ferramenta nativa de seleção de opções da plataforma:

| Plataforma | Como apresentar as opções |
|---|---|
| **Antigravity** | Usar a ferramenta **`ask_question`** (opção recomendada primeiro, prefixada com `(Recomendado)`). |
| **Claude Code** | Usar a ferramenta **`AskUserQuestion`**. |
| **Cursor** | Apresentar lista numerada clara no chat aguardando escolha. |

#### Pergunta 1 — Aceita a versão `<tag_versao_sugerida>`?

| Opção | Ação |
|---|---|
| `(Recomendado) Aceitar <tag_versao_sugerida>` | Seguir para a Pergunta 2 |
| `Usar outra versão` | Solicitar o número, validar formato `X.Y.Z` (aplicando o prefixo do repositório se houver) e garantir que seja maior que `<tag_base>`; seguir para a Pergunta 2 |
| `Apenas consultar (não criar branch agora)` | Exibir o bloco de comandos recomendados (respeitando `<branch_dev>` e o prefixo de tag detectados) e encerrar sem alterar o repositório |

#### Pergunta 2 — Qual o tipo de branch deseja criar?

| Opção | Base | Nome da branch |
|---|---|---|
| `Release (base: <branch_dev>)` | `<branch_dev>` | `release/<tag_versao>` |
| `Hotfix (base: <branch_main>)` | `<branch_main>` | `hotfix/<tag_versao>` |

- Marcar como `(Recomendado)` a opção coerente com o incremento: `MINOR`/`MAJOR` → **Release**; `PATCH` → **Release**, salvo se o usuário indicar correção emergencial em produção (**Hotfix**).
- **Alertas obrigatórios para Hotfix:**
  - Se o usuário escolher **Hotfix** para um incremento `MINOR` ou `MAJOR`, alertar que hotfix deveria ser `PATCH` sobre a tag de `<branch_main>` e pedir confirmação explícita antes de prosseguir.
  - Se os commits analisados no Passo 2 estiverem em `<branch_dev>` (e não em `<branch_main>`), avisar que a branch de hotfix nasce de `<branch_main>` e não incluirá esses commits.

---

### Passo 6 — Validações Prévias e Criação Assistida da Branch

Executar **somente** após as confirmações do Passo 5. Antes de criar qualquer branch, rodar as verificações abaixo. Em caso de falha, **interromper** e informar claramente o motivo e o comando sugerido para o usuário resolver — **nunca** fazer `stash`, `reset`, `clean` ou apagar branches por conta própria.

```bash
git status --porcelain                                    # árvore limpa (saída vazia)
git fetch origin --tags --prune                           # sincroniza refs e tags
git tag -l <tag_versao>                                   # tag ainda não existe (saída vazia)
git branch -a --list '*release/*' '*hotfix/*'             # nenhuma release/hotfix aberta
git rev-list --left-right --count <base>...origin/<base>  # relação local x remota
git flow version                                          # verifica se git flow está disponível
```

| Verificação | Se falhar |
|---|---|
| Árvore suja | Parar; pedir commit ou stash ao usuário |
| Tag `<tag_versao>` já existe | Parar; voltar à Pergunta 1 |
| Já existe `release/*` ou `hotfix/*` aberta (local ou remota) | Parar; listar a branch e perguntar se deseja encerrá-la antes |
| Base local **atrás** do remoto (`0 N`) | Perguntar se pode atualizar com `git checkout <base> && git pull --ff-only`; só seguir após atualizar |
| Base local **à frente** do remoto (`N 0`) | Avisar que há commits locais não publicados na base e perguntar se deseja seguir assim |
| Base local e remota **divergiram** (`N M`) | Parar; orientar o usuário a resolver manualmente |
| Hotfix: última tag em `origin/<branch_main>` diferente de `<tag_base>` | Alertar e pedir confirmação da versão |

#### Criação da branch

- Se `git flow` estiver instalado **e** inicializado no repositório (seção `[gitflow]` em `git config --list`):
  ```bash
  # release
  git flow release start <tag_versao>
  # hotfix
  git flow hotfix start <tag_versao>
  ```
- Caso contrário (fluxo padrão sem `git flow`):
  ```bash
  # release
  git checkout -b release/<tag_versao> <branch_dev>
  # hotfix
  git checkout -b hotfix/<tag_versao> <branch_main>
  ```
- Conferir com `git branch --show-current` que a branch ativa é `release/<tag_versao>` ou `hotfix/<tag_versao>`.

#### Pergunta 3 — Publicar a branch no remoto?

Usar a ferramenta nativa de opções da plataforma (`ask_question` / `AskUserQuestion` / lista numerada):

| Opção | Ação |
|---|---|
| `(Recomendado) Não publicar agora` | Manter branch apenas local |
| `Publicar no remoto` | Executar `git push -u origin <branch>` (ou `git flow release|hotfix publish <tag_versao>` se usar `git flow`) |

#### Encerramento

Exibir o resumo final abaixo (adaptando os itens de `package.json`/`release:check` apenas quando existirem no projeto):

```markdown
### ✅ Branch criada

- **Tipo:** release | hotfix
- **Branch:** `release/<tag_versao>` | `hotfix/<tag_versao>` (base `<base>`)
- **Publicada no remoto:** sim | não

#### Próximos passos (não executados pela skill):
1. Hotfix: aplicar a correção na branch.
2. Se aplicável: `npm version <versao_sem_prefixo> --no-git-tag-version` e `npm run release:check`.
3. Validar: `npm run lint`, `npm test` e `npm run build`.
4. Executar `/gerar-changelog` para atualizar `CHANGELOG.md` e `project_docs/releases/<tag_versao>.md`.
5. Finalizar a branch, gerar a tag `<tag_versao>` e publicar no remoto quando homologado.
```

---

## Exemplo de Uso

> **Comando do Usuário:**
> `/sugerir-versao` — ou — "qual versão devo usar para essa release?"

## Saída Esperada (Fluxo Normal)

> ```
> ### 🏷️ Sugestão de Versionamento (SemVer)
>
> - **Versão Atual (`package.json`):** `1.5.0`
> - **Tag mais recente por data:** `v1.5.0` (20-12-2026)
> - **Tag mais recente por SemVer:** `v1.5.0`
> - **Sanidade:** ✅ coincidem (e batem com `package.json`)
> - **Tag-base de referência:** `v1.5.0`
> - **Versão Recomendada:** `v1.6.0`
> - **Tipo de Incremento:** **MINOR**
>
> #### 📋 Justificativa das Mudanças:
> - 🚀 **Novos Recursos:** REC-055 (Widget de Timer), REC-057 (Filtro de OS)
> - 🐛 **Correções / Ajustes:** BUG-012 (cálculo de horas extras)
> ```
>
> Em seguida, via seleção de opções (`ask_question` / `AskUserQuestion` / lista numerada):
> 1. **Aceita a versão `v1.6.0`?** → `(Recomendado) Aceitar v1.6.0` / `Usar outra versão` / `Apenas consultar`
> 2. **Tipo de branch?** → `(Recomendado) Release (base: dev)` / `Hotfix (base: main)`
> 3. *(Após validações e criação da branch)* **Publicar no remoto?** → `(Recomendado) Não publicar agora` / `Publicar no remoto`

## Saída Esperada (Sanidade com Alerta)

> ```
> ### 🏷️ Sugestão de Versionamento (SemVer)
>
> - **Tag mais recente por data:** `v2.92.3` (28-12-2026)
> - **Tag mais recente por SemVer:** `v2.92.3`
> - **Sanidade:** ⚠️ possível anomalia — penúltima por data `v2.29.2`; salto para `v2.92.3` sugere digitação de `v2.29.3`
> - **Tag-base de referência:** a confirmar (`v2.29.x` vs. `v2.92.x`)
> ```
>
> Pergunta via seleção de opções qual série seguir antes de calcular a versão recomendada.
