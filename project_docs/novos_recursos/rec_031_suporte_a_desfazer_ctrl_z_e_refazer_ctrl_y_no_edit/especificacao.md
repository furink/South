---
tipo: especificacao
rec: REC-031
titulo: Suporte a Desfazer (Ctrl+Z) e Refazer (Ctrl+Y) no Editor SQL
ideia:
  - IDEIA-042
rf:
  - RF-036
status: concluido
criado: 2026-12-23
atualizado: 2026-12-23
---
# Especificação: Suporte a Desfazer (Ctrl+Z) e Refazer (Ctrl+Y) no Editor SQL

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-042`  
> **Requisito Funcional:** `RF-036`  
> **Data de Promoção:** 23-12-2026

## Visão Geral
Implementar um histórico dedicado de desfazer (*undo*) e refazer (*redo*) independente por aba no Editor SQL, acionado pelos atalhos `Ctrl+Z` (desfazer), `Ctrl+Y` e `Ctrl+Shift+Z` (refazer), além dos equivalentes `Cmd+Z` / `Cmd+Shift+Z` no macOS. O mecanismo preserva tanto edições manuais agrupadas naturalmente (coalescência de digitação contínua) quanto transformações programáticas — inserções do autocomplete, formatação SQL, indentação automática e colagem — restaurando o texto e a posição/seleção do cursor (`selectionStart`/`selectionEnd`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-036 | Histórico independente por aba de desfazer (`Ctrl+Z`) e refazer (`Ctrl+Y` / `Ctrl+Shift+Z`) no Editor SQL com restauração de cursor, coalescência de digitação, snapshots atômicos em operações programáticas e botões discretos na barra de ferramentas | Alta |

## Requisitos Técnicos
- Módulo puro e testável `src/renderer/utils/sqlEditorHistory.ts`:
  - Tipos `SqlHistoryEntry`, `SqlHistoryStack`, `SqlHistoryEditKind` (`typing`, `delete`, `paste`, `autocomplete`, `format`, `indent`, `replace`, `programmatic`).
  - Limite seguro de profundidade por aba (`DEFAULT_HISTORY_LIMIT = 150`) e janela de coalescência temporal (`TYPING_COALESCE_WINDOW_MS = 800`).
  - Funções `createSqlHistoryStack`, `pushSqlHistoryEntry`, `undoSqlHistory`, `redoSqlHistory`, `canUndoSqlHistory`, `canRedoSqlHistory`, `getUndoTooltip` e `getRedoTooltip`.
  - Coalescência inteligente para digitação/exclusão contínua sem quebra de linha (`\n`) nem fronteiras de palavra (espaço, tab, `;`, `(`, `)`).
  - Snapshots atômicos obrigatórios em ações programáticas (`autocomplete`, `format`, `indent`, `paste`, `replace`, `programmatic`), limpando a pilha `future` após nova edição.
- Store `src/renderer/stores/useQueryTabsStore.ts`:
  - Estado `historyByTabId: Record<string, SqlHistoryStack>` mantido por aba e limpo em `closeTab` e `closeTabsForConnection`.
  - Inicialização automática em `openNewTab` (e sob demanda caso ausente).
  - Assinatura estendida de `updateTabSql(tabId, sql, meta?)` para registrar `selectionStart`, `selectionEnd`, `kind` e `label`.
  - Ação `formatTabSql` registrando snapshot atômico com `kind: 'format'` e rótulo `'formatação'`.
  - Ações `undoTabSql(tabId)` e `redoTabSql(tabId)` retornando a entrada restaurada.
- Componente `src/renderer/components/SqlEditorPane.tsx` e `src/renderer/App.tsx`:
  - Interceptação no `handleKeyDown` do editor (`Ctrl+Z` / `Cmd+Z` para Desfazer; `Ctrl+Y` / `Ctrl+Shift+Z` / `Cmd+Shift+Z` para Refazer), fechando autocomplete aberto e restaurando seleção via `requestAnimationFrame`.
  - Propagação de metadados de histórico em digitação, colagem (`onPaste`), aceitação do autocomplete, indentação automática (`Enter`, `Tab`, `Shift+Tab`) e formatação.

## Interface / UX
- Botões discretos de **Desfazer** (`Undo2`) e **Refazer** (`Redo2`) na barra de ferramentas do Editor SQL, desabilitados quando não há entradas disponíveis na pilha correspondente.
- Tooltips estilizadas exclusivamente pelo componente oficial `<Tooltip>` do Design System (proibido `title="..."`), indicando o rótulo da ação pendente (ex.: *"Desfazer formatação (Ctrl+Z)"* ou *"Refazer (Ctrl+Y)"*).
- Paridade visual completa nos modos **Clean** e **Dark** usando exclusivamente tokens CSS.

## Critérios de Aceite
- [ ] Pilha de histórico independente por aba, preservada ao alternar entre abas e descartada ao fechar a aba.
- [ ] Digitação contínua coalescida em blocos lógicos; quebras de linha e fronteiras de palavra criam novos pontos de desfazer.
- [ ] Autocomplete, formatação SQL, indentação automática e colagem são revertidos em um único `Ctrl+Z`.
- [ ] Posição do cursor e seleção (`selectionStart`/`selectionEnd`) restauradas corretamente após desfazer/refazer.
- [ ] Atalhos `Ctrl+Z`, `Ctrl+Y`, `Ctrl+Shift+Z`, `Cmd+Z` e `Cmd+Shift+Z` funcionando sem conflitar com o autocomplete.
- [ ] Botões discretos de Desfazer/Refazer com `<Tooltip>` oficial refletindo o estado da pilha.
- [ ] Testes unitários no Vitest, lint, typecheck, build e `harness:loop` sem erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- Nenhuma dependência externa impeditiva.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_031_suporte_a_desfazer_ctrl_z_e_refazer_ctrl_y_no_edit.md](../../recursos_implementados/rec_031_suporte_a_desfazer_ctrl_z_e_refazer_ctrl_y_no_edit.md)
- **Ideia de Origem:** [IDEIA-042: Suporte a Desfazer (Ctrl+Z) e Refazer (Ctrl+Y) no Editor SQL](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-042)
- **Requisito Funcional:** [RF-036](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
