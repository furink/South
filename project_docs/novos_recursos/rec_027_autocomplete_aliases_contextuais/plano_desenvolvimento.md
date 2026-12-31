---
tipo: plano
rec: REC-027
titulo: Sugestão Contextual de Aliases Declarados na Instrução no Autocomplete SQL
criado: 2026-12-21
atualizado: 2026-12-21
---
# Plano de Desenvolvimento: Sugestão Contextual de Aliases Declarados na Instrução no Autocomplete SQL

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Promoção e especificação técnica (`REC-027` / `RF-032`) | Agente (`AGT-001`) | ✅ | — |
| 2 | Analisador contextual compartilhado (`analyzeSqlStatements`), extração/ranking de aliases e helper `computeAutocompleteInsertion` | Agente (`AGT-001`) | ✅ | — |
| 3 | Tokens CSS Clean/Dark, badge **Alias**, painel de detalhes e fluxo acelerado em `SqlEditorPane.tsx` | Agente (`AGT-001`) | ✅ | — |
| 4 | Testes unitários em `tests/sqlTools.test.ts` | Agente (`AGT-001`) | ✅ | — |
| 5 | Validações (`lint`, `typecheck`, `test`, `build`) e transição para `🧪 Em Testes` | Agente (`AGT-001`) | ✅ | — |
| 6 | Homologação funcional pelo usuário | Usuário | ⬜ | — |

## Dependências Técnicas
- Motor de autocomplete contextual existente (`src/renderer/utils/sqlAutocomplete.ts` e `src/renderer/utils/sqlTools.ts` — `REC-016` e `REC-022`).
- Design System oficial (`src/renderer/styles/tokens.css`, `src/renderer/styles/global.css` e componente `Tooltip`).
- Nenhuma dependência externa adicional.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Duplicação de ponto `.` ao confirmar alias antes de `.` existente | Médio | Helper puro `computeAutocompleteInsertion` verifica `after.startsWith('.')` e apenas avança o cursor para logo após o `.` existente |
| Vazamento de aliases entre múltiplas instruções na mesma aba | Alto | Uso de `splitStatementsWithBounds` + `selectActiveStatement` e testes específicos com `;` e sem `;` |
| Falso positivo de alias com *table hints* (`WITH (NOLOCK)`) ou palavras reservadas | Médio | Reaproveitamento integral de `NON_ALIAS_KEYWORDS` e `skipTableHints` já consolidados no parser |
| Regressão no ranking de `REC-016` / `REC-022` (ex.: `join_condition` em `ON`) | Médio | `matchRank` avaliado primeiro, seguido de `kindOrder` específico por cláusula (`join_condition: 0`, `alias: 1` em `ON`; `alias: 0`, `column: 1` nas demais cláusulas de expressão) |
| Violação de tokens CSS ou uso indevido de `title=` | Baixo | Cores declaradas exclusivamente em `tokens.css` (Clean/Dark), consumidas via `var(--...)` em `global.css`, e `<Tooltip>` oficial em `SqlEditorPane.tsx` |

## Notas de Implementação
- Recurso promovido a partir de `IDEIA-043` na branch `feature/pacote-atualizacoes-v8`.
- O contrato `analyzeSqlStatements` (com `ctes`, `tables`, `aliases` e `scopes` com offsets) foi desenhado para reuso direto pelo destaque semântico (`IDEIA-046` / `INB-008`), evitando duplicação de lógica de parsing.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_027_autocomplete_aliases_contextuais.md](../../recursos_implementados/rec_027_autocomplete_aliases_contextuais.md)
- **Ideia de Origem:** [IDEIA-043: Sugestão Contextual de Aliases Declarados na Instrução no Autocomplete SQL](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-043)
- **Requisito Funcional:** [RF-032](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
