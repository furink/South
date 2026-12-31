---
name: auditar-releases
description: >
  Audita tags Git contra CHANGELOG.md e project_docs/releases/, identifica
  arquivos ausentes ou stubs vazios, preenche lacunas no padrão de
  gerar-changelog e atualiza a seção [Unreleased]. Acionada via
  /auditar-releases ou quando o usuário pede auditoria de releases, tags sem
  changelog ou backfill de notas de versão.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/auditar-releases/SKILL.md — NÃO EDITAR. Edite a fonte e execute: npm run sync:harness -->

# Auditar Releases

Compara **tags Git** com os artefatos no padrão **Keep a Changelog** (`CHANGELOG.md` e `project_docs/releases/`) e preenche lacunas a partir de uma baseline, sem reconstruir o histórico anterior à adoção do registro de releases.

| Aspecto | `auditar-releases` (esta skill) | `gerar-changelog` | `auditoria-docs` |
|---|---|---|---|
| Momento | Várias tags já publicadas com documentação atrasada | **Uma** release específica (tag / branch atual) | Integridade cruzada de `project_docs/` |
| Saída | Relatório + `CHANGELOG.md` + `project_docs/releases/*.md` | Mesmos artefatos para uma versão | Relatório de inconsistências (correção só com confirmação) |

> 🔎 **Persona Líder no Escritório Virtual (`GruppeNexus`):** **Dante Scout (`AGT-007`)** — ao iniciar, acione `npm run agt:status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Auditoria e backfill de releases"`; ao concluir (inclusive em caso de cancelamento ou erro), libere via `npm run agt:status -- --liberar-id AGT-007`.

Para cada versão a preencher, seguir o **template e as regras de categorização/escopo** da skill `gerar-changelog` (incluindo segregação entre entregas de usuário final e entregas internas). Não duplicar o template aqui.

**Regras de segurança:** esta skill **não** executa `git add`, `git commit`, `git push` nem cria tags ou releases no provedor remoto.

---

## Passos de Execução

### Passo 1 — Inventário e Sanidade

1. Acionar `AGT-007` no escritório virtual:
   ```bash
   npm run agt:status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Auditoria e backfill de releases" --progresso "Coletando inventário de tags e notas"
   ```
2. Coletar tags, datas e arquivos existentes:
   ```bash
   git for-each-ref --sort=-creatordate --format='%(refname:short) %(creatordate:short) %(objectname:short) %(subject)' refs/tags
   git tag --sort=-v:refname
   git describe --tags --abbrev=0
   ```
   Listar os arquivos presentes em `project_docs/releases/` e ler `CHANGELOG.md`.
3. **Detectar convenção de prefixo:** verificar se as tags existentes utilizam prefixo `v` (`v1.5.0`) ou não (`2.29.3`) e manter a mesma convenção em nomes de arquivo (`project_docs/releases/<tag>.md`) e headings.
4. **Obter e sanitizar a URL do remote:**
   ```bash
   git remote get-url origin
   ```
   - Remover quaisquer credenciais/tokens embutidos (`https://<usuario>:<token>@host/...` → `https://host/...`, ou converter SSH `git@host:org/repo.git` para `https://host/org/repo`).
   - Detectar o provedor (`github.com` ou `bitbucket.org`) para formatar links de comparação corretamente. **Nunca** gravar senha, token ou App Password nos arquivos Markdown.
5. **Regra de Sanidade de Tags:** comparar a tag mais recente por **data** (`--sort=-creatordate`) com a mais recente por **ordem semântica** (`--sort=-v:refname`) e verificar se há salto anômalo em relação à penúltima tag por data. Se houver divergência ou anomalia, **alertar** no relatório e não incrementar séries anômalas (continuar auditando normalmente apenas as tags que de fato existem).

---

### Passo 2 — Definir Baseline (não reconstruir o passado)

O `CHANGELOG.md` não deve reconstruir tags anteriores à primeira versão documentada no repositório. Determinar a baseline nesta ordem:

1. Primeira entrada ou nota de histórico presente no `CHANGELOG.md` (ex.: *"releases anteriores a `<tag>`"* — incluir `<tag>`).
2. Senão, o arquivo `*.md` mais antigo em `project_docs/releases/` (ignorar `.gitkeep`).
3. Senão, a primeira tag após a adoção de `project_docs/` ou `CHANGELOG.md` no histórico Git.
4. Se a baseline permanecer ambígua, **parar** e perguntar ao usuário via seleção de opções (`ask_question` no Antigravity, `AskUserQuestion` no Claude Code, lista numerada no Cursor) qual tag deve servir de baseline.

Tags **anteriores** à baseline devem ser listadas no relatório como **puladas** (seu histórico permanece nas tags Git).

---

### Passo 3 — Identificar Lacunas

Para cada tag **na baseline ou posterior**, em ordem cronológica de criação (`creatordate`):

| Artefato | Considerado em lacuna quando |
|---|---|
| `project_docs/releases/<tag>.md` | Arquivo ausente, vazio/whitespace ou stub contendo apenas placeholders sem detalhamento real |
| Entrada no `CHANGELOG.md` | Sem heading `## [<versao>]`, ou com todas as seções (`Added`, `Changed`, `Fixed`, etc.) vazias |

- **Arquivos já substanciais:** **não** sobrescrever. Caso o usuário peça regeneração explícita de uma nota já preenchida, confirmar antes via seleção de opções (`ask_question` / `AskUserQuestion` / lista numerada).
- **Commits após a última tag (`<ultima_tag>..HEAD`):** consolidar na seção `## [Unreleased]` do `CHANGELOG.md`. Não criar arquivo em `project_docs/releases/` para versão sem tag.
- **Intervalo de cada tag:**
  ```bash
  git log <tag_anterior>..<tag> --format='%h %ad %s' --date=short --no-merges
  git diff <tag_anterior>..<tag> --name-only --diff-filter=A -- project_docs/recursos_implementados/
  ```
  - `<tag_anterior>` é a tag imediatamente anterior por **data de criação** (não pular hotfix ou release intercalada).
  - Cruzar IDs `REC-*` e `BUG-*` encontrados no diff/log com `project_docs/checklist_master.md`, `project_docs/recursos_implementados/` e `project_docs/correcoes/registro_correcoes.md`. **Nunca** inventar recurso ausente do diff/log.
  - Seguir estritamente as regras de categorização e segregação (usuário final vs. interno) definidas em `gerar-changelog`.
  - **Datas:** usar `DD-MM-YYYY` no corpo do arquivo individual (`project_docs/releases/<tag>.md`) e `YYYY-MM-DD` no heading do `CHANGELOG.md`.

---

### Passo 4 — Preencher Lacunas

1. Criar ou atualizar os arquivos de `project_docs/releases/<tag>.md` faltantes/stubs seguindo o modelo da skill `gerar-changelog`.
2. Atualizar `CHANGELOG.md` mantendo cronologia **decrescente** (mais recente no topo) e preservando eventual nota de histórico de versões anteriores à baseline.
3. Gerar links de comparação sanitizados no rodapé conforme o provedor detectado:
   - **GitHub:** `[<versao_nova>]: https://github.com/<org>/<repo>/compare/<tag_anterior>...<tag_nova>`
   - **Bitbucket:** `[<versao_nova>]: https://bitbucket.org/<workspace>/<repo>/branches/compare/<tag_nova>%0D<tag_anterior>`
4. Omitir categorias vazias.

---

### Passo 5 — Relatório e Encerramento (não commitar)

1. Exibir relatório consolidado no formato abaixo:

```markdown
### 🔍 Auditoria de Releases

- **Data:** DD-MM-YYYY
- **Baseline:** `<tag_baseline>` (tags anteriores permanecem apenas no Git)
- **Sanidade de tags:** ✅ coincidem | ⚠️ DIVERGEM — <detalhe>

| Tag | Data | `releases/*.md` | `CHANGELOG.md` | Ação |
|---|---|---|---|---|
| `<tag>` | DD-MM-YYYY | ausente / stub / ok | ausente / ok | criado / atualizado / mantido |

**Puladas (anteriores à baseline):** <lista ou "nenhuma">

**Arquivos modificados/criados:**
- `project_docs/releases/...`
- `CHANGELOG.md`

**`[Unreleased]`:** <resumo ou "sem commits pendentes">

> Commit não realizado. Para versionar as alterações, utilize `/commit-completo`.
```

2. Liberar `AGT-007` no escritório virtual:
   ```bash
   npm run agt:status -- --liberar-id AGT-007 --mensagem "Auditoria de releases concluída por Dante Scout."
   ```

---

## Exemplo de Uso

> **Comando do Usuário:**
> `/auditar-releases` — ou — "as últimas tags estão sem release notes em project_docs/releases/"
