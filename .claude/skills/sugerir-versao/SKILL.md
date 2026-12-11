---
name: sugerir-versao
description: >
  Analisa o histórico de commits, diffs e recursos implementados desde a
  última release/tag e sugere o próximo número de versão SemVer (MAJOR,
  MINOR ou PATCH) com base nas convenções do projeto (convencoes.md),
  incluindo justificativa e comandos prontos para criação de release.
  Acionada quando o usuário usa o comando /sugerir-versao ou pergunta qual
  versão adotar.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/sugerir-versao/SKILL.md — NÃO EDITAR. Edite a fonte e execute: node .agents/bin/nexus.mjs sync -->

# Sugerir Versão (SemVer & Release)

> 🔎 **Persona Líder no Escritório Virtual (`GruppeNexus`):** **Dante Scout (`AGT-007`)** — ao iniciar, acione `node .agents/bin/nexus.mjs status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Análise SemVer e sugestão de versão" --hold-segundos 25`.

Analisa as modificações acumuladas desde a última release e recomenda o próximo número de versão conforme o **Semantic Versioning 2.0.0** (`MAJOR.MINOR.PATCH`) definido em `project_docs/convencoes.md`.

---

## Passos de Execução

Execute os passos abaixo para calcular e sugerir a versão adequada:

### Passo 1 — Inspecionar Versão Atual e Última Tag

1. Ler a versão definida no arquivo `package.json` (`version`).
2. Consultar a última tag de release Git:
   ```bash
   git describe --tags --abbrev=0
   ```
   *(Caso não existam tags, considerar `v1.0.0` como base).*

### Passo 2 — Mapear Modificações Acumuladas no Git

1. Listar os commits desde a última tag:
   ```bash
   git log <ultima_tag>..HEAD --oneline
   ```
2. **Mapear os arquivos realmente modificados/adicionados no intervalo:**
   ```bash
   git diff <ultima_tag>..HEAD --name-only
   ```
3. Identificar novos arquivos de recursos adicionados no branch atual:
   ```bash
   git diff <ultima_tag>..HEAD --name-only --diff-filter=A -- project_docs/recursos_implementados/
   ```

> ⚠️ **IMPORTANTE:** Considere **apenas** os recursos e correções cujos commits e arquivos estejam no intervalo `<ultima_tag>..HEAD` da branch atual. Não considere recursos registrados apenas em documentos de planejamento ou branches paralelas de pacotes futuros ainda não mescladas.

### Passo 3 — Classificar o Nível de Incremento

Seguir as regras da **Seção 8 de `project_docs/convencoes.md`**:

| Nível | Critérios de Detecção | Ação no Versionamento |
|---|---|---|
| **MAJOR** | • Quebras de contrato de API com o portal<br>• Migrações de banco de dados não retrocompatíveis<br>• Redesign arquitetural estrutural | Incrementar o primeiro dígito (`X.0.0`) e zerar os demais.<br>*Ex: `1.2.4` ➔ `2.0.0`* |
| **MINOR** | • Novos recursos funcionais (`REC-*`)<br>• Novas telas, views ou widgets<br>• Novos campos no formulário ou integrações de API mantendo retrocompatibilidade | Incrementar o segundo dígito (`X.Y.0`) e zerar o patch.<br>*Ex: `1.0.0` ➔ `1.1.0`* |
| **PATCH** | • Correções de bugs e falhas operacionais<br>• Ajustes finos de CSS, layout, espaçamentos ou cores<br>• Correções de fuso horário ou tipagem sem novas features | Incrementar o terceiro dígito (`X.Y.Z`).<br>*Ex: `1.0.0` ➔ `1.0.1`* |

*Nota: Havendo múltiplos tipos de alteração no período, prevalece o incremento de maior hierarquia (MAJOR > MINOR > PATCH).*

### Passo 4 — Apresentar Sugestão Estruturada

Formatar a resposta no padrão abaixo:

```markdown
### 🏷️ Sugestão de Versionamento (SemVer)

- **Versão Atual (`package.json`):** `<versao_atual>`
- **Última Tag de Release:** `<tag_anterior>`
- **Versão Recomendada:** `<versao_sugerida>`
- **Tipo de Incremento:** **`MAJOR`** | **`MINOR`** | **`PATCH`**

#### 📋 Justificativa das Mudanças:
- 🚀 **Novos Recursos:** <listar recursos REC-* ou novas funcionalidades>
- 🐛 **Correções / Ajustes:** <listar correções de bugs ou melhorias visuais>
- ⚠️ **Breaking Changes (se houver):** <listar quebras de compatibilidade>

#### 🛠️ Comandos Recomendados para a Release:
```bash
git checkout develop
git checkout -b release/v<versao_sugerida>
npm version <patch|minor|major> --no-git-tag-version
npm run release:check
npm run build
```
```

---

## Exemplo de Uso

> **Comando do Usuário:**
> `/sugerir-versao` — ou — "qual versão devo usar para essa release?"

## Saída Esperada

> ```
> ### 🏷️ Sugestão de Versionamento (SemVer)
>
> - **Versão Atual (`package.json`):** `1.4.2`
> - **Última Tag de Release:** `v1.4.2`
> - **Versão Recomendada:** `1.5.0`
> - **Tipo de Incremento:** **MINOR**
>
> #### 📋 Justificativa das Mudanças:
> - 🚀 **Novos Recursos:** REC-055 (Widget de Timer), REC-057 (Filtro de OS por Técnico)
> - 🐛 **Correções:** BUG-012 (cálculo de horas extras)
>
> #### 🛠️ Comandos Recomendados:
> git checkout develop
> git checkout -b release/v1.5.0
> npm version minor --no-git-tag-version
> npm run build && npm run lint
> ```
