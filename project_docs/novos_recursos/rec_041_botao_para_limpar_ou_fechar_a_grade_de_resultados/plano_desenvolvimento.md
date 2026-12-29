---
tipo: plano
rec: REC-041
titulo: Botão para Limpar ou Fechar a Grade de Resultados da Aba no Editor SQL
criado: 2026-12-28
atualizado: 2026-12-28
---
# Plano de Desenvolvimento: Botão para Limpar ou Fechar a Grade de Resultados da Aba no Editor SQL

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Implementação em `panelLayout.ts`, store, settings, `ResultsGrid.tsx` e `App.tsx` | Agente | ✅ | — |
| 3 | Testes unitários, build e lint | Agente | ✅ | — |
| 4 | Homologação pelo usuário | Usuário / Agente | 🧪 | — |

## Dependências Técnicas
- Reutilização dos controles de layout e persistência em `src/renderer/utils/panelLayout.ts`.
- Integração com `clearTabResults` e estado transacional de `src/renderer/stores/useQueryTabsStore.ts`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Conflito de atalho com alternância de layout (`Ctrl+Shift+L` no `REC-032`) | Médio | Mantido `Ctrl+Shift+L` para orientação Editor/Grade e adotado `Ctrl+Shift+K` para limpar resultados |
| Perda de proporção ao recolher enquanto maximizado | Baixo | `collapseResultsForMode` preserva o `previous*Ratio` original quando `resultsMaximized` estiver ativo |
| Esquecimento de transação aberta após limpar grade | Médio | Aviso visual no estado vazio e selo na barra recolhida lembrando da transação pendente |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-058`.
- Ordem de entrega respeitada: `REC-041` implementado antes do `REC-042` para permitir parada limpa do auto-refresh dentro de `clearTabResults`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_041_botao_para_limpar_ou_fechar_a_grade_de_resultados.md](../../recursos_implementados/rec_041_botao_para_limpar_ou_fechar_a_grade_de_resultados.md)
- **Ideia de Origem:** [IDEIA-058: Botão para Limpar ou Fechar a Grade de Resultados da Aba no Editor SQL](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-058)
- **Requisito Funcional:** [RF-046](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
