---
tipo: especificacao
rec: REC-027
titulo: Sugestão Contextual de Aliases Declarados na Instrução no Autocomplete SQL
ideia:
  - IDEIA-043
rf:
  - RF-032
status: concluido
criado: 2026-12-21
atualizado: 2026-12-21
---
# Especificação: Sugestão Contextual de Aliases Declarados na Instrução no Autocomplete SQL

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-043`  
> **Requisito Funcional:** `RF-032`

## Visão Geral
Evolui o motor de autocomplete contextual do Editor SQL (`REC-016`) para detectar e sugerir os aliases declarados na instrução SQL ativa (`FROM`, `JOIN`, expressões `WITH`/CTEs e subconsultas derivadas ou correlacionadas) em todas as cláusulas de expressão (`SELECT`, `WHERE`, `ON`, `GROUP BY`, `ORDER BY`, `HAVING` e `SET`). Ao confirmar um alias, o editor insere automaticamente o identificador seguido de ponto (`.`, evitando duplicação caso já exista) e reabre imediatamente a lista de colunas daquele objeto. Além disso, consolida e exporta um analisador contextual compartilhado (`analyzeSqlStatements`) pronto para reuso direto pelo destaque de sintaxe semântico (`IDEIA-046` / `INB-008`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-032 | Sugestão contextual de aliases declarados na instrução no autocomplete SQL, com prioridade de prefixo sobre busca difusa de coluna, badge visual **Alias**, painel de detalhes de origem, fluxo acelerado pós-confirmação (`alias.`) e analisador contextual compartilhado | Alta |

## Requisitos Técnicos
- **Analisador contextual compartilhado (`src/renderer/utils/sqlAutocomplete.ts`, reexportado em `src/renderer/utils/sqlTools.ts`):**
  - Tipos exportados: `SqlAliasOrigin` (`'table' | 'cte' | 'subquery'`), `SqlAliasBinding`, `SqlScopeContext`, `SqlStatementContext`, `AutocompleteAliasDetail` e `AutocompleteInsertionResult`.
  - Adição do tipo `'alias'` em `AutocompleteItemKind` e metadado opcional `aliasMeta` em `AutocompleteItem`.
  - Enriquecimento de `TableReference` (`tableStart`, `tableEnd`, `aliasStart`, `aliasEnd`) e `CteDefinition` (`nameStart`, `nameEnd`) com offsets absolutos para reuso direto no destaque semântico (`IDEIA-046` / `INB-008`).
  - Exportação de `extractAliasesFromTables(tablesInScope, parentTablesInScope)` com deduplicação *case-insensitive* e sombreamento (*shadowing*) do escopo interno sobre o escopo pai.
  - Exportação de `analyzeSqlStatements(sql, contextItems, activeContext)` isolando instruções (delimitadas por `;` ou início de nova instrução), CTEs, ramos de operação de conjunto e pilha de escopos de subconsultas com `parentIndex`.
  - Atualização de `analyzeSqlAtCursor` para expor `aliasesInScope: SqlAliasBinding[]` apenas dentro da instrução sob o cursor.
- **Cláusulas aplicáveis e restrições de escopo:**
  - Aliases são sugeridos em `SELECT` (quando há tabelas no escopo interno ou pai), `WHERE`, `ON`, `GROUP BY`, `HAVING`, `ORDER BY`, `SET` e subconsultas correlacionadas.
  - Aliases **não** são sugeridos logo após `FROM`, `JOIN`, `post_from`, `post_join`, `update_target`, `insert_target`, `insert_columns`, `delete_from`, `statement_start`, `limit`, `fallback`, após ponto (`.`), ou dentro de comentários e literais de texto.
  - Aliases de outras instruções separadas por `;` (ou sem `;`) na mesma aba nunca vazam para a instrução ativa.
- **Priorização de ranking frente à busca difusa (`REC-022`):**
  - `fuzzyScore` continua atendendo aliases e colunas (mantendo busca estrita para palavras-chave e funções).
  - A ordenação em `rankAndTrim` compara `matchRank` primeiro (`0` exata < `1` prefixo < `2` início de segmento < `3` contígua < `4` difusa), garantindo que prefixo exato de alias (`proc` → `processo`, `rank 1`) apareça sempre acima de início de segmento (`zc3_processo`, `rank 2`) ou correspondência difusa de coluna (`ZC3_PROTOC`, `rank 4`).
  - Dentro do mesmo `matchRank`, `alias` tem precedência sobre `column` (em `ON`, `join_condition` por FK permanece no topo com peso `0`, seguido de `alias` com peso `1`).
  - Entre aliases, escopo interno (`isParentScope: false`) tem precedência sobre escopo externo correlacionado (`isParentScope: true`).
- **Fluxo acelerado pós-confirmação (`computeAutocompleteInsertion`):**
  - Ao confirmar um item com `kind === 'alias'`, insere `<alias>.` (respeitando delimitadores abertos `[`/`"`/`` ` `` e sem duplicar `.` caso o caractere imediatamente após o cursor já seja `.`) e sinaliza `reopenAutocomplete: true` para listar imediatamente as colunas do alias selecionado.
  - Demais categorias (`column`, `table`, `view`, `keyword`, `function`, `cte`, `schema`, `join_condition`) preservam `reopenAutocomplete: false`.
- **Bloqueio de falsos aliases:** palavras reservadas e *table hints* (ex.: `WITH (NOLOCK)`) permanecem bloqueados via `NON_ALIAS_KEYWORDS`.

## Interface / UX
- Tokens semânticos dedicados em `src/renderer/styles/tokens.css`:
  - Modo **Clean**: `--sql-alias: #7C3AED;` e `--sql-alias-bg: rgba(124, 58, 237, 0.12);`.
  - Modo **Dark**: `--sql-alias: #C084FC;` e `--sql-alias-bg: rgba(192, 132, 252, 0.16);`.
- Regras CSS em `src/renderer/styles/global.css` utilizam exclusivamente `var(--...)` (sem cores *hardcoded*).
- Na lista do autocomplete (`SqlEditorPane.tsx`), cada alias é exibido com ícone semântico (`Tag`), badge visual **Alias** e origem associada (ex.: `zc3010`, `public.clientes`, `CTE • resumo` ou `Subconsulta`).
- No painel lateral de detalhes, ao focar um alias, são exibidos nome, badge **Alias** com `<Tooltip>` oficial do Design System (proibido uso de `title=`), origem, declaração (`Cláusula FROM` / `Cláusula JOIN` / `Bloco WITH`), indicação de escopo correlacionado (quando aplicável), quantidade de colunas em cache e dica discreta do fluxo acelerado (`Enter`/`Tab` para inserir `<alias>.` e listar colunas).

## Critérios de Aceite
- [x] `IDEIA-043` promovida para `REC-027` (`RF-032`) com `especificacao.md` e `plano_desenvolvimento.md` preenchidos.
- [x] Analisador contextual compartilhado (`analyzeSqlStatements`, `extractAliasesFromTables`, offsets de tabela/alias/CTE) exportado em `src/renderer/utils/sqlTools.ts` e pronto para reuso por `IDEIA-046` (`INB-008`).
- [x] Aliases sugeridos nas cláusulas de expressão (`SELECT`, `WHERE`, `ON`, `GROUP BY`, `ORDER BY`, `HAVING`, `SET` e subconsultas correlacionadas), sem vazar entre instruções e sem aparecer logo após `FROM`/`JOIN`.
- [x] Prefixo exato de alias ranqueado acima de correspondência difusa de coluna (`REC-022`), preservando `join_condition` (FK) no topo em `ON`.
- [x] Badge visual **Alias**, painel de detalhes de origem com tokens CSS (Clean/Dark) e `<Tooltip>` oficial, e fluxo acelerado pós-confirmação (`alias.` + abertura imediata de colunas sem duplicar ponto).
- [x] Testes unitários no Vitest (`tests/sqlTools.test.ts`) e validações `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` verdes.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-016` (Autocomplete contextual inteligente no Editor SQL).
- `REC-022` (Busca parcial e difusa — *fuzzy matching* — no autocomplete SQL).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_027_autocomplete_aliases_contextuais.md](../../recursos_implementados/rec_027_autocomplete_aliases_contextuais.md)
- **Ideia de Origem:** [IDEIA-043: Sugestão Contextual de Aliases Declarados na Instrução no Autocomplete SQL](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-043)
- **Requisito Funcional:** [RF-032](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
