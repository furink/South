---
tipo: testes
rec: REC-016
titulo: Autocomplete Contextual Inteligente no Editor SQL (Cláusula, Aliases e Blindagem de Cursor)
ideia:
  - IDEIA-020
rf:
  - RF-021
status_homologacao: homologado
inicio_testes: 2026-12-18
conclusao_testes: 2026-12-18
atualizado: 2026-12-18
---
# Plano e Registro de Testes: Autocomplete Contextual Inteligente no Editor SQL (Cláusula, Aliases e Blindagem de Cursor)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática ESLint (`npm run lint`) — 0 erros
- [x] Verificação de Tipos TypeScript (`npm run typecheck`) — 0 erros (Renderer e Electron Main)
- [x] Suíte de Testes Unitários Vitest (`npm test`) — 26 arquivos, 171 testes aprovados (incluindo `tests/sqlAutocomplete.test.ts` com 19 cenários orientados a marcador de cursor `|`, cache sob demanda, adaptadores, `BUG-001` e contratos IPC em `tests/ipcContracts.test.ts`)
- [x] Compilação de Produção (`npm run build`: `build:renderer` + `build:electron`) — 0 erros

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | **Sugestões por cláusula no cursor:** No Editor SQL, acionar `Ctrl+Espaço` em editor vazio, após `SELECT ` sem `FROM`, em `SELECT | FROM tabela` e após `FROM `, `JOIN `, `WHERE `, `GROUP BY `, `ORDER BY ` e `UPDATE tabela SET ` | ✅ Aprovado | ⬜ Pendente |
| CT-02 | **Resolução de tabelas, aliases e `<alias>.`:** Digitar `SELECT c.` ou `SELECT p.` em consulta com `FROM clientes c INNER JOIN pedidos p` (sem precisar pressionar `Ctrl+Espaço` após o ponto) | O popup abre automaticamente ao digitar `.`, exibindo exclusivamente as colunas da tabela associada ao alias, com ícone por categoria (incluindo `PK`/`FK`) e tipo de dado discreto ao lado; ao confirmar com `Enter` ou `Tab`, substitui apenas o trecho após o ponto | ✅ Aprovado |
| CT-03 | **Painel lateral de detalhes da coluna (Fase 2):** Navegar com `↑`/`↓` pelas colunas sugeridas no popup | O painel lateral acompanha o item selecionado exibindo nome da coluna, badges `PK`/`FK`, tipo de dado (incluindo tamanho/precisão), tabela/esquema de origem, nulabilidade, valor padrão e tabela referenciada (quando `FK`) | ✅ Aprovado |
| CT-04 | **Sugestão de condição `ON` por chave estrangeira (Fase 2):** Digitar `SELECT * FROM clientes c INNER JOIN pedidos p ON ` e acionar `Ctrl+Espaço` | O motor sugere automaticamente a condição de junção baseada em `FK` (ex.: `p.cliente_id = c.id`) no topo da lista, inserindo a expressão completa ao confirmar | ✅ Aprovado |
| CT-05 | **CTEs (`WITH`) e subqueries (Fase 2):** Escrever `WITH ativos AS (SELECT id, nome FROM clientes) SELECT a.` e uma subquery correlacionada `WHERE EXISTS (SELECT 1 FROM pedidos p WHERE p.cliente_id = c.)` | A CTE `ativos` aparece em `FROM`, `a.` lista `id` e `nome` com tipos inferidos, e a subquery correlacionada resolve `c.` a partir do escopo pai mantendo o escopo interno prioritário | ✅ Aprovado |
| CT-06 | **Blindagem para múltiplas consultas sem `;`:** Escrever duas consultas em linhas consecutivas sem `;` (`SELECT * FROM clientes c` seguido de `SELECT ` + `FROM pedidos p`) e acionar sugestões na segunda consulta | Apenas colunas de `pedidos` (`p`) são sugeridas na segunda consulta; tabelas e aliases da primeira consulta não vazam | ✅ Aprovado |
| CT-07 | **Blindagem para `NOLOCK`, table hints, delimitadores e comentários/strings:** Testar `SELECT z. FROM [dbo].[ZCB010] z WITH (NOLOCK)`, `FROM ZCB010 (NOLOCK)`, `"public"."clientes"` e `` `loja`.`pedidos` ``, além de posicionar o cursor dentro de `'texto'` e `-- comentário` | `WITH` e `NOLOCK` nunca são interpretados como aliases; delimitadores `[...]`, `"..."` e `` `...` `` são resolvidos corretamente; o popup não aparece dentro de comentários ou strings literais | ✅ Aprovado |
| CT-08 | **Cache sob demanda integrado ao `REC-013`:** Alternar a base/esquema ativo da aba no seletor de contexto e referenciar tabelas da nova base no Editor SQL | Um indicador sutil de carregamento é exibido enquanto as colunas são obtidas sob demanda via IPC; chamadas repetidas usam o cache isolado por `(connectionId, database, schema, table)` sem travar bancos extensos | ✅ Aprovado |
| CT-09 | **Posicionamento dinâmico no cursor (`BUG-001`):** Acionar sugestões na primeira linha, em linhas intermediárias, próximo à borda inferior, próximo à borda direita e após rolar o editor | O popup surge logo abaixo da linha do cursor acompanhando a rolagem, inverte automaticamente para cima (*flip*) próximo à borda inferior e ajusta o deslocamento horizontal próximo à borda direita | ✅ Aprovado |
| CT-10 | **Paridade visual (Clean, Dark e Modo Dev) e blindagem de UI:** Alternar entre modos Clean, Dark e Dev com o popup e o painel de detalhes abertos | Contraste legível em todos os modos usando exclusivamente tokens CSS, sem tooltips nativos (`title=`) e sem exposição de termos internos na interface | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 18-12-2026 | Correção preventiva em `SqlEditorPane.tsx`: removida duplicação residual de `.south-tx-controls` dentro de `.south-sql-code-area` que interferia na camada do editor | `src/renderer/components/SqlEditorPane.tsx` | ✅ Resolvido |
| 18-12-2026 | Blindagem adicional para identificador delimitado ainda aberto no cursor (ex.: `SELECT z.[ZCB_\| FROM [dbo].[ZCB010] z`) para evitar captura indevida do `FROM` subsequente | `src/renderer/utils/sqlAutocomplete.ts` | ✅ Resolvido |
| 18-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 10 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_016_autocomplete_contextual_inteligente.md](../../recursos_implementados/rec_016_autocomplete_contextual_inteligente.md)
- **Ideia de Origem:** [IDEIA-020: Autocomplete Contextual Inteligente no Editor SQL (Cláusula, Aliases e Blindagem de Cursor)](../../novas_ideias/registro_ideias.md#ideia-020)
- **Requisito Funcional:** [RF-021](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
