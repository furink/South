---
name: auditoria-docs
description: >
  Executa auditoria cruzada de integridade da documentação do projeto,
  verificando consistência entre checklist_master, especificacao_geral_sistema,
  glossario, registro_ideias, novos_recursos, recursos_implementados,
  registro_correcoes, .alerta.yaml e releasesData (Modal de Novidades).
  Reporta inconsistências categorizadas com links para os arquivos afetados.
  Acionada quando o usuário usa o comando /auditoria-docs ou pede para verificar
  a integridade/consistência da documentação.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/auditoria-docs/SKILL.md — NÃO EDITAR. Edite a fonte e execute: node .agents/bin/nexus.mjs sync -->

# Skill: Auditoria de Integridade da Documentação

Executa verificação cruzada automatizada entre todos os artefatos de documentação do projeto, identificando inconsistências, lacunas e candidatos a limpeza.

## Quando Utilizar

- Quando o usuário executar `/auditoria-docs` ou pedir para verificar a integridade dos documentos.
- Antes de gerar um changelog ou release notes (como passo de validação).
- Periodicamente, como rotina de saúde da documentação.

---

## Passos de Execução

### Passo 1 — Carregar Artefatos

Ler os seguintes arquivos e diretórios:

| Artefato | Caminho |
|---|---|
| Checklist Master | `project_docs/checklist_master.md` |
| Especificação Geral | `project_docs/especificacao_geral_sistema.md` |
| Glossário | `project_docs/glossario.md` |
| Registro de Ideias | `project_docs/novas_ideias/registro_ideias.md` |
| Arquivo de Ideias (histórico) | `project_docs/novas_ideias/arquivo/` (listar arquivos `.md`) |
| Diretórios de Novos Recursos | `project_docs/novos_recursos/` (listar subdiretórios) |
| Recursos Implementados | `project_docs/recursos_implementados/` (listar arquivos `.md`) |
| Registro de Correções | `project_docs/correcoes/registro_correcoes.md` |
| Alerta de Branch | `.alerta.yaml` |
| Versão do Sistema | `package.json` |
| Modal de Novidades | `src/renderer/components/WhatsNewModal/releasesData.ts` |
| Planos Ativos | `project_docs/planos/` (listar arquivos `.md`) |
| Harness de Agentes | `.agents/` (fonte) e derivados `CLAUDE.md`, `AGENTS.md`, `.claude/skills/`, `.cursor/rules/` |

---

### Passo 2 — Executar Verificações

A auditoria de integridade da documentação é executada de forma 100% automatizada e determinística através do comando unificado:

```bash
npm run audit:docs
```

O comando executa programaticamente as 14 verificações abaixo (implementadas em `scripts/audit_docs.mjs` e módulos em `scripts/lib/`), retornando código de saída `0` se aprovado e `1` caso haja inconsistências impeditivas:

#### V1: Checklist ↔ Especificação Geral

- Todo item no `checklist_master.md` com status `✅ Concluído`, `🔄 Em Andamento` ou `🧪 Em Testes` deve ter entrada correspondente na `especificacao_geral_sistema.md` (seção 8.1 para concluídos, seção 8.2 para em desenvolvimento ou em testes).
- Todo recurso descrito na especificação geral (seções 8.1 e 8.2) deve ter entrada no checklist.

#### V2: Recursos ↔ Diretórios e Ideias de Origem

O pareamento entre recurso, diretório e arquivo é feito **pelo número** `REC-XXX` (o `<xxx>` de 3 dígitos), nunca pelo nome. A relação entre ideia e recurso não é 1:1: um recurso pode agregar várias ideias e alguns recursos não têm ideia de origem.

- Todo `REC-XXX` do `checklist_master.md` **fora** da seção `Recursos — Cancelados / Abandonados` deve ter diretório `project_docs/novos_recursos/rec_<xxx>_*/` e/ou arquivo `project_docs/recursos_implementados/rec_<xxx>_*.md` com o mesmo número.
- Todo diretório em `novos_recursos/` (fora de `_backup/`) deve seguir o padrão `rec_<xxx>_<nome_recurso>/` e ter `REC-XXX` de mesmo número no checklist.
- A(s) ideia(s) de origem vêm do campo `ideia` (lista de `IDEIA-XXX`) do frontmatter da `especificacao.md`; cada ideia listada deve existir no `registro_ideias.md` com status `🚀 Promovida`.
- Recursos sem ideia de origem (MVP, ajustes estruturais) são aceitos quando a especificação declara `ideia: []`; a ausência do campo `ideia` é sinalizada (erro na V11).
- Todo recurso `❌` do checklist (seção `Recursos — Cancelados / Abandonados`) deve ter o diretório em `project_docs/novos_recursos/_backup/rec_<xxx>_*/` e a ideia de origem com status `❌ Descartada`.

#### V3: Recursos em Desenvolvimento ↔ Implementados

- `novos_recursos/` guarda os diretórios de **todos** os recursos, inclusive os concluídos; o status vem do checklist. Todo diretório em `novos_recursos/` sem arquivo correspondente em `recursos_implementados/` deve ter o `REC-XXX` de mesmo número na seção `Recursos — Em Desenvolvimento` (`🔄` ou `🧪`); caso contrário, sinalizar como "recurso sem registro final". Diretório com arquivo implementado e `REC-XXX` `✅` está correto e não é sinalizado.
- Todo arquivo em `recursos_implementados/` deve seguir o padrão `rec_<xxx>_<nome_recurso>.md`, ter `REC-XXX` de mesmo número com status `✅` na seção `Recursos — Implementados` do checklist e entrada na seção 8.1 da `especificacao_geral_sistema.md`.
- A(s) ideia(s) do campo `ideia` do frontmatter do arquivo implementado devem ter status `🚀 Promovida` no `registro_ideias.md` (não existe status "Implementada" para ideias; a ideia permanece `🚀 Promovida` após a conclusão).
- Sinalizar como alerta quando o diretório de `novos_recursos/` e o arquivo de `recursos_implementados/` do mesmo número tiverem nomes (sufixo após `rec_<xxx>_`) divergentes.

#### V4: Glossário — Termos Órfãos (Candidatos a Obsolescência)

- Extrair todos os termos/siglas do `glossario.md`.
- Para cada termo, buscar ocorrências nos demais documentos de `project_docs/` (exceto o próprio glossário e os registros históricos em `project_docs/historico_harness/`).
- Termos sem nenhuma ocorrência são sinalizados como **candidatos a `[OBSOLETO]`**.

#### V5: Glossário — Termos Faltantes

- Varrer os documentos de `project_docs/` (exceto os registros históricos em `project_docs/historico_harness/`) buscando padrões de siglas (sequências de 2+ letras maiúsculas, ex: `API`, `JWT`, `SOP`, `SSO`), **desconsiderando o conteúdo de blocos de código** (trechos entre cercas ```).
- Comparar com as entradas do `glossario.md`.
- Ignorar **somente** as siglas da lista **Siglas dispensadas** mantida no próprio `glossario.md`; nenhuma outra sigla é descartada por julgamento do agente.
- Siglas encontradas nos documentos mas ausentes no glossário (e fora da lista de dispensadas) são sinalizadas como **termos faltantes**.

#### V6: Bugs ↔ Checklist

- Todo `BUG-XXX` registrado em `registro_correcoes.md` deve ter entrada correspondente no `checklist_master.md`.
- Todo bug no checklist deve existir no registro de correções.

#### V7: `.alerta.yaml` — IDs Válidos e Sincronização de Status
 
- Toda `IDEIA-XXX` listada sob qualquer branch no mapa `branches` do `.alerta.yaml` deve existir no `registro_ideias.md`.
- Ideias no `.alerta.yaml` que já foram promovidas (status `🚀`) são sinalizadas como **pendentes de remoção** do arquivo de alerta.
- **Sincronização de `📋 Planejada`:**
  - Toda ideia listada no `.alerta.yaml` deve ter status `📋 Planejada` no `registro_ideias.md`. Se estiver como `💡 Nova`, sinalizar como **divergência de sincronização** (status não atualizado).
  - Toda ideia com status `📋 Planejada` no `registro_ideias.md` deve constar no `.alerta.yaml`. Caso contrário, sinalizar como **status órfão** (planejada sem alocação de branch).

#### V8: Modal de Novidades (releasesData.ts) ↔ Versão Atual (package.json)

- Executar a auditoria automatizada do script:
  ```bash
  node scripts/sync_whats_new.mjs --check
  ```
- Validar se a constante `VERSAO_ATUAL` e o primeiro elemento de `RELEASES_DATA` coincidem com a versão real do `package.json`.
- Validar ordenação SemVer decrescente e preenchimento dos campos obrigatórios da release.

#### V9: Harness Multiplataforma (`.agents/` ↔ Claude Code / Cursor)

- Executar a auditoria automatizada do script:
  ```bash
  node scripts/sync_harness.mjs --check
  ```
- Sinalizar arquivos gerados `novo`, `alterado` ou `órfão` (derivados desatualizados em relação a `.agents/`).
- Sinalizar skills cujo diretório ou `name:` não esteja em `kebab-case` ou divirja entre si (o script falha com a mensagem do erro).

#### V10: Colisões de Identificadores

- **REC:** nenhum número `REC-XXX` pode estar associado a dois recursos distintos — dois diretórios `novos_recursos/rec_<xxx>_*/` (incluindo `_backup/`), dois arquivos `recursos_implementados/rec_<xxx>_*.md` com nomes de recursos diferentes, ou duas linhas do checklist com títulos diferentes.
- **IDEIA:** nenhum número `IDEIA-XXX` pode estar associado a duas ideias distintas; nenhum cabeçalho `### IDEIA-XXX` pode se repetir no `registro_ideias.md`; nenhum ID pode se repetir na tabela do roadmap. Para a correspondência entre o título do roadmap e o do cabeçalho detalhado do mesmo ID:
  - Normalizar caixa (minúsculas), acentuação (remover diacríticos) e pontuação/espaçamento.
  - Alertar apenas quando as palavras-chave do título do roadmap **não** constituírem prefixo ou subconjunto das palavras do cabeçalho detalhado.
  - Variações decorrentes de acréscimo de contexto em parênteses no cabeçalho ou equivalências textuais consagradas não configuram alerta. A tabela de equivalências é versionada em `scripts/data/equivalencias_ideias.json` (lida automaticamente pelo script de auditoria):

| Padrão / Termo no Roadmap | Equivalente Tolerado no Cabeçalho | Contexto / Aplicação |
|---|---|---|
| `OS` | `Ordem de Serviço` | Expansão de sigla canônica |
| `default` | `padrão` / `valor padrão` | Tradução de termo técnico |
| `&` | `e` | Conjunção aditiva alternativa |
| `horas` / `HH:mm` | `formato HH:mm na Pré-OS` | Especificação de formato e tela |
| `Desktop Only` | `Anotações Locais no Desktop` | Tradução e especificação de escopo |
| `Perfil` | `Perfil de Usuário` | Qualificação de entidade |
| `na Promoção a OS` | `no Momento da Promoção` | Variação de regência/redação do momento de promoção |

- **RF:** nenhum `RF-XXX` pode estar associado a dois recursos distintos. Inclui o caso de um `RF-XXX` listado no campo `rf` do frontmatter de arquivo de `recursos_implementados/` (ou da `especificacao.md` de `novos_recursos/`) de um recurso diferente daquele a que a `especificacao_geral_sistema.md` o atribui.
- Renumerações já registradas na seção 4.1 do `project_docs/convencoes.md` explicam citações antigas em registros históricos (`CHANGELOG.md`, `project_docs/releases/`, histórico de versões da especificação) e não são sinalizadas.

#### V11: Metadados (frontmatter) dos Arquivos de Recurso

- Executar as verificações automatizadas:
  ```bash
  npm run audit:frontmatter
  npm run sync:status -- --check
  ```
- `audit:frontmatter` valida o frontmatter de `especificacao.md`, `plano_desenvolvimento.md`, `testes.md` e `recursos_implementados/rec_*.md` (esquema da seção 2.1 do `convencoes.md`: campos obrigatórios, tipos, datas, `tipo` × nome do arquivo, `ideia` existente e promovida, `rec` × diretório, coerência com o checklist) e a existência dos documentos listados no `INDEX.md` e em `paineis/`.
- `sync:status -- --check` sinaliza especificações cujo `status` diverge do checklist (fonte única do status).
- Reproduzir no relatório a tabela `arquivo | regra | detalhe` e as divergências de status. Erros tornam a verificação reprovada; alertas são listados.

#### V12: Colocação e Sincronização de Seções de Ideias

- Executada programaticamente via `scripts/sync_ideias.mjs --check` (integrada ao `npm run audit:docs`).
- Valida que as seções detalhadas de ideias terminais (ideias promovidas com implementação concluída no checklist ou descartadas) residem exclusivamente nos arquivos particionados da pasta `project_docs/novas_ideias/arquivo/ideias_XXX_a_YYY.md` (faixas de 25 IDs).
- Valida que as seções detalhadas de ideias ativas (💡 Nova, 📋 Planejada, 🔍 Em Análise, ⏸️ Adiada) residem exclusivamente no arquivo principal `project_docs/novas_ideias/registro_ideias.md`.
- Sinaliza como erro qualquer divergência de alocação de seção, recomendando a execução de `npm run sync:ideias -- --write`.

#### V13: Colocação e Sincronização de Seções de Correções

- Executada programaticamente via `scripts/sync_correcoes.mjs --check` (integrada ao `npm run audit:docs`).
- Valida que as seções detalhadas de defeitos corrigidos (`✅ Corrigido`) ou descartados (`❌ Inválido`) residem exclusivamente nos arquivos particionados da pasta `project_docs/correcoes/arquivo/bugs_XXX_a_YYY.md` (faixas de 25 IDs).
- Valida que as seções detalhadas de defeitos ativos (`🐛 Aberto`, `🔄 Em Correção`) residem exclusivamente no arquivo principal `project_docs/correcoes/registro_correcoes.md`.
- Sinaliza como erro qualquer divergência de alocação de seção, recomendando a execução de `npm run sync:correcoes -- --write`.

#### V14: Integridade de Links Internos (Broken Links)

- Executada programaticamente via `scripts/audit_links.mjs --check` (integrada ao `npm run audit:docs`).
- Valida recursivamente todos os links Markdown (`[texto](caminho)`) em arquivos `.md` sob `project_docs/`, ignorando blocos de código e links externos (`http://`, `https://`, etc.).
- Valida que todos os destinos locais apontam para arquivos existentes no disco.
- Valida que âncoras (`#secao`) correspondem a cabeçalhos ou identificadores válidos no documento de destino.
- Sinaliza links quebrados como erro impeditivo (`❌`) e âncoras não encontradas como alerta (`⚠️`).

---

### Passo 3 — Gerar Relatório

Formatar o resultado no formato abaixo, agrupando por categoria de verificação:

```markdown
### 🔍 Relatório de Auditoria da Documentação

**Data da auditoria:** DD-MM-YYYY
**Artefatos verificados:** X arquivos

---

#### ✅ Verificações sem inconsistências:
- V1: Checklist ↔ Especificação Geral
- V6: Bugs ↔ Checklist
- V8: Modal de Novidades ↔ Versão do Sistema

#### ⚠️ Inconsistências encontradas:

##### V2: Recursos ↔ Diretórios e Ideias de Origem
| Tipo | ID/Nome | Problema | Arquivo |
|---|---|---|---|
| Recurso sem diretório | REC-032 | Fora de `Recursos — Cancelados / Abandonados`, sem diretório em `novos_recursos/` nem arquivo em `recursos_implementados/` | `checklist_master.md` |

##### V4: Glossário — Termos Órfãos
| Termo | Última ocorrência conhecida | Recomendação |
|---|---|---|
| `DTO` | Nenhuma | Marcar como `[OBSOLETO]` |

##### V5: Glossário — Termos Faltantes
| Sigla | Documento onde aparece | Recomendação |
|---|---|---|
| `YAML` | `convencoes.md` | Adicionar ao glossário |

##### V7: `.alerta.yaml` — IDs Inválidos
| ID | Problema |
|---|---|
| IDEIA-999 | Não existe no `registro_ideias.md` |

##### V8: Modal de Novidades — Descompasso de Versão
| Versão Instalada | VERSAO_ATUAL | Topo do Histórico | Problema | Ação Recomendada |
|---|---|---|---|---|
| `1.20.0` | `1.20.0` | `1.19.0` | Versão atual ausente no histórico | `node scripts/sync_whats_new.mjs --sync` |

##### V9: Harness Multiplataforma — Derivados Dessincronizados
| Arquivo | Situação | Ação Recomendada |
|---|---|---|
| `.claude/skills/status-contexto/SKILL.md` | alterado | `node .agents/bin/nexus.mjs sync` |

##### V10: Colisões de Identificadores
| Identificador | Ocorrência 1 | Ocorrência 2 | Arquivos |
|---|---|---|---|
| RF-999 | REC-998 (especificação geral) | REC-999 (arquivo implementado) | `especificacao_geral_sistema.md`, `recursos_implementados/rec_999_*.md` |

##### V11: Metadados (frontmatter) dos Arquivos de Recurso
| Arquivo | Regra | Detalhe |
|---|---|---|
| `novos_recursos/rec_999_*/especificacao.md` | Status × checklist | `status: em_andamento`, checklist ✅ — executar `npm run sync:status` |

---

#### 📊 Resumo:
- **Total de verificações:** 11
- **Sem inconsistências:** X
- **Com inconsistências:** Y
- **Itens para ação:** Z
```

---

### Passo 4 — Ações Corretivas (Opcional)

Após apresentar o relatório, perguntar ao usuário se deseja que o agente corrija automaticamente as inconsistências encontradas. Ações corretivas possíveis:

- **V4 (Termos órfãos):** Marcar automaticamente com `[OBSOLETO]` no glossário.
- **V5 (Termos faltantes):** Criar entradas no glossário com descrição genérica para revisão do usuário.
- **V7 (IDs inválidos no `.alerta.yaml`):** Remover IDs inexistentes do arquivo.
- **V8 (Modal de Novidades desatualizado):** Executar `node scripts/sync_whats_new.mjs --sync`.
- **V9 (Harness dessincronizado):** Executar `node .agents/bin/nexus.mjs sync`.
- **V11 (status divergente):** Executar `npm run sync:status`. Demais erros de frontmatter exigem correção manual com confirmação do usuário.

**Ações que NÃO devem ser automáticas** (requerem decisão do usuário):
- V1 (Checklist ↔ Especificação) — pode envolver criação de conteúdo técnico.
- V2 (Recursos ↔ Diretórios e Ideias de Origem) — pode envolver promoção, despromoção ou cancelamento.
- V6 (Bugs ↔ Checklist) — pode envolver avaliação de severidade.
- V10 (Colisões de identificadores) — exige renumeração com registro permanente na seção 4.1 do `convencoes.md`.

---

## Regras Gerais

- **Não modificar nenhum arquivo** durante a auditoria sem confirmação do usuário.
- **Exceções em V5:** somente a lista **Siglas dispensadas** do `glossario.md` e o conteúdo de blocos de código. Para dispensar uma nova sigla, ela deve ser incluída nessa lista, não ignorada na auditoria.
- **Diretório `_backup/`:** o diretório `project_docs/novos_recursos/_backup/` é verificado apenas contra a seção `Recursos — Cancelados / Abandonados` do checklist (V2) e na detecção de colisões (V10). Backups de despromoção (`_backup/rec_<xxx>_<nome>_<YYYY-MM-DD>/`) não exigem entrada no checklist.
- **Diretório `historico_harness/`:** os arquivos em `project_docs/historico_harness/` são registros históricos de manutenção e são ignorados por V4 e V5 para evitar falsos positivos de termos ou siglas de transição.

---

## Exemplo de Uso

> **Comando do Usuário:**
> `/auditoria-docs` — ou — "verifica a integridade da documentação do projeto"
