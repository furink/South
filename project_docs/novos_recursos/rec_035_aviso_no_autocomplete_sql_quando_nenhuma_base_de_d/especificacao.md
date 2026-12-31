---
tipo: especificacao
rec: REC-035
titulo: Aviso no Autocomplete SQL quando nenhuma base de dados estiver selecionada
ideia:
  - IDEIA-048
rf:
  - RF-040
status: concluido
criado: 2026-12-28
atualizado: 2026-12-28
---
# Especificação: Aviso no Autocomplete SQL quando nenhuma base de dados estiver selecionada

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-048`  
> **Requisito Funcional:** `RF-040`

## Visão Geral
Oferecer uma experiência orientativa, acionável e não-intrusiva no autocomplete contextual do Editor SQL quando nenhuma base de dados estiver selecionada (e não houver base padrão configurada na conexão), acompanhada de sinalização preventiva na toolbar, sugestões *cross-database* em `FROM`/`JOIN` e reaproveitamento do estado vazio para outros bloqueios reais do editor.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-040 | Aviso no Autocomplete SQL quando nenhuma base de dados estiver selecionada, com seleção inline, sinalização preventiva na toolbar, sugestão *cross-database* e estados vazios orientativos | Alta |

## Requisitos Técnicos
- **Sinalização preventiva na toolbar (`src/renderer/components/SqlEditorPane.tsx`):**
  - `formatActiveDatabaseTriggerLabel` passa a retornar `{ primary: 'Selecionar base', isCustom: false, needsSelection: true }` quando `effectiveActiveDatabase` estiver vazio (substituindo `"Base padrão"`).
  - Estilo visual sutil `.is-needs-selection` usando exclusivamente tokens CSS (`--color-warning`, `--color-warning-bg`) em Clean e Dark.
- **Motor de Autocomplete (`src/renderer/utils/sqlAutocomplete.ts`):**
  - Novo tipo de sugestão `'database'` para sugestões *cross-database* em `FROM`/`JOIN`, com inserção de `<banco>.` e `reopenAutocomplete: true` em `computeAutocompleteInsertion`.
  - Fallback por `database` após `<banco>.` em cláusulas `FROM`/`JOIN` quando os metadados da tabela não possuem `schema`.
  - `detectUseDatabaseAboveCursor(sql, cursorPos)`: identifica a última instrução `USE <banco>` (ignorando comentários e strings) acima do cursor para suprimir o aviso e aproveitar o contexto implícito.
  - `hasExplicitDatabaseQualifier(analysis, availableDatabases)`: identifica qualificadores explícitos (`banco.tabela`, `banco.schema.tabela` ou tabela qualificada em `FROM`/`JOIN`) para suprimir o aviso.
  - `isMetadataDependentContext(analysis)`: retorna `true` apenas em cláusulas dependentes de metadados (`FROM`, `JOIN`, `UPDATE`, `INTO`, `DELETE FROM`) ou após `.` (`qualifiers.length > 0`).
  - `resolveAutocompleteEmptyState(...)`: resolve de forma pura o estado orientativo (`no_connection`, `missing_database`, `unknown_table_or_alias` ou `null`) sempre em linguagem funcional amigável, sem detalhes técnicos internos.
- **Popup orientativo e seleção inline (`src/renderer/components/SqlEditorPane.tsx` e `src/renderer/styles/global.css`):**
  - **Seleção inline de base:** no estado `missing_database`, exibe aviso curto seguido da lista de `availableDatabases` navegável por `↑`/`↓` + `Enter` ou clique (além de botão para abrir o seletor completo via `onOpenDatabaseSelector`). Ao selecionar, chama `onDatabaseContextChange`, preserva foco/posição do cursor e reabre/recarrega imediatamente o autocomplete.
  - **Banner contextual em `FROM`/`JOIN`:** quando há sugestões *cross-database* sem base ativa, exibe aviso compacto acima da lista com atalho para fixar uma base na aba.
  - **Reaproveitamento do estado vazio:** exibe mensagens orientativas equivalentes para tabela/alias não localizado na base ativa e para aba sem conexão ativa.
  - **Gatilho não-intrusivo:** no disparo automático por digitação (`autocompleteTrigger === 'auto'`), exibe o aviso somente em contextos dependentes de metadados (`FROM`, `JOIN`, `UPDATE`, `INTO`, `DELETE FROM` ou após `.`), sem interromper a digitação de palavras-chave iniciais (`SELECT`, `WITH`, etc.). No disparo manual (`Ctrl+Espaço` / botão Sugestões), exibe o estado orientativo sempre que aplicável.

## Interface / UX
- 100% estilizado com tokens CSS oficiais nos modos Clean e Dark (sem cores hardcoded, sem `title="..."`, sem `<select>`).
- Linguagem amigável e corporativa na UI (sem jargões internos).

## Critérios de Aceite
- [ ] Seleção inline de base no popup navegável por `↑`/`↓` + `Enter` ou clique, preservando foco/cursor e recarregando sugestões automaticamente.
- [ ] Toolbar exibe `"Selecionar base"` com destaque visual sutil quando não há base ativa/padrão.
- [ ] Sugestões *cross-database* em `FROM`/`JOIN` inserem `<banco>.` e reabrem o autocomplete.
- [ ] `USE <banco>;` acima do cursor e qualificador explícito (`banco.tabela`) suprimem o aviso.
- [ ] Estado vazio reutilizado para tabela/alias não encontrado e aba sem conexão ativa.
- [ ] Gatilho automático não interrompe palavras-chave iniciais (`SELECT`, `WITH`).
- [ ] Testes unitários em `tests/sqlAutocompleteEmptyState.test.ts` e atualização em `tests/activeDatabaseContext.test.ts`.
- [ ] `npm run lint`, `npm test` e `npm run build` sem erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-013` (Base ativa por aba) — já implementado.
- `REC-016` (Autocomplete contextual inteligente) — já implementado.
- `REC-026` (Campo Banco de dados em branco por padrão) — já implementado.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_035_aviso_no_autocomplete_sql_quando_nenhuma_base_de_d.md](../../recursos_implementados/rec_035_aviso_no_autocomplete_sql_quando_nenhuma_base_de_d.md)
- **Ideia de Origem:** [IDEIA-048: Aviso no Autocomplete SQL quando nenhuma base de dados estiver selecionada](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-048)
- **Requisito Funcional:** [RF-040](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
