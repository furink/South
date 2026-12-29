---
tipo: plano
rec: REC-044
titulo: Modos de Efeito Visual do Live Diff no Auto-Refresh (Realce Fixo, Piscar Suave e Variantes)
criado: 2026-12-28
atualizado: 2026-12-28
---
# Plano de Desenvolvimento: Modos de Efeito Visual do Live Diff no Auto-Refresh (Realce Fixo, Piscar Suave e Variantes)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Implementação do código | Agente | ✅ | — |
| 3 | Testes e homologação | Usuário / Agente | 🧪 | — |

## Dependências Técnicas
- Integração com `ResultsGrid.tsx` e `resultsDiff.ts` entregues no Lote 4 (`REC-042`).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Desempenho em grades grandes | Baixo | Efeitos 100% via CSS e `previousValues` restrito às células efetivamente alteradas |
| Divergência de layout | Baixo | Reuso dos tokens `--grid-diff-*` nos modos Clean e Dark |

## Notas de Implementação
- Criado `src/renderer/utils/liveDiffEffect.ts` e `tests/liveDiffEffect.test.ts`.
- Atualizados `resultsDiff.ts`, `useSettingsStore.ts`, `settingsSearch.ts`, `SettingsModal.tsx`, `ResultsGrid.tsx`, `global.css` e `tests/settingsStore.test.ts`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_044_modos_de_efeito_visual_do_live_diff_no_auto_refres.md](../../recursos_implementados/rec_044_modos_de_efeito_visual_do_live_diff_no_auto_refres.md)
- **Ideia de Origem:** [IDEIA-059: Modos de Efeito Visual do Live Diff no Auto-Refresh (Realce Fixo, Piscar Suave e Variantes)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-059)
- **Requisito Funcional:** [RF-049](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
