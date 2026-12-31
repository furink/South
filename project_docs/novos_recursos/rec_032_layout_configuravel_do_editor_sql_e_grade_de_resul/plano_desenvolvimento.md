---
tipo: plano
rec: REC-032
titulo: Layout Configurável do Editor SQL e Grade de Resultados (Vertical, Horizontal e Inversão de Painéis)
criado: 2026-12-23
atualizado: 2026-12-23
---
# Plano de Desenvolvimento: Layout Configurável do Editor SQL e Grade de Resultados (Vertical, Horizontal e Inversão de Painéis)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Evolução da lógica pura `panelLayout.ts` | Agente | ⬜ | — |
| 3 | Preferência global em `useSettingsStore.ts`, `settingsSearch.ts` e `SettingsModal.tsx` | Agente | ⬜ | — |
| 4 | Override por aba em `useQueryTabsStore.ts` | Agente | ⬜ | — |
| 5 | Integração em `App.tsx`, `ResultsGrid.tsx`, `SqlEditorPane.tsx` e `global.css` | Agente | ⬜ | — |
| 6 | Testes unitários (`tests/panelLayout.test.ts` e `tests/settingsStore.test.ts`) | Agente | ⬜ | — |
| 7 | Validação técnica e homologação | Usuário / Agente | ⬜ | — |

## Dependências Técnicas
- `src/renderer/utils/panelLayout.ts` e `src/renderer/components/PanelResizer.tsx` (`REC-025`).
- `src/renderer/stores/useSettingsStore.ts` e `src/renderer/components/SettingsModal.tsx` (`REC-009`).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Arraste invertido no modo `horizontal-reversed` | Alto | Inverter o sinal do delta (`-delta / containerWidth`) quando o layout efetivo for `horizontal-reversed` |
| Sobrescrita da preferência durante *Auto-Stack* | Médio | Resolver o layout efetivo em função pura derivada de `workspaceWidth`, sem mutar a preferência salva |
| Estouro visual da toolbar em painéis horizontais estreitos | Médio | Ativar modo compacto (`.is-compact`) via `ResizeObserver` abaixo de `640px`, mantendo ícones com `<Tooltip>` |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-047` no Lote 4 da branch `feature/pacote-atualizacoes-v8`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_032_layout_configuravel_do_editor_sql_e_grade_de_resul.md](../../recursos_implementados/rec_032_layout_configuravel_do_editor_sql_e_grade_de_resul.md)
- **Ideia de Origem:** [IDEIA-047: Layout Configurável do Editor SQL e Grade de Resultados (Vertical, Horizontal e Inversão de Painéis)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-047)
- **Requisito Funcional:** [RF-037](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
