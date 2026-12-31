---
name: reverter-recurso
description: >
  Formaliza a reversão, congelamento ou abandono de recursos do projeto.
  Permite despromover um recurso de volta a ideia (com backup), congelar
  temporariamente ou marcar como abandonado. Atualiza toda a documentação
  afetada (checklist, especificação geral, registro de ideias).
  Acionada quando o usuário usa o comando /reverter-recurso ou pede para
  reverter, congelar, abandonar ou despromover um recurso.
---

# Skill: Reverter Recurso

Gerencia o fluxo reverso do ciclo de vida de recursos: congelamento, despromoção e abandono. Esta skill é a **fonte única** desses procedimentos; os status usados seguem a legenda unificada da seção 3.1 do `{{docsDir}}/convencoes.md` (o nome do procedimento — "congelar", "abandonar" — não é um status).

## Ações Disponíveis

| Ação | Emoji | Quando Usar | Status no Checklist | Status da Ideia de Origem | Diretório do Recurso |
|---|---|---|---|---|---|
| **Congelar** | ⏸️ | Recurso pausado temporariamente, pode ser retomado no futuro | `⏸️ Pausado` | `⏸️ Adiada` | Mantido intacto |
| **Despromover** | ⬅️ | Recurso volta a ser ideia — decisão de que não é o momento de implementar | `❌ Cancelado` (movido para Cancelados / Abandonados) | `🔍 Em Análise` (ou `📋 Planejada`, se ainda constar do `.alerta.yaml`) | Backup criado em `_backup/`, original removido |
| **Abandonar** | ❌ | Recurso descartado permanentemente — decisão de que não será implementado | `❌ Cancelado` | `❌ Descartada` | Movido para `_backup/` como registro histórico |

---

## Passos de Execução

### Passo 1 — Identificar o Recurso Alvo

1. Solicitar ao usuário o nome ou ID do recurso a ser revertido (ex: `REC-085` ou `rec_085_mensagem_aniversario_consultor`).
2. Localizar o diretório correspondente em `{{docsDir}}/novos_recursos/rec_<xxx>_<nome_recurso>/`.
3. Ler `especificacao.md` e `plano_desenvolvimento.md` para entender o contexto.
4. Identificar a(s) ideia(s) de origem: campo `ideia` (lista de `IDEIA-XXX`) do frontmatter da `especificacao.md`. Se a lista for vazia (`ideia: []`), o recurso não tem ideia de origem e as etapas que atualizam o status da ideia são ignoradas; se houver mais de uma, aplicar o status a cada uma.

### Passo 2 — Solicitar Ação, Justificativa e Confirmação

Conduzir com seleção de opções nativa da plataforma (**Antigravity:** ferramenta `ask_question`; **Claude Code:** ferramenta `AskUserQuestion`; **Cursor:** lista numerada no chat):

1. **Qual ação deseja?**
   - `Congelar (⏸️ Pausado)` — pausa temporária, mantém diretório intacto.
   - `Despromover para ideia (⬅️ com backup)` — cria backup em `_backup/` e remove original.
   - `Abandonar (❌ Cancelado)` — move para `_backup/` como registro histórico.
2. **Qual a justificativa?** (solicitar texto livre explicando o motivo da reversão).
3. Apresentar o resumo exato do que será alterado e solicitar confirmação via seleção de opções:
   - `Confirmar reversão` → executar o Passo 3.
   - `Cancelar` → encerrar sem alterar arquivos.

---

### Passo 3 — Executar a Ação

#### Ação: ⏸️ Congelar

1. Atualizar `checklist_master.md` — status do recurso → `⏸️ Pausado`, registrando nas Observações `Pausado em DD-MM-YYYY: <justificativa>`
2. Executar `npm run sync:status` — o `status` da `especificacao.md` passa a `pausado` (derivado do checklist; nunca editar o campo à mão) e atualizar o campo `atualizado` (ISO) da especificação.
3. Atualizar `especificacao_geral_sistema.md` — adicionar nota `[PAUSADO]` ao lado do recurso na seção 8.2 Recursos em Desenvolvimento (recursos concluídos não são revertidos por esta skill)
4. Atualizar `registro_ideias.md` — status da ideia de origem → `⏸️ Adiada` (roadmap e seção detalhada) e a linha da ideia na seção `Recursos — Ideias` do `checklist_master.md`
5. **Manter** o diretório em `novos_recursos/` intacto para retomada futura

#### Ação: ⬅️ Despromover (com Backup)

1. **Backup obrigatório:** Copiar o diretório `{{docsDir}}/novos_recursos/rec_<xxx>_<nome_recurso>/` para `{{docsDir}}/novos_recursos/_backup/rec_<xxx>_<nome_recurso>_<YYYY-MM-DD>/`
   - Criar o diretório `_backup/` caso não exista
   - A data no nome do backup segue o formato ISO para ordenação
2. Confirmar com o usuário que o backup foi criado antes de prosseguir
3. Atualizar `checklist_master.md` — mover a linha do recurso para a seção `Recursos — Cancelados / Abandonados` com status `❌` (Cancelado) e observação `Cancelado em DD-MM-YYYY: Despromovido de volta a ideia (backup em novos_recursos/_backup/rec_<xxx>_<nome_recurso>_<YYYY-MM-DD>/)`. Atualizar também a linha da ideia na seção `Recursos — Ideias`.
4. Executar `npm run sync:status` **antes** de remover o diretório original: o status da `especificacao.md` passa a `cancelado` (derivado do checklist).
5. Remover o diretório original em `{{docsDir}}/novos_recursos/rec_<xxx>_<nome_recurso>/`.
6. Atualizar `registro_ideias.md` — status da ideia de origem (roadmap e seção detalhada):
   - Se a ideia **constar** no `.alerta.yaml` sob alguma branch: status → `📋 Planejada` (mantém a alocação de branch planejada).
   - Se a ideia **não constar** no `.alerta.yaml`: status → `🔍 Em Análise`.
7. Atualizar `especificacao_geral_sistema.md`:
   - Remover a descrição do recurso da seção 8.2 Recursos em Desenvolvimento.
   - Na seção 6 (Matriz de Rastreabilidade de Requisitos Funcionais): **NÃO remover a linha do RF**. Marcá-la com status `Cancelado`, no mesmo padrão utilizado em RF-123 e RF-124:
     ```markdown
     | RF-XXX | <Descrição do Requisito> | <Prioridade> | Cancelado | <Módulo> (REC-XXX) [CANCELADO] |
     ```
8. Verificar se há termos no `glossario.md` que foram introduzidos exclusivamente por este recurso.

#### Ação: ❌ Abandonar

1. Atualizar `checklist_master.md` — status do recurso → `❌ Cancelado`, movendo a linha para a seção `Recursos — Cancelados / Abandonados` com a observação `Cancelado em DD-MM-YYYY: <justificativa> (backup em novos_recursos/_backup/rec_<xxx>_<nome_recurso>/)`. Atualizar também a linha da ideia na seção `Recursos — Ideias`.
2. Executar `npm run sync:status` **antes** de mover o diretório (passo 5): o `status` da `especificacao.md` passa a `cancelado` (derivado do checklist; nunca editar à mão). Depois do movimento para `_backup/`, o arquivo deixa de ser verificado por `sync:status` e pela V11.
3. Atualizar `especificacao_geral_sistema.md`:
   - Adicionar nota de cancelamento com justificativa ao lado do recurso na seção 8.2 Recursos em Desenvolvimento (recursos concluídos não são revertidos por esta skill):
     ```markdown
     > ❌ **Cancelado em DD-MM-YYYY:** <justificativa>
     ```
   - Na seção 6 (Matriz de Rastreabilidade de Requisitos Funcionais): **NÃO remover a linha do RF**. Marcá-la com status `Cancelado`, no mesmo padrão utilizado em RF-123 e RF-124:
     ```markdown
     | RF-XXX | <Descrição do Requisito> | <Prioridade> | Cancelado | <Módulo> (REC-XXX) [CANCELADO] |
     ```
4. Atualizar `registro_ideias.md` — status da ideia de origem → `❌ Descartada` (roadmap e seção detalhada) e a linha da ideia na seção `Recursos — Ideias` do `checklist_master.md`.
5. **Mover** o diretório para `{{docsDir}}/novos_recursos/_backup/rec_<xxx>_<nome_recurso>/` (com `git mv`, mantendo o nome original, sem sufixo de data) como registro histórico — nunca excluí-lo. Criar o diretório `_backup/` caso não exista. Atualizar as referências ao caminho do diretório no `checklist_master.md`, no `registro_ideias.md` e na `especificacao_geral_sistema.md`.

#### Em todas as ações

- **Consulta e atualização de ideias:** atualizar o roadmap em `registro_ideias.md` e a seção detalhada da ideia (localizada via `grep -rn "^### IDEIA-nnn" {{docsDir}}/novas_ideias`; nunca ler arquivos de ideias inteiros).
- **Sincronização de colocação de seções:** executar `npm run sync:ideias -- --write` (arquiva ideias descartadas ou retorna ideias ativas despromovidas para o arquivo principal).
<!-- @if integrations.trello -->
- Sincronizar o Trello executando `node scripts/sync_trello.mjs`.
<!-- @endif -->

---

### Passo 4 — Confirmação Final

1. Apresentar um resumo de todas as alterações realizadas:
   - Documentos modificados
   - Status atualizados
   - Backups criados (se aplicável)
   - Diretórios removidos (se aplicável)
2. Confirmar com o usuário que a reversão está correta.

---

## Regras Gerais

- **Nunca excluir sem backup:** A ação de despromover sempre cria backup antes de remover.
- **Diretórios em `_backup/`:** contém apenas backups de despromoção (`rec_<xxx>_<nome>_<YYYY-MM-DD>/`) e diretórios de recursos cancelados (`rec_<xxx>_<nome>/`, sem data). Recursos pausados permanecem em `novos_recursos/`.
- **Nunca despromover/abandonar sem confirmação:** Todas as ações de reversão exigem confirmação explícita do usuário.
- **Recursos implementados não podem ser revertidos por esta skill:** Se o recurso já foi finalizado e está em `recursos_implementados/`, informar ao usuário que a reversão não se aplica e sugerir abrir um `BUG-XXX` ou uma nova ideia de remoção.

---

## Exemplo de Uso

> **Comando do Usuário:**
> `/reverter-recurso REC-085` — ou — "quero despromover o recurso rec_085_mensagem_aniversario_consultor, não vamos implementar agora"

## Saída Esperada

> ```
> ### ⬅️ Recurso Despromovido: Mensagem Comemorativa de Aniversário
>
> - **Ação:** Despromoção (volta a ideia)
> - **Justificativa:** Prioridade reavaliada — recurso adiado para próximo ciclo
> - **Backup criado:** `{{docsDir}}/novos_recursos/_backup/rec_085_mensagem_aniversario_consultor_2026-09-01/`
> - **Diretório removido:** `{{docsDir}}/novos_recursos/rec_085_mensagem_aniversario_consultor/`
>
> **Documentos atualizados:**
> - ✅ `registro_ideias.md` — IDEIA-078 → 🔍 Em Análise
> - ✅ `checklist_master.md` — REC-085 removido
> - ✅ `especificacao_geral_sistema.md` — seção 8.2 atualizada
<!-- @if integrations.trello -->
> - ✅ Trello sincronizado
<!-- @endif -->
> ```
