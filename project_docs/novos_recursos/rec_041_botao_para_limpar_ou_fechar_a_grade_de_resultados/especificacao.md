---
tipo: especificacao
rec: REC-041
titulo: Botão para Limpar ou Fechar a Grade de Resultados da Aba no Editor SQL
ideia:
  - IDEIA-058
rf:
  - RF-046
status: concluido
criado: 2026-12-28
atualizado: 2026-12-28
---
# Especificação: Botão para Limpar ou Fechar a Grade de Resultados da Aba no Editor SQL

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-058`  
> **Requisito Funcional:** `RF-046`

## Visão Geral
Permite limpar os resultados, erros e resumos de execução em modo script da aba ativa no Editor SQL, além de recolher o painel da grade de resultados para liberar 100% da área útil ao editor, preservando integralmente o texto SQL, a conexão/base ativa e eventuais transações pendentes (`REC-014`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-046 | Botão para limpar resultados da aba (com atalho de teclado) e recolher/reexibir o painel da grade com auto-revelação ao executar nova consulta | Alta |

## Requisitos Técnicos
- Ação atômica `clearTabResults(tabId)` em `src/renderer/stores/useQueryTabsStore.ts` limpando `result`, `error`, `scriptExecution` (`REC-038`), `resultsDiffByTabId[tabId]` e encerrando com segurança qualquer atualização automática ativa (`REC-042`), sem alterar `sql`, `database`, `schema` ou `transaction`.
- Controle de recolhimento em `src/renderer/utils/panelLayout.ts` (`resultsCollapsed`, `collapseResultsForMode`, `expandResultsForMode`, `toggleCollapseResultsForMode`), preservando `previousVerticalRatio` e `previousHorizontalRatio` em todos os modos de layout (`REC-025` e `REC-032`).
- Opção `autoFocusEditorWhenResultsEmpty` em `EditorSettings` (`src/renderer/stores/useSettingsStore.ts`, `src/renderer/components/SettingsModal.tsx` e `src/renderer/utils/settingsSearch.ts`) para recolher automaticamente a grade quando limpa e reabrir suavemente ao executar uma instrução.
- Atalho `Ctrl+Shift+K` (`Cmd+Shift+K`) via `isClearResultsShortcut()` — adotado no lugar de `Ctrl+Shift+L` para não conflitar com a alternância de orientação Editor/Grade já registrada no `REC-032`.

## Interface / UX
- Botões discretos na barra de `src/renderer/components/ResultsGrid.tsx` com componente oficial `Tooltip` (sem `title` nativo): **Limpar resultados da aba** (desabilitado durante execução ou quando não há resultado) e **Recolher grade de resultados**.
- Quando a grade estiver recolhida, é exibida uma barra compacta com botão **Exibir resultados** e sinalização discreta se houver transação pendente.
- No estado vazio da grade, se a aba possuir transação pendente de confirmação ou reversão (`REC-014`), é exibido um aviso visual em tom de atenção (proteção cruzada com a `IDEIA-057`).
- Todos os estilos utilizam exclusivamente tokens CSS adaptados aos modos Clean e Dark.

## Critérios de Aceite
- [x] Ação `clearTabResults` implementada e coberta por testes unitários.
- [x] Recolhimento/expansão de `panelLayout.ts` compatível com layouts vertical, horizontal, horizontal invertido e Auto-Stack.
- [x] Opção **Modo "Foco Total no Editor"** configurável na aba de Editor SQL das Configurações.
- [x] Aviso de transação pendente exibido no estado vazio e na barra recolhida.
- [x] Validações de build, testes e lint executadas com sucesso.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-014` (Controle de transações por aba)
- `REC-025` (Redimensionamento de painéis por arraste)
- `REC-032` (Layout configurável do Editor SQL e Grade de Resultados)
- `REC-038` (Execução Sequencial de Instruções — Modo Script)
- `REC-042` (Parada limpa de auto-refresh ao limpar resultados)

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_041_botao_para_limpar_ou_fechar_a_grade_de_resultados.md](../../recursos_implementados/rec_041_botao_para_limpar_ou_fechar_a_grade_de_resultados.md)
- **Ideia de Origem:** [IDEIA-058: Botão para Limpar ou Fechar a Grade de Resultados da Aba no Editor SQL](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-058)
- **Requisito Funcional:** [RF-046](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
