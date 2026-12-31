---
tipo: plano
rec: REC-056
titulo: Navegação nas Células da Grade de Resultados pelas Setas do Teclado
criado: 2026-12-31
atualizado: 2026-12-31
---
# Plano de Desenvolvimento: Navegação nas Células da Grade de Resultados pelas Setas do Teclado

## Etapas
| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Implementar funções puras de navegação, seleção, busca de valor igual e cálculo de rolagem sticky-safe em `src/renderer/utils/gridSelection.ts` | AGT-001 | ⬜ | Baixa |
| 2 | Integrar `tabIndex={0}`, `onKeyDown` completo, rolagem mínima, indicador de coordenada no rodapé e mini-campo `Ctrl+G` em `src/renderer/components/ResultsGrid.tsx` | AGT-001 | ⬜ | Média |
| 3 | Adicionar estilos Clean/Dark via tokens CSS em `src/renderer/styles/global.css` | AGT-005 / AGT-001 | ⬜ | Baixa |
| 4 | Cobrir funções puras e fluxos principais com testes unitários em `tests/` | AGT-001 | ⬜ | Baixa |
| 5 | Validar `npm run build`, `npm test` e `npm run lint` e liberar para homologação (`testes.md`) | AGT-002 | ⬜ | Baixa |

## Dependências Técnicas
- `src/renderer/utils/gridSelection.ts`
- `src/renderer/components/ResultsGrid.tsx`
- `src/renderer/styles/global.css`

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Conflito entre `Espaço` (Pan temporário) e `Shift+Espaço` / `Ctrl+Espaço` | Médio | Ignorar ativação de Pan quando `shiftKey` ou `ctrlKey` estiverem pressionados |
| Conflito de foco com Editor SQL ou inputs | Alto | Checar `isEditableKeyboardTarget(event.target)` e `editingCell` / `editingDraftCell` antes de interceptar teclas |
| Célula ativa oculta atrás do `<thead>` sticky ou coluna `#` | Médio | Calcular offsets usando `getBoundingClientRect` do container, `thead` e célula `#` |

## Notas de Implementação
- `F2` e duplo clique continuam acionando edição inline (`REC-050`); `Enter` passa a avançar para a linha seguinte, conforme especificado no Lote 1.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_056_navegacao_teclado_grade_resultados.md](../../recursos_implementados/rec_056_navegacao_teclado_grade_resultados.md)
- **Ideia de Origem:** [IDEIA-064: Navegação nas Células da Grade de Resultados pelas Setas do Teclado](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-064)
- **Requisito Funcional:** [RF-061](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
