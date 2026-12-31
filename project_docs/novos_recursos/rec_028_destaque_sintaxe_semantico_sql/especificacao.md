---
tipo: especificacao
rec: REC-028
titulo: Destaque de Sintaxe Semântico e Contextual no Editor SQL
ideia:
  - IDEIA-046
rf:
  - RF-033
status: concluido
criado: 2026-12-21
atualizado: 2026-12-21
---
# Especificação: Destaque de Sintaxe Semântico e Contextual no Editor SQL

> **Esforço do Agente:** 🧠 High  
> **Ideia de Origem:** `IDEIA-046`  
> **Requisito Funcional:** `RF-033`

## Visão Geral
Evolui o destaque de sintaxe (*syntax highlighting*) do Editor SQL de uma coloração estritamente léxica para uma coloração **semântica e contextual**, inspirada no DBeaver, diferenciando visualmente cada elemento SQL segundo seu papel real na instrução: palavras-chave, tabelas/schemas/CTEs, aliases de tabela (em cor dedicada e estilo *itálico*), colunas, funções SQL, parâmetros (`:param`, `@param`, `$1`), operadores, delimitadores, literais de texto, números e comentários.

A solução reutiliza diretamente o analisador contextual compartilhado consolidado em `REC-027` (`analyzeSqlStatements` em `src/renderer/utils/sqlAutocomplete.ts`), garantindo coerência integral entre o que o editor colore e o que o autocomplete sugere, além de oferecer destaque suave de ocorrências do símbolo sob o cursor na instrução ativa, aviso sutil não bloqueante para aliases não declarados e alternância entre os modos **Semântico** (padrão) e **Clássico** nas Configurações do Sistema (`REC-009`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-033 | Destaque de sintaxe semântico e contextual no Editor SQL com tokens CSS para temas Clean e Dark, destaque de ocorrências sob o cursor na instrução ativa, sinalização sutil de alias não declarado sem bloqueio de execução e alternância Semântico/Clássico persistida nas Configurações | Alta |

## Requisitos Técnicos
- **Reaproveitamento obrigatório do analisador contextual compartilhado (`REC-027`):**
  - Consumo direto de `analyzeSqlStatements` (`src/renderer/utils/sqlAutocomplete.ts`, reexportado em `src/renderer/utils/sqlTools.ts`) para isolamento de instruções por `;` (ou início de nova instrução), mapeamento de CTEs (`WITH`), tabelas, schemas/bases, aliases e árvore plana de escopos de subconsultas (`SqlScopeContext` com `parentIndex`).
  - Enriquecimento não disruptivo de `TableReference` com offsets opcionais `schemaStart`, `schemaEnd`, `databaseStart` e `databaseEnd` para classificação precisa de qualificadores `schema.tabela` e `banco.schema.tabela`.
- **Motor de tokenização semântica (`src/renderer/utils/sqlSemanticHighlight.ts`, reexportado em `src/renderer/utils/sqlTools.ts`):**
  - Tipos exportados: `SqlSyntaxHighlightMode` (`'semantic' | 'classic'`), `SqlSemanticTokenType` (`'keyword' | 'table' | 'alias' | 'column' | 'function' | 'parameter' | 'operator' | 'delimiter' | 'string' | 'number' | 'comment' | 'plain'`), `SqlTokenWarning` (`'undeclared-alias'`), `SqlSemanticToken`, `SqlSemanticHighlightOptions`.
  - Funções exportadas: `tokenizeSqlSemantic(sql, options?)`, `tokenizeSqlByMode(sql, mode, options?)`, `applyCursorOccurrenceHighlight(tokens, cursorPos)` e `collectUndeclaredAliases(tokens)`.
  - Preservação integral e exata do texto original (`tokens.map((t) => t.value).join('') === sql`), mantendo compatibilidade retroativa com `tokenizeSql(sql)`.
  - **Regras semânticas principais:**
    - `keyword`: palavras-chave SQL (`SELECT`, `FROM`, `WHERE`, `JOIN`, `ON`, `GROUP BY`, `ORDER BY`, `HAVING`, `WITH`, `AS`, `CASE`, `WHEN`, `THEN`, `ELSE`, `END`, `UPDATE`, `SET`, `INSERT`, `INTO`, `VALUES`, `DELETE`, DDL e *table hints* como `NOLOCK`).
    - `table`: tabelas, views, CTEs e schemas/bases em `FROM`, `JOIN`, `UPDATE`, `INSERT [INTO]`, `WITH`, comandos DDL (`CREATE`/`ALTER`/`DROP`/`TRUNCATE`), qualificadores de função (`dbo.fn_calc(...)`) e referências diretas a tabelas/CTEs sem alias (`usuarios.id`, `resumo.total`).
    - `alias`: aliases declarados (`FROM zc3010 zc3`, `JOIN perfis AS p`, tabelas derivadas `(SELECT ...) sub`) e seus usos como qualificador (`zc3.zc3_filial`, `zc3.*`), inclusive em subconsultas correlacionadas herdadas de escopos ancestrais.
    - `column`: identificadores após `alias.`/`tabela.` (inclusive nomes coincidentes com palavras reservadas, como `u.key` ou `u.order`) e identificadores em cláusulas de expressão (`SELECT`, `WHERE`, `ON`, `GROUP BY`, `HAVING`, `ORDER BY`, `SET`, listas de colunas de `INSERT`/`WITH`).
    - `function`: chamadas de função por *lookahead* `(` (ex.: `COUNT(`, `SUM(`, `COALESCE(`, `CAST(`, `LEFT(`, funções customizadas) e funções nativas sem parênteses (`CURRENT_TIMESTAMP`, `CURRENT_DATE`, `CURRENT_TIME`), excluindo palavras-chave estruturais seguidas de `(` (`IN (`, `EXISTS (`, `WITH (`, `VALUES (`, `OVER (`) e alvos de `INSERT INTO tabela (`.
    - `parameter`: parâmetros nomeados e posicionais `:param` (sem conflitar com o operador de cast PostgreSQL `::`), `@param` / `@@var` e `$1`.
    - `operator`: operadores aritméticos, lógicos, de comparação, concatenação e JSON (`=`, `!=`, `<>`, `<=`, `>=`, `<`, `>`, `+`, `-`, `*`, `/`, `%`, `||`, `::`, `->`, `->>`, etc.).
    - `delimiter`: pontuação estrutural (`;`, `,`, `.`, `(`, `)`).
    - `string`, `number`, `comment`, `plain`: literais de texto (incluindo `N'...'` e escape `''`), números (inteiros, decimais, notação científica e hex), comentários (`--` e `/* ... */`) e espaços/quebras.
- **Destaque de ocorrências sob o cursor (`applyCursorOccurrenceHighlight`):**
  - Ao posicionar o cursor sobre um símbolo elegível (`alias`, `column`, `table` ou `parameter`) com pelo menos 2 ocorrências na instrução ativa, destaca suavemente todas as ocorrências daquele mesmo símbolo exclusivamente dentro da instrução corrente (sem vazar entre instruções separadas por `;`).
  - Memoização em duas camadas em `SqlEditorPane.tsx` (tokenização base memoizada por `[sql, syntaxHighlightMode]` e realce de ocorrências em O(n) memoizado por `[baseTokens, cursorPos, syntaxHighlightMode]`), garantindo fluidez na movimentação do cursor.
- **Validação semântica leve (alias não declarado):**
  - Quando um qualificador `xyz.coluna` não corresponde a nenhum alias, tabela, CTE ou schema declarado no escopo atual ou ancestral da instrução (e não é schema de função ou alvo DDL), recebe `warning: 'undeclared-alias'`, exibindo sublinhado ondulado discreto sem jamais bloquear a execução da consulta.
- **Persistência em Configurações (`REC-009` / `useSettingsStore.ts`):**
  - Novo campo `editor.syntaxHighlightMode: 'semantic' | 'classic'` com valor padrão `'semantic'`, sanitização segura em `sanitizeSettings`, persistência em `localStorage`, inclusão na exportação/importação de preferências e restauração padrão por seção/global.

## Interface / UX
- **Tokens CSS semânticos (`src/renderer/styles/tokens.css`):**
  - Definição completa e paritária nos modos **Clean** (`:root`) e **Dark** (`[data-theme='dark']`): `--sql-keyword`, `--sql-table`, `--sql-alias`, `--sql-alias-bg`, `--sql-column`, `--sql-function`, `--sql-parameter`, `--sql-operator`, `--sql-delimiter`, `--sql-string`, `--sql-number`, `--sql-comment`, `--sql-identifier`, `--sql-occurrence-bg`, `--sql-occurrence-border`, `--sql-warning-underline`, `--sql-warning-bg`.
  - Zero cores *hardcoded* em `src/renderer/styles/global.css` ou componentes React.
  - Estilo de `alias` em *itálico* (`font-style: italic`) e destaque de ocorrências/avisos aplicados via `background`, `box-shadow: inset` e `text-decoration: underline wavy` (zero deslocamento horizontal ou vertical de caracteres em relação ao `<textarea>` sobreposto).
- **Indicador discreto de alias não declarado (`SqlEditorPane.tsx`):**
  - Quando há aliases não declarados no modo Semântico, exibe pílula informativa sutil acompanhada do componente `<Tooltip>` oficial do Design System (proibido `title=`), esclarecendo os aliases pendentes sem bloquear a execução.
- **Configurações do Sistema (`SettingsModal.tsx` — seção Editor SQL & Formatador):**
  - Controle segmentado **Destaque de sintaxe** com opções **Semântico** (padrão) e **Clássico**, com `<Tooltip>` oficial e atualização imediata da caixa **Pré-visualização ao vivo** (que passa a refletir tanto o estilo do formatador quanto o modo de destaque de sintaxe).
  - Catálogo de busca (`settingsSearch.ts`) enriquecido com termos como `sintaxe`, `semântico`, `destaque`, `cores`, `aliases` e `realce`.

## Critérios de Aceite
- [x] `IDEIA-046` promovida para `REC-028` (`RF-033`) com `especificacao.md`, `plano_desenvolvimento.md` e `testes.md`.
- [x] Reaproveitamento direto do analisador contextual compartilhado (`analyzeSqlStatements`) consolidado em `REC-027`.
- [x] Tokens CSS semânticos completos (`keyword`, `table`, `alias` em itálico, `column`, `function`, `parameter`, `operator`, `delimiter`, `string`, `number`, `comment`) com paridade Clean e Dark e zero cores *hardcoded*.
- [x] Destaque suave de ocorrências do símbolo sob o cursor restrito à instrução ativa e sublinhado sutil para alias não declarado sem bloquear execução.
- [x] Alternância **Semântico** (padrão) / **Clássico** em Configurações (`REC-009`, seção Editor SQL & Formatador) persistida em `useSettingsStore.ts` com pré-visualização ao vivo.
- [x] Cobertura de testes unitários no Vitest (`tests/sqlTools.test.ts` e `tests/settingsStore.test.ts`) e validações `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` verdes.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-027` (Analisador contextual compartilhado de aliases, CTEs, escopos e instruções).
- `REC-009` (Tela de Configurações do Sistema e `useSettingsStore.ts`).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_028_destaque_sintaxe_semantico_sql.md](../../recursos_implementados/rec_028_destaque_sintaxe_semantico_sql.md)
- **Ideia de Origem:** [IDEIA-046: Destaque de Sintaxe Semântico e Contextual no Editor SQL (Tabelas, Aliases, Colunas e Delimitadores)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-046)
- **Requisito Funcional:** [RF-033](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
