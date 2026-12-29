---
tipo: plano
rec: REC-046
titulo: Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção)
criado: 2026-12-29
atualizado: 2026-12-29
---
# Plano de Desenvolvimento: Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | AGT-003 / AGT-005 | ✅ | — |
| 2 | Implementar utilitários puros `gridSelection.ts` e `gridCopy.ts` | AGT-001 | 🔄 | — |
| 3 | Integrar modos de cursor, Pan temporário e menu de cópia em `ResultsGrid.tsx` | AGT-001 / AGT-005 | ⬜ | — |
| 4 | Adicionar tokens CSS e estilos para Clean e Dark | AGT-005 | ⬜ | — |
| 5 | Criar testes unitários e validar build/test/lint | AGT-001 | ⬜ | — |
| 6 | Liberar para testes e homologação | AGT-002 / Usuário | ⬜ | — |

## Dependências Técnicas
- Componentes existentes: `src/renderer/components/ResultsGrid.tsx` e `src/renderer/components/Tooltip.tsx`.
- Estilos globais e tokens: `src/renderer/styles/tokens.css` e `src/renderer/styles/global.css`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Conflito entre arraste de seleção/Pan e seleção nativa de texto | Médio | Desabilitar `user-select` apenas nos modos Pan e Seleção (e durante Pan temporário) |
| Acionamento de `Espaço` enquanto o usuário digita fora da grade | Médio | Ignorar `Espaço` quando o foco estiver em `input`, `textarea`, `select` ou elemento `contentEditable` |
| Escape incorreto em cláusulas `IN (...)` ou `INSERT` | Baixo | Cobrir aspas simples, números, booleanos, datas e nulos com testes unitários |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-013` no Lote 1 do pacote `feature/pacote-atualizacoes-v3`.
- Implementado em conjunto com `REC-047` (`IDEIA-014`).

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_046_modos_cursor_grade_resultados.md](../../recursos_implementados/rec_046_modos_cursor_grade_resultados.md)
- **Ideia de Origem:** [IDEIA-013: Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção)](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-013)
- **Requisito Funcional:** [RF-051](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
