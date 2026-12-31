---
tipo: plano
rec: REC-052
titulo: Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados
criado: 2026-12-30
atualizado: 2026-12-30
---
# Plano de Desenvolvimento: Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e arquitetura (`shared`, `main`, `renderer`) | AGT-003 / AGT-004 | ✅ | — |
| 2 | Contratos compartilhados (`database.ts`, `gridEditability.ts`) | AGT-001 | ✅ | — |
| 3 | Builders parametrizados (`gridUpdateBuilder.ts`), 3 adaptadores e `connectionManager.ts` | AGT-001 | ✅ | — |
| 4 | Lógica pura de staging, preview SQL e segurança (`gridInlineEdit.ts`) | AGT-001 | ✅ | — |
| 5 | Store Zustand (`useQueryTabsStore.ts`), tokens CSS e UI (`ResultsGrid.tsx`, modais) | AGT-001 / AGT-005 | ✅ | — |
| 6 | Testes unitários (`Vitest`), `build`, `test` e `lint` | AGT-001 / AGT-002 | ✅ | — |
| 7 | Transição para `🧪 Em Testes` e homologação pelo usuário | AGT-002 / Usuário | 🧪 | — |

## Dependências Técnicas
- Reaproveitamento integral de `src/shared/gridEditability.ts`, `src/main/adapters/gridUpdateBuilder.ts`, `src/renderer/utils/gridInlineEdit.ts`, `src/renderer/components/GridSqlPreviewModal.tsx` e `src/renderer/components/GridPendingEditsModal.tsx` (entregues no `REC-050`).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Colisão temporária de chave única ao excluir e inserir no mesmo lote | Médio | Executar sempre na ordem `DELETE` → `UPDATE` → `INSERT` dentro da mesma transação |
| Envio acidental de `NULL` em colunas `DEFAULT` ou autoincrementais | Alto | Rastrear explicitamente `useDefaultColumns` nas linhas rascunho e omitir essas colunas da lista de colunas/valores do `INSERT` |
| Exclusão acidental em ambiente de Produção | Alto | Acionar confirmação reforçada (`REC-015`) no modal `GridSqlPreviewModal` sempre que houver exclusões pendentes em Produção |
| Uso de linha inserida sem chave gerada para um `UPDATE` posterior | Médio | Não fabricar PK fictícia em memória após salvar; orientar usuário a re-executar a consulta quando houver inserções |
| Regressão em testes da Fase 1 (`REC-050`) | Médio | Tornar novos campos opcionais e retrocompatíveis em contratos e estado de staging |

## Notas de Implementação
- Executar `npm run build`, `npm test` e `npm run lint` após concluir a codificação.
- Nenhum atributo `title="..."` nativo ou elemento `<select>` nativo deve ser adicionado.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_052_insercao_duplicacao_exclusao_linhas_grade.md](../../recursos_implementados/rec_052_insercao_duplicacao_exclusao_linhas_grade.md)
- **Ideia de Origem:** [IDEIA-061: Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-061)
- **Requisito Funcional:** [RF-057](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
