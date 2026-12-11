---
name: sincronizar-alerta-ideias
description: >
  Mantém a sincronização bidirecional entre `.alerta.yaml` e
  `registro_ideias.md` para o status 📋 Planejada. Ao adicionar uma
  ideia ao `.alerta.yaml`, atualiza automaticamente o status no registro
  de ideias. Ao remover, reverte o status. Pode ser acionada
  manualmente via /sincronizar-alerta-ideias para validação sob demanda.
  Aliases (somente Antigravity e linguagem natural): /sincronizar-alerta.
---

# Skill: Sincronizar Alerta ↔ Ideias

Mantém a sincronização entre o arquivo `.alerta.yaml` e o `registro_ideias.md`, garantindo que toda ideia com branch definida no `.alerta.yaml` possua status `📋 Planejada` no registro, e vice-versa.

Esta skill é a **fonte única** do procedimento de planejamento de ideias em pacotes: transição `💡 Nova ↔ 📋 Planejada`, coluna **Branch Planejada** do roadmap e manutenção da seção **8.3 Recursos Planejados em Pacotes de Atualização** da `project_docs/especificacao_geral_sistema.md`. A sugestão de composição de um pacote é feita pela skill `planejar-pacote`, que, após a aprovação do usuário, grava o `.alerta.yaml` e executa a Ação 1 desta skill. Os status seguem a legenda unificada da seção 3.1 do `project_docs/convencoes.md`.

## Quando Utilizar

- **Automaticamente:** Sempre que o agente adicionar ou remover uma ideia do `.alerta.yaml`.
- **Na promoção e na conclusão de recursos de um pacote:** para atualizar o status do pacote na seção 8.3 (Ação 4).
- **Manualmente:** Quando o usuário executar `/sincronizar-alerta-ideias` (alias `/sincronizar-alerta`, somente Antigravity e linguagem natural) ou pedir para verificar a consistência entre o `.alerta.yaml` e o registro de ideias.

---

## Ação 1: Adicionar Ideia ao `.alerta.yaml`

Quando uma ideia for registrada sob uma branch no `.alerta.yaml`:

1. Abrir a tabela do roadmap em `project_docs/novas_ideias/registro_ideias.md` (não ler o arquivo inteiro).
2. Localizar a ideia na **tabela do roadmap** (Prioridade Alta, Média ou Baixa).
3. Atualizar o campo **Status** de `💡 Nova` para `📋 Planejada`.
4. Preencher a coluna **Branch Planejada** com o nome da branch (ex: `` `feature/pacote-atualizacoes-v6` ``).
5. Localizar a **seção detalhada** da ideia via `grep -rn "^### IDEIA-XXX" project_docs/novas_ideias` e editar pontualmente.
6. Atualizar o campo `**Status:**` para `📋 Planejada (branch: \`<nome_branch>\`)`.
7. Atualizar a linha correspondente na seção `Recursos — Ideias` do `checklist_master.md` para `📋 Planejada`.
8. Atualizar a seção **8.3** da `especificacao_geral_sistema.md`:
   - Se a branch ainda não tiver linha na tabela, criar a linha com a branch, os IDs das ideias planejadas, o foco principal do pacote e o status `📋 Planejada`.
   - Se a branch já tiver linha, acrescentar o ID da ideia na coluna **Ideias Planejadas**.
9. Atualizar o cabeçalho dos documentos alterados (`Última atualização` e versão, se aplicável).
<!-- @if integrations.trello -->
10. Sincronizar o Trello executando `node scripts/sync_trello.mjs` (a ideia passa para a lista **A Fazer**).
<!-- @endif -->

---

## Ação 2: Remover Ideia do `.alerta.yaml`

Quando uma ideia for removida do `.alerta.yaml`:

1. **Verificar o status atual** da ideia no `registro_ideias.md`.
2. **Se o status for `🚀 Promovida` ou a ideia já tiver sido implementada:** Não alterar nada — a remoção do `.alerta.yaml` é consequência natural da promoção.
3. **Se o status for `📋 Planejada` (remoção sem promoção):**
   - Reverter o campo **Status** na tabela do roadmap para `💡 Nova`.
   - Limpar a coluna **Branch Planejada** para `—`.
   - Atualizar a seção detalhada: campo `**Status:**` para `💡 Nova`.
   - Atualizar a linha correspondente na seção `Recursos — Ideias` do `checklist_master.md` para `💡 Nova`.
   - Retirar o ID da linha da branch na seção **8.3** da `especificacao_geral_sistema.md`; se a linha ficar sem ideias, removê-la.
   - Se a branch ficar sem ideias no `.alerta.yaml`, remover a chave da branch.
<!-- @if integrations.trello -->
   - Sincronizar o Trello executando `node scripts/sync_trello.mjs` (a ideia volta para a lista **Backlog**).
<!-- @endif -->

---

## Ação 3: Validação Sob Demanda (`/sincronizar-alerta-ideias`)

Executar verificação cruzada completa:

### Passo 1 — Carregar dados
1. Ler e parsear o `.alerta.yaml` (extrair todos os IDs de ideias e suas branches).
2. Ler a tabela do roadmap em `project_docs/novas_ideias/registro_ideias.md` (extrair status e branch planejada de todas as ideias a partir da tabela). Não ler o arquivo inteiro nem abrir arquivos de `arquivo/`.

### Passo 2 — Verificar divergências

| Cenário | Ação Corretiva |
|---|---|
| Ideia no `.alerta.yaml` com status `💡 Nova` no registro | Atualizar para `📋 Planejada` |
| Ideia no `.alerta.yaml` com status `📋 Planejada` mas branch diferente | Corrigir a branch no registro |
| Ideia com status `📋 Planejada` no registro mas **ausente** do `.alerta.yaml` | Reverter para `💡 Nova` (exceto se `🚀 Promovida` ou implementada) |
| Ideia no `.alerta.yaml` já `🚀 Promovida` | Sinalizar como **pendente de remoção** do `.alerta.yaml` |
| Branch do `.alerta.yaml` sem linha na seção 8.3 da especificação geral, ou ideia planejada ausente da coluna **Ideias Planejadas** | Criar ou completar a linha na seção 8.3 |
| Status do pacote na seção 8.3 divergente do estado das ideias e recursos (Ação 4) | Corrigir o status do pacote |

### Passo 3 — Relatório

```markdown
### 🔄 Relatório de Sincronização: .alerta.yaml ↔ registro_ideias.md

**Data:** DD-MM-YYYY

#### ✅ Ideias sincronizadas corretamente:
- IDEIA-XXX → 📋 Planejada (`branch/name`)

#### ⚠️ Divergências encontradas e corrigidas:
| ID | Status Anterior | Status Corrigido | Motivo |
|---|---|---|---|
| IDEIA-XXX | 💡 Nova | 📋 Planejada | Presente no `.alerta.yaml` |

#### ⚠️ Pendentes de remoção do `.alerta.yaml`:
- IDEIA-XXX (status: 🚀 Promovida — já promovida, remover do `.alerta.yaml`)
```

### Passo 4 — Aplicar correções

- Aplicar as correções automaticamente após apresentar o relatório.
- Para remoções do `.alerta.yaml`, solicitar confirmação do usuário antes de executar.

---

## Ação 4: Atualizar o Status do Pacote na Seção 8.3

Executada quando uma ideia de um pacote é promovida e quando um recurso de um pacote é concluído:

1. Localizar na seção 8.3 da `especificacao_geral_sistema.md` a linha da branch que contém a ideia.
2. Atualizar a coluna **Status** conforme a legenda de pacotes (seção 3.1.5 do `convencoes.md`):
   - `📋 Planejada` — nenhuma ideia do pacote promovida.
   - `🔄 Em Andamento` — ao menos uma ideia promovida e recursos ainda não concluídos.
   - `✅ Concluída (REC-xxx a REC-yyy)` — todos os recursos do pacote concluídos, indicando a faixa de recursos.
3. Manter na coluna **Ideias Planejadas** os IDs das ideias já promovidas: a linha é o registro histórico da composição do pacote e não é removida depois da conclusão.

---

## Regras Gerais

- **Nunca alterar status `🚀 Promovida`, `⏸️ Adiada` ou `❌ Descartada`** para `📋 Planejada`. O `.alerta.yaml` apenas influencia a transição `💡 Nova ↔ 📋 Planejada`.
- **Preservar o conteúdo existente** das colunas de Observações ao atualizar a tabela do roadmap.
- **Ao atualizar a seção detalhada**, alterar apenas o campo Status, preservando todo o restante do conteúdo.
- **Manter os dois formatos** de seção detalhada suportados:
  - Formato inline: `**Status:** 📋 Planejada (branch: \`nome\`)`
  - Formato tabela: `| **Status** | 📋 Planejada (branch: \`nome\`) |`

---

## Exemplo de Uso

> **Comando do Usuário:**
> `/sincronizar-alerta-ideias` — ou — "verificar se o .alerta.yaml está sincronizado com o registro de ideias"

## Saída Esperada

> ```
> ### 🔄 Relatório de Sincronização: .alerta.yaml ↔ registro_ideias.md
>
> **Data:** 29-08-2026
>
> #### ✅ Ideias sincronizadas corretamente:
> - IDEIA-100 → 📋 Planejada (`feature/pacote-atualizacoes-v6`)
> - IDEIA-114 → 📋 Planejada (`feature/pacote-atualizacoes-v6`)
> - IDEIA-045 → 📋 Planejada (`feature/pacote-atualizacoes-v6`)
> - ... (demais ideias)
>
> #### ✅ Nenhuma divergência encontrada.
> ```
