---
tipo: implementado
rec: REC-050
titulo: Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura
ideia:
  - IDEIA-021
rf:
  - RF-055
inicio: 2026-12-29
conclusao: 2026-12-29
---
# Recurso Implementado: Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura

> **Especificação original:** `project_docs/novos_recursos/rec_050_edicao_inline_grade_resultados/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_050_edicao_inline_grade_resultados/testes.md`  

---

## O que foi desenvolvido
Implementação completa da **Fase 1** da edição inline de registros diretamente na Grade de Resultados (`ResultsGrid.tsx`), permitindo editar valores de células existentes com segurança, rastreabilidade e transparência em **PostgreSQL**, **MySQL/MariaDB** e **MSSQL**:

- **Indicador Editável / Somente Leitura:** análise automática da consulta SQL (`src/shared/gridEditability.ts`) cruzada com metadados de chaves (`PK` e `UNIQUE`, incluindo `R_E_C_N_O_`), exibindo badge verde **Editável** ou **Somente Leitura** com motivo funcional em tooltip estilizado (sem jargões técnicos). Colunas derivadas/calculadas em consultas editáveis são bloqueadas individualmente.
- **Edição inline com *staging* local:** edição direta via duplo clique, `F2` ou `Enter`, com destaque visual via tokens CSS para células e linhas modificadas, contador de pendências no botão **Salvar**, distinção explícita entre `NULL` e texto vazio (`""`), atalho **Definir como NULL** (`Ctrl+Shift+Delete`) e reversão granular por célula com tooltip mostrando o valor original.
- **Barra de ações e prévia SQL:** botões **Salvar**, **Cancelar** e modal **Ver SQL** (`GridSqlPreviewModal.tsx`) exibindo e permitindo copiar os comandos `UPDATE` equivalentes, com confirmação reforçada integrada ao `REC-015` (respeitando política global por ambiente e sobrescrita por conexão).
- **Persistência parametrizada e transacional:** canal IPC `south:query:apply-grid-edits` executando `UPDATE` 100% parametrizado (`$1`, `?`, `@p1`) com validação `affectedRows === 1` por registro; integra-se ao controle de transações por aba (`REC-014`) nos modos Manual/Inteligente e envolve o lote em transação atômica própria no modo Auto-commit.
- **Integração bidirecional e guarda contra perda:** sincronização em tempo real com o Painel de Valor de Célula (`CellValuePanel.tsx`, `REC-049`) e modal de confirmação (`GridPendingEditsModal.tsx`) antes de fechar aba, re-executar consulta ou trocar a base de dados com pendências.

## Decisões Técnicas
- **Analisador puro compartilhado (`src/shared/gridEditability.ts`):** sem dependências de Node, Electron ou DOM, permitindo reutilização entre `main` e `renderer`.
- **Segurança em camadas:** o processo principal (`src/main/`) constrói os comandos `UPDATE` parametrizados a partir dos valores originais das colunas-chave (`src/main/adapters/gridUpdateBuilder.ts`), enquanto o `renderer` gera a prévia SQL apenas para inspeção visual e cópia.
- **Otimização de desempenho na grade:** callbacks passados de `App.tsx` para `ResultsGrid` estabilizados com `useCallback` + refs (preservando `React.memo` durante digitação no Editor SQL); `InlineCellEditor` isolado com estado local `draft`; `ResultGridRow` memoizado com delegação de eventos no `<tbody>`; `columnsMeta` pré-computado em O(C) e remoção de wrappers DOM redundantes em células sem alteração pendente.
- **Sincronização do cursor no Editor SQL:** substituído o uso de `requestAnimationFrame` por `pendingSelectionRef` com `expectedSql` e aplicação síncrona em `useLayoutEffect` (`queueSelectionAfterSqlChange` em `SqlEditorPane.tsx`), evitando salto visual para o fim da instrução em auto-indentação e evitando retenção de seleção ao aceitar sugestões idênticas do autocomplete.

## Resultado Final
Recurso implementado, ajustado e homologado integralmente em 29-12-2026 nos temas **Clean** e **Dark**, com total aderência aos tokens CSS do Design System, sem `title=` nativo ou `<select>` nativo. Os itens de Fase 2 (inserção, duplicação e exclusão de linhas) permanecem planejados na `IDEIA-061`.

## Arquivos Principais
- `src/shared/database.ts`, `src/shared/ipc.ts`, `src/shared/gridEditability.ts`
- `src/main/adapters/gridUpdateBuilder.ts`, `src/main/adapters/postgresAdapter.ts`, `src/main/adapters/mysqlAdapter.ts`, `src/main/adapters/mssqlAdapter.ts`, `src/main/connections/connectionManager.ts`, `src/main/index.ts`
- `src/preload/index.ts`
- `src/renderer/App.tsx`, `src/renderer/stores/useQueryTabsStore.ts`, `src/renderer/utils/gridInlineEdit.ts`
- `src/renderer/components/ResultsGrid.tsx`, `src/renderer/components/GridSqlPreviewModal.tsx`, `src/renderer/components/GridPendingEditsModal.tsx`, `src/renderer/components/CellValuePanel.tsx`, `src/renderer/components/SqlEditorPane.tsx`
- `src/renderer/styles/global.css`, `src/renderer/styles/tokens.css`
- `tests/gridEditability.test.ts`, `tests/gridInlineEdit.test.ts`, `tests/gridInlinePersistence.test.ts`, `tests/ipcContracts.test.ts`

## Testes
- **Validações automatizadas:** `npm run lint` (0 erros), `npm test` (54 arquivos / 519 testes passando) e `npm run build` (`build:renderer` + `build:electron`) concluídos com sucesso.
- **Homologação funcional:** todos os 13 cenários (`CT-01` a `CT-13`) aprovados pelo usuário via Prancheta QA em 29-12-2026, registrados em [testes.md](../novos_recursos/rec_050_edicao_inline_grade_resultados/testes.md), incluindo os ajustes de desempenho em grades extensas e sincronização do cursor no Editor SQL.

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_050_edicao_inline_grade_resultados/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_050_edicao_inline_grade_resultados/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_050_edicao_inline_grade_resultados/testes.md)
- **Ideia de Origem:** [IDEIA-021: Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura](../novas_ideias/arquivo/ideias_001_a_025.md#ideia-021)
- **Requisito Funcional:** [RF-055](../especificacao_geral_sistema.md#6-requisitos-funcionais)
