---
tipo: plano
rec: REC-033
titulo: Atalho Ctrl+/ para Comentar e Descomentar Linhas no Editor SQL
criado: 2026-12-28
atualizado: 2026-12-28
---
# Plano de Desenvolvimento: Atalho Ctrl+/ para Comentar e Descomentar Linhas no Editor SQL

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | AGT-001 | ✅ | — |
| 2 | Implementar utilitário puro `sqlCommentToggle.ts` e tipo `comment` em `sqlEditorHistory.ts` | AGT-001 | ✅ | — |
| 3 | Integrar atalhos em `SqlEditorPane.tsx` | AGT-001 | ✅ | — |
| 4 | Adicionar testes unitários em `tests/sqlCommentToggle.test.ts` | AGT-001 | ✅ | — |
| 5 | Validar `lint`, `test` e `build` e mover para `🧪 Em Testes` | AGT-001 | ✅ | — |
| 6 | Homologação pelo usuário | Usuário | 🔄 | — |

## Dependências Técnicas
- `src/renderer/utils/sqlEditorHistory.ts` (`SqlHistoryEditKind`)
- `src/renderer/components/SqlEditorPane.tsx` (`handleEditorKeyDown`)

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Teclado ABNT2 no Windows gerar `e.code` ou `e.key` divergente com `Ctrl+/` | Médio | Aceitar `e.key === '/'`, `e.code === 'Slash'`, `e.code === 'NumpadDivide'` e fallback `Ctrl+;` |
| Seleção abrangendo quebra de linha final incluir linha seguinte indesejada | Baixo | Quando `selectionEnd > selectionStart` e o fim estiver na coluna 0, recuar uma linha no intervalo alvo |
| Perda de seleção ou abertura de autocomplete após alternância | Baixo | Fechar autocomplete explicitamente e restaurar `setSelectionRange` via `requestAnimationFrame` |

## Notas de Implementação
- Recurso promovido a partir da `IDEIA-049` no Lote 5 da branch `feature/pacote-atualizacoes-v8`.
- Mantém separação estrita: lógica de manipulação textual isolada em utilitário puro testável com Vitest.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_033_atalho_ctrl_para_comentar_e_descomentar_linhas_no.md](../../recursos_implementados/rec_033_atalho_ctrl_para_comentar_e_descomentar_linhas_no.md)
- **Ideia de Origem:** [IDEIA-049: Atalho Ctrl+/ para Comentar e Descomentar Linhas no Editor SQL](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-049)
- **Requisito Funcional:** [RF-038](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
