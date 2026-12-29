---
tipo: especificacao
rec: REC-032
titulo: Layout Configurável do Editor SQL e Grade de Resultados (Vertical, Horizontal e Inversão de Painéis)
ideia:
  - IDEIA-047
rf:
  - RF-037
status: concluido
criado: 2026-12-23
atualizado: 2026-12-28
---
# Especificação: Layout Configurável do Editor SQL e Grade de Resultados (Vertical, Horizontal e Inversão de Painéis)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-047`  
> **Requisito Funcional:** `RF-037`  
> **Data de Promoção:** 23-12-2026

## Visão Geral
Permitir ao usuário configurar a disposição entre o **Editor SQL** e a **Grade de Resultados** na área de consultas, oferecendo três modos: **Vertical** (padrão, editor em cima e grade embaixo), **Horizontal** (editor à esquerda e grade à direita) e **Horizontal Invertido** (grade à esquerda e editor à direita). O recurso oferece padrão global nas Configurações do Sistema, override independente por aba na sessão, proporções separadas por eixo (`verticalRatio` e `horizontalRatio`), *Auto-Stack* automático em janelas estreitas sem sobrescrever preferência, compactação responsiva da toolbar do editor e atalho de teclado `Ctrl+Shift+L` (`Cmd+Shift+L` no macOS).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-037 | Layout configurável da área de consultas (Vertical, Horizontal e Horizontal Invertido) com padrão global, override por aba, proporções independentes, inversão rápida, presets `80/20`, `50/50`, `20/80`, compactação responsiva da toolbar, *Auto-Stack* e atalho `Ctrl+Shift+L` | Média |

## Requisitos Técnicos
- `src/renderer/utils/panelLayout.ts`:
  - Tipos `SqlWorkspaceLayoutMode = 'vertical' | 'horizontal' | 'horizontal-reversed'` e `AUTO_STACK_MIN_WIDTH = 760`.
  - Extensão de `PanelLayoutState` com `verticalRatio` (`0.52`), `horizontalRatio` (`0.5`), `previousVerticalRatio` e `previousHorizontalRatio`, preservando retrocompatibilidade com `editorRatio` / `previousEditorRatio` em `readPanelLayout`, `applyLayoutPreset` e `toggleMaximizeResults`.
  - Funções puras: `isSqlWorkspaceLayoutMode`, `resolveEffectiveWorkspaceLayout`, `getOrientationRatio`, `setOrientationRatio`, `applyLayoutPresetForMode`, `toggleMaximizeResultsForMode`, `toggleWorkspaceOrientation`, `invertHorizontalWorkspaceLayout` e `isToggleWorkspaceLayoutShortcut` (`Ctrl+Shift+L` / `Cmd+Shift+L`).
- `src/renderer/stores/useSettingsStore.ts`, `src/renderer/utils/settingsSearch.ts` e `src/renderer/components/SettingsModal.tsx`:
  - Propriedade `workspaceLayoutMode: SqlWorkspaceLayoutMode` (padrão `'vertical'`) em `EditorSettings` com validação na hidratação, importação/exportação e indexação na busca de configurações.
  - Controle visual estilizado na seção **Editor SQL & Formatador** utilizando `SearchableSelect` ou botões segmentados (sem `<select>` nativo e sem `title="..."`).
- `src/renderer/stores/useQueryTabsStore.ts`:
  - Estado `layoutOverrideByTabId: Record<string, SqlWorkspaceLayoutMode>` e ação `setTabLayoutMode(tabId, mode)`, descartado ao fechar a aba ou todas as abas da conexão. Novas abas herdam `settings.editor.workspaceLayoutMode`.
- `src/renderer/App.tsx`, `src/renderer/components/ResultsGrid.tsx`, `src/renderer/components/SqlEditorPane.tsx` e `src/renderer/styles/global.css`:
  - Observação de largura via `ResizeObserver` em `sqlWorkspaceRef` para aplicar *Auto-Stack* temporário quando a área útil ficar abaixo de `AUTO_STACK_MIN_WIDTH`.
  - Adaptação do eixo do `PanelResizer` (`horizontal` no modo vertical; `vertical` nos modos horizontais), invertendo o sinal de delta no modo `horizontal-reversed` (`ratioDelta = -delta / containerWidth`).
  - Duplo clique no divisor restaura `50/50` (`0.5`) no eixo ativo.
  - Observação de largura no cabeçalho do `SqlEditorPane` para ativar `.is-compact` abaixo de `640px`.

## Interface / UX
- Toggle rápido **Vertical ⇄ Horizontal** no cabeçalho da Grade de Resultados (`.south-results-layout-controls`), ao lado dos presets `80/20`, `50/50`, `20/80` e do botão maximizar/restaurar.
- Botão contextual **Inverter lados (⇄)** visível apenas quando o modo Horizontal estiver efetivamente ativo.
- Todos os botões e indicadores usam exclusivamente `<Tooltip>` oficial do Design System (inclusive sinalizando quando *Auto-Stack* estiver ativo).
- Paridade visual completa nos modos **Clean** e **Dark** utilizando apenas tokens CSS.

## Critérios de Aceite
- [ ] Alternância entre Vertical, Horizontal (`Editor | Grade`) e Horizontal Invertido (`Grade | Editor`).
- [ ] Padrão global configurável em Configurações e persistido entre sessões.
- [ ] Override independente por aba na sessão atual sem alterar o padrão global.
- [ ] Proporções `verticalRatio` e `horizontalRatio` salvas independentemente e integradas ao `PanelResizer`.
- [ ] Arraste do divisor coerente nos três modos (incluindo inversão de sinal em `horizontal-reversed`) e duplo clique restaurando `50/50`.
- [ ] Presets `80/20`, `50/50`, `20/80` e botão maximizar/restaurar funcionando nos dois eixos.
- [ ] *Auto-Stack* temporário em janela estreita sem sobrescrever a preferência salva.
- [ ] Toolbar do Editor compactada automaticamente abaixo de `640px`.
- [ ] Atalho `Ctrl+Shift+L` alternando a orientação (nota: `Ctrl+Alt+L` permanece reservado ao Log de Transações).
- [ ] Testes unitários no Vitest, lint, typecheck, build e `harness:loop` sem erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-025` (Redimensionamento interativo de painéis e presets via `PanelResizer` / `panelLayout.ts`).
- `REC-009` (Central de Configurações via `SettingsModal` / `useSettingsStore`).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_032_layout_configuravel_do_editor_sql_e_grade_de_resul.md](../../recursos_implementados/rec_032_layout_configuravel_do_editor_sql_e_grade_de_resul.md)
- **Ideia de Origem:** [IDEIA-047: Layout Configurável do Editor SQL e Grade de Resultados (Vertical, Horizontal e Inversão de Painéis)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-047)
- **Requisito Funcional:** [RF-037](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
