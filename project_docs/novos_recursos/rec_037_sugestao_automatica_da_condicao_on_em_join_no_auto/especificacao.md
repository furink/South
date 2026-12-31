---
tipo: especificacao
rec: REC-037
titulo: Sugestão Automática da Condição `ON` em `JOIN` no Autocomplete SQL
ideia:
  - IDEIA-053
rf:
  - RF-042
status: concluido
criado: 2026-12-28
atualizado: 2026-12-28
---
# Especificação: Sugestão Automática da Condição `ON` em `JOIN` no Autocomplete SQL

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-053`  
> **Requisito Funcional:** `RF-042`

## Visão Geral
Complementa a criação automática de aliases (`REC-036`) oferecendo sugestões automáticas da condição de junção em cláusulas `JOIN ... ON` no Editor SQL. Além de manter sugestões baseadas em chaves estrangeiras explícitas (`FK`) no topo, o autocomplete passa a aplicar heurísticas de nomes de coluna em português e inglês (`*_id` / `id_*` e colunas-chave em comum) utilizando os aliases já declarados na instrução.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-042 | Sugerir automaticamente condições `ON` em cláusulas `JOIN` combinando metadados de FK explícita (prioridade máxima) e heurísticas de correspondência de colunas (`*_id` / `id_*` e colunas-chave compartilhadas), usando sempre os aliases declarados na instrução | Média |

## Requisitos Técnicos
- Evoluir `buildForeignKeyJoinSuggestions` em `src/renderer/utils/sqlAutocomplete.ts`:
  - Manter sugestões de FK explícita (`col.isForeignKey && col.foreignKeyTarget`) como primeiro nível de prioridade.
  - Adicionar singularização leve PT/EN (`clientes` → `cliente`, `ordens` → `ordem`, `itens` → `item`, `pedidos` → `pedido`, `categories` → `category`, remoção de `s` final).
  - Detectar FK implícita por nome de coluna (`<tabela>_id`, `<singular>_id`, `id_<tabela>`, `id_<singular>` e variantes de tabelas compostas como `ordens_de_servico` ↔ `ordem_servico_id` / `id_ordem_servico`) combinando com a PK ou coluna `id` da tabela alvo.
  - Detectar coluna-chave compartilhada entre duas tabelas quando ambas possuem a mesma coluna no padrão `*_id` ou `id_*`, nunca gerando falso positivo em `id = id` isolado.
  - Deduplicar pares simétricos (`a.x = b.y` e `b.y = a.x`) e utilizar sempre `ref.alias || ref.table`.
- Em `computeAutocompleteInsertion`, ao selecionar a palavra-chave `ON` no contexto `post_join`, inserir espaço após `ON` (quando ausente) e retornar `reopenAutocomplete: true` para exibir imediatamente as sugestões de condição `ON`.

## Interface / UX
- As sugestões continuam exibidas no dropdown padrão do autocomplete do Editor SQL com o tipo visual de condição de junção e descrição clara da origem (`FK → tabela.coluna`, `Sugestão por coluna → tabela.coluna`, `Coluna em comum → tabela.coluna`).

## Critérios de Aceite
- [x] Chaves estrangeiras explícitas têm prioridade máxima sobre heurísticas de nome.
- [x] Heurísticas `*_id` / `id_*` funcionam para nomes em PT/EN e tabelas compostas usando os aliases declarados.
- [x] Colunas `*_id` / `id_*` em comum são sugeridas sem gerar falso positivo para `id = id`.
- [x] Deduplicação simétrica evita condições duplicadas em ordens invertidas.
- [x] Selecionar `ON` após um `JOIN` insere espaço e reabre o autocomplete com as sugestões de junção.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-027` (aliases declarados em escopo em `sqlAutocomplete.ts`)
- `REC-036` (criação automática de alias de tabela ao selecionar sugestão em `FROM`/`JOIN`)

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_037_sugestao_automatica_da_condicao_on_em_join_no_auto.md](../../recursos_implementados/rec_037_sugestao_automatica_da_condicao_on_em_join_no_auto.md)
- **Ideia de Origem:** [IDEIA-053: Sugestão Automática da Condição `ON` em `JOIN` no Autocomplete SQL](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-053)
- **Requisito Funcional:** [RF-042](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
