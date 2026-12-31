---
tipo: testes
rec: REC-037
titulo: Sugestão Automática da Condição `ON` em `JOIN` no Autocomplete SQL
ideia:
  - IDEIA-053
rf:
  - RF-042
status_homologacao: homologado
inicio_testes: 2026-12-28
conclusao_testes: 2026-12-28
atualizado: 2026-12-28
---
# Plano e Registro de Testes: Sugestão Automática da Condição `ON` em `JOIN` no Autocomplete SQL

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática / Lint (`npm run lint`) — 0 erros
- [x] Suíte de Testes (`npm test`) — 373/373 aprovados (`tests/pacoteV9Lote1.test.ts`: 18/18)
- [x] Build / Compilação (`npm run build`) — `vite build` + `tsc -p tsconfig.electron.json` sem erros

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | **Reabertura automática após confirmar `ON`:** em uma aba SQL com colunas em cache, digitar `select * from clientes c join pedidos p ` e aceitar a sugestão `on` no autocomplete. | O editor insere `on ` (com espaço) e reabre imediatamente o dropdown de sugestões exibindo condições de junção. | ✅ Aprovado |
| CT-02 | **Prioridade de FK explícita com aliases declarados:** em consulta envolvendo duas tabelas com chave estrangeira cadastrada (ex.: `ordens_de_servico ods join clientes c on `), verificar o topo do dropdown. | A condição baseada na FK explícita (`ods.cliente_id = c.id`) aparece em primeiro lugar com indicação `FK → clientes.id`. | ✅ Aprovado |
| CT-03 | **Heurística `*_id` / `id_*` sem FK explícita:** testar junção entre duas tabelas sem FK declarada, mas com colunas `ordem_servico_id`, `cliente_id` ou `id_cliente`. | Sugestões geradas usando os aliases declarados (ex.: `pg.ordem_servico_id = ods.id`, `nf.id_cliente = c.id`), sem duplicatas simétricas e sem sugerir `id = id`. | ✅ Aprovado |
| CT-04 | **Coluna-chave em comum:** em tabelas que compartilham a mesma coluna `cliente_id` (além da PK `id`), abrir o autocomplete após `ON `. | A condição `pg.cliente_id = ods.cliente_id` aparece como sugestão complementar com descrição `Coluna em comum → ...`. | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 28-12-2026 | **CT-01:** ao escolher uma tabela em `JOIN` (ex.: `ordens_de_servico_itens`), o editor inseria `ordens_de_servico_itens odsi` com o alias selecionado sem exibir automaticamente sugestões `ON` / condições de junção. Além disso, confirmar `on` antes de `\n;` / `\r\n;` omitia o espaço e avançava o cursor para a linha seguinte, `ON` não aparecia no topo em `post_join` sem prefixo e `rankAndTrim` reordenava condições `join_condition` alfabeticamente (quebrando a prioridade `FK → > Sugestão por coluna → > Coluna em comum →`). | (1) `computeAutocompleteInsertion` passa a retornar `reopenAutocomplete: true` e `pendingJoinOn: true` ao selecionar tabela/view/CTE em `JOIN` (preservando a seleção do alias do REC-036); (2) adicionados `getPostJoinOnAutocompleteResult` e `computePendingJoinOnInsertion` em `sqlAutocomplete.ts` (reexportados em `sqlTools.ts`) para exibir `ON <condição>` e `ON` sem sobrescrever o alias selecionado; (3) corrigido espaçamento/cursor de `ON` antes de `\n`/`\r\n` (`!/^[ \t]/.test(after)`), priorizado `ON` em `post_join` sem prefixo e preservada a hierarquia `FK → > Sugestão por coluna → > Coluna em comum →` em `rankAndTrim`; (4) integrado em `SqlEditorPane.tsx` e coberto em `tests/pacoteV9Lote1.test.ts`. | 🧪 Aguardando reteste |
| 28-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 4 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_037_sugestao_automatica_da_condicao_on_em_join_no_auto.md](../../recursos_implementados/rec_037_sugestao_automatica_da_condicao_on_em_join_no_auto.md)
- **Ideia de Origem:** [IDEIA-053: Sugestão Automática da Condição `ON` em `JOIN` no Autocomplete SQL](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-053)
- **Requisito Funcional:** [RF-042](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
