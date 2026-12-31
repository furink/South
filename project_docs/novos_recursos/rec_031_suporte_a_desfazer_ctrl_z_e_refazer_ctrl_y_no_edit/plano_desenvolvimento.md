---
tipo: plano
rec: REC-031
titulo: Suporte a Desfazer (Ctrl+Z) e Refazer (Ctrl+Y) no Editor SQL
criado: 2026-12-23
atualizado: 2026-12-23
---
# Plano de Desenvolvimento: Suporte a Desfazer (Ctrl+Z) e Refazer (Ctrl+Y) no Editor SQL

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Implementação do utilitário `sqlEditorHistory.ts` | Agente | 🔄 | — |
| 3 | Integração na store `useQueryTabsStore.ts` | Agente | ⬜ | — |
| 4 | Integração de atalhos, restauração de cursor e botões na toolbar (`SqlEditorPane.tsx` e `App.tsx`) | Agente | ⬜ | — |
| 5 | Testes unitários (`tests/sqlEditorHistory.test.ts` e `tests/queryTabsStore.test.ts`) | Agente | ⬜ | — |
| 6 | Validação técnica e homologação | Usuário / Agente | ⬜ | — |

## Dependências Técnicas
- Store existente `src/renderer/stores/useQueryTabsStore.ts`.
- Componente `src/renderer/components/SqlEditorPane.tsx` e `<Tooltip>` oficial do Design System.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Conflito com a pilha nativa de undo/redo do navegador | Médio | Interceptar `Ctrl+Z`, `Ctrl+Y` e `Ctrl+Shift+Z` com `preventDefault()` no `handleKeyDown` do `<textarea>` |
| Salto inesperado do cursor após desfazer/refazer | Médio | Armazenar `selectionStart`/`selectionEnd` em cada snapshot e restaurar via `requestAnimationFrame` |
| Consumo excessivo de memória em abas longas | Baixo | Limitar a pilha `past` a `150` entradas por aba e descartar o histórico ao fechar a aba |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-042` no Lote 4 da branch `feature/pacote-atualizacoes-v8`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_031_suporte_a_desfazer_ctrl_z_e_refazer_ctrl_y_no_edit.md](../../recursos_implementados/rec_031_suporte_a_desfazer_ctrl_z_e_refazer_ctrl_y_no_edit.md)
- **Ideia de Origem:** [IDEIA-042: Suporte a Desfazer (Ctrl+Z) e Refazer (Ctrl+Y) no Editor SQL](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-042)
- **Requisito Funcional:** [RF-036](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
