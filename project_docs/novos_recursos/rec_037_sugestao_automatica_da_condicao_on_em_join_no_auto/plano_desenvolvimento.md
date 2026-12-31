---
tipo: plano
rec: REC-037
titulo: Sugestão Automática da Condição `ON` em `JOIN` no Autocomplete SQL
criado: 2026-12-28
atualizado: 2026-12-28
---
# Plano de Desenvolvimento: Sugestão Automática da Condição `ON` em `JOIN` no Autocomplete SQL

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Evolução de `buildForeignKeyJoinSuggestions` e reabertura após `ON` em `sqlAutocomplete.ts` | Agente | ✅ | — |
| 3 | Testes unitários (`tests/pacoteV9Lote1.test.ts`), build, lint e liberação para testes | Agente | ✅ | — |
| 4 | Homologação pelo usuário | Usuário | 🧪 | — |

## Dependências Técnicas
- Reaproveitamento de `lookupCachedColumnsForTable`, `parseForeignKeyTarget` e `computeAutocompleteInsertion` em `src/renderer/utils/sqlAutocomplete.ts`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Sugestões espúrias em `id = id` | Médio | Restringir correspondência por coluna em comum exclusivamente a padrões `*_id` e `id_*` |
| Duplicação de condições simétricas | Baixo | Canonicalizar a chave de deduplicação ordenando os dois lados da igualdade |
| Ausência de metadados em cache | Baixo | Reaproveitar silenciosamente os metadados já cacheados sem bloquear o autocomplete |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-053` no Lote 1 da branch `feature/pacote-atualizacoes-v9`, acoplado à `REC-036`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_037_sugestao_automatica_da_condicao_on_em_join_no_auto.md](../../recursos_implementados/rec_037_sugestao_automatica_da_condicao_on_em_join_no_auto.md)
- **Ideia de Origem:** [IDEIA-053: Sugestão Automática da Condição `ON` em `JOIN` no Autocomplete SQL](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-053)
- **Requisito Funcional:** [RF-042](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
