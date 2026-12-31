---
tipo: plano
rec: REC-035
titulo: Aviso no Autocomplete SQL quando nenhuma base de dados estiver selecionada
criado: 2026-12-28
atualizado: 2026-12-28
---
# Plano de Desenvolvimento: Aviso no Autocomplete SQL quando nenhuma base de dados estiver selecionada

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | AGT-001 | ✅ | — |
| 2 | Estender motor em `sqlAutocomplete.ts` (cross-database, `USE`, qualificador, estado vazio, gatilho não-intrusivo) | AGT-001 | ✅ | — |
| 3 | Atualizar `SqlEditorPane.tsx` e `global.css` (`"Selecionar base"`, seleção inline, banner e estado vazio) | AGT-001 | ✅ | — |
| 4 | Adicionar testes unitários e atualizar `activeDatabaseContext.test.ts` | AGT-001 | ✅ | — |
| 5 | Validar `lint`, `test` e `build` e mover para `🧪 Em Testes` | AGT-001 | ✅ | — |
| 6 | Homologação pelo usuário | Usuário | 🔄 | — |

## Dependências Técnicas
- `src/renderer/utils/sqlAutocomplete.ts`
- `src/renderer/utils/sqlTools.ts` (reexportação de tipos e helpers)
- `src/renderer/components/SqlEditorPane.tsx`
- `src/renderer/styles/global.css`

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Cores hardcoded quebrarem o teste de tokens CSS em `activeDatabaseContext.test.ts` | Médio | Usar exclusivamente tokens CSS (`--color-warning`, `--color-warning-bg`, `--color-border-subtle`, etc.) |
| Falso positivo de aviso em `SELECT` / `WITH` inicial | Médio | Controlar exibição via `autocompleteTrigger` (`auto` vs `manual`) e `isMetadataDependentContext` |
| Detecção equivocada de `USE` dentro de string ou comentário | Baixo | Scanner léxico leve que ignora `--`, `/* ... */` e strings antes de procurar `USE <banco>` |

## Notas de Implementação
- Recurso promovido a partir da `IDEIA-048` no Lote 6 da branch `feature/pacote-atualizacoes-v8`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_035_aviso_no_autocomplete_sql_quando_nenhuma_base_de_d.md](../../recursos_implementados/rec_035_aviso_no_autocomplete_sql_quando_nenhuma_base_de_d.md)
- **Ideia de Origem:** [IDEIA-048: Aviso no Autocomplete SQL quando nenhuma base de dados estiver selecionada](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-048)
- **Requisito Funcional:** [RF-040](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
