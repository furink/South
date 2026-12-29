---
tipo: plano
rec: REC-028
titulo: Destaque de Sintaxe Semântico e Contextual no Editor SQL
criado: 2026-12-21
atualizado: 2026-12-21
---
# Plano de Desenvolvimento: Destaque de Sintaxe Semântico e Contextual no Editor SQL

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Promoção da `IDEIA-046` e especificação técnica (`REC-028` / `RF-033`) | Agente (`AGT-004`) | ✅ | — |
| 2 | Extensão de offsets de schema/banco em `sqlAutocomplete.ts` e motor semântico em `sqlSemanticHighlight.ts` reutilizando `analyzeSqlStatements` | Agente (`AGT-004`) | ✅ | — |
| 3 | Tokens CSS semânticos (Clean/Dark) em `tokens.css` e classes sem deslocamento de caret em `global.css` | Agente (`AGT-004`) | ✅ | — |
| 4 | Persistência de `syntaxHighlightMode` em `useSettingsStore.ts`, busca em `settingsSearch.ts`, UI em `SettingsModal.tsx`, `SqlEditorPane.tsx` e `DestructiveGuardModal.tsx` | Agente (`AGT-004`) | ✅ | — |
| 5 | Testes unitários em `tests/sqlTools.test.ts` e `tests/settingsStore.test.ts`, validações (`lint`, `typecheck`, `test`, `build`) e transição para `🧪 Em Testes` | Agente (`AGT-004`) | ✅ | — |
| 6 | Homologação funcional pelo usuário | Usuário | ⬜ | — |

## Dependências Técnicas
- Analisador contextual compartilhado `analyzeSqlStatements` (`src/renderer/utils/sqlAutocomplete.ts` — `REC-027`).
- Store de configurações persistidas (`src/renderer/stores/useSettingsStore.ts` — `REC-009`).
- Design System oficial (`src/renderer/styles/tokens.css`, `src/renderer/styles/global.css`, `Tooltip`, `SearchableSelect`).
- Nenhuma biblioteca externa adicional.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Desalinhamento entre o `<pre>` de destaque e o `<textarea>` transparente | Alto | Não aplicar `padding`, `margin` ou `border` nos `<span>` internos; usar apenas `color`, `font-style`, `font-weight`, `background`, `box-shadow: inset` e `text-decoration` |
| Falso positivo de alias não declarado em `schema.funcao(...)`, DDL (`DROP TABLE dbo.x`) ou cast PostgreSQL `::tipo` | Médio | *Lookahead* para chamadas de função, detecção explícita de alvos DDL/EXEC, e tokenização prioritária de `::` antes de `:param` |
| Reprocessamento pesado ao navegar com setas no editor | Médio | Separação em duas camadas memoizadas: tokenização semântica por `[sql, mode]` e realce de ocorrências sob o cursor em O(n) por `[baseTokens, cursorPos]` |
| Quebra de compatibilidade com chamadas legadas de `tokenizeSql(sql)` | Médio | Manter assinatura e comportamento clássico de `tokenizeSql(sql)` intactos e expor `tokenizeSqlSemantic` / `tokenizeSqlByMode` |
| Vazamento de cores *hardcoded* ou uso de `title=` / `<select>` nativos | Baixo | Declarar todas as cores em `tokens.css` (Clean e Dark), consumir via `var(--...)` em `global.css`, usar exclusivamente `<Tooltip>` e controles do Design System, validando via testes |

## Notas de Implementação
- Recurso promovido a partir de `IDEIA-046` na branch `feature/pacote-atualizacoes-v8`.
- Reaproveita integralmente `analyzeSqlStatements` (CTEs, tabelas, aliases, subconsultas correlacionadas e isolamento por `;`) consolidado em `REC-027` (`INB-007`).

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_028_destaque_sintaxe_semantico_sql.md](../../recursos_implementados/rec_028_destaque_sintaxe_semantico_sql.md)
- **Ideia de Origem:** [IDEIA-046: Destaque de Sintaxe Semântico e Contextual no Editor SQL (Tabelas, Aliases, Colunas e Delimitadores)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-046)
- **Requisito Funcional:** [RF-033](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
