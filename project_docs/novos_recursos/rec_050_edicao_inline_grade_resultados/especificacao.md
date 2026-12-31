---
tipo: especificacao
rec: REC-050
titulo: Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura
ideia:
  - IDEIA-021
rf:
  - RF-055
status: concluido
criado: 2026-12-29
atualizado: 2026-12-29
---
# Especificação: Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura

> **Esforço do Agente:** 🧠 High  
> **Ideia de Origem:** `IDEIA-021`  
> **Requisito Funcional:** `RF-055`

## Visão Geral
Implementação da **Fase 1** da edição inline de registros diretamente na Grade de Resultados (`ResultsGrid.tsx`), permitindo alterar valores de células existentes com segurança, rastreabilidade e transparência. O recurso apresenta indicador visual claro informando se o resultado é **Editável** ou **Somente Leitura** (com motivo funcional claro em tooltip), armazena alterações em *staging* local antes de persistir no banco de dados e oferece barra de ações com **Salvar**, **Cancelar** e **Ver SQL**.

A persistência é integrada nativamente ao Controle de Transações por Aba (`REC-014`), à Proteção contra Comandos Destrutivos (`REC-015`) e ao Painel de Valor de Célula (`REC-049`), suportando PostgreSQL, MySQL/MariaDB e MSSQL.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-055 | Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura (Fase 1) | Alta |

### Escopo Funcional da Fase 1
1. **Indicador Editável / Somente Leitura:**
   - **Editável** (badge verde com ícone de lápis): exibido quando a consulta deriva de uma única tabela base (sem `JOIN`, `UNION`, `INTERSECT`, `EXCEPT`, `GROUP BY`, `HAVING`, `DISTINCT` ou agregações no nível raiz) e o resultado inclui uma Chave Primária (`PK`) ou índice único (`UNIQUE`, incluindo chaves corporativas como `R_E_C_N_O_`).
   - **Somente Leitura** (badge com ícone de cadeado): exibido para múltiplas tabelas, `VIEW`s ou consultas não atualizáveis, ou ausência da chave identificadora no resultado; tooltip estilizado informa o motivo em linguagem funcional clara (sem jargões técnicos).
   - Colunas calculadas ou derivadas de expressões/subconsultas em uma consulta editável são marcadas individualmente como somente leitura, preservando a edição das demais colunas da tabela base.
2. **Edição Inline e Staging Local:**
   - Edição direta de células existentes na grade, mantida em *staging* local até confirmação explícita.
   - Destaque visual semântico via tokens CSS para células e linhas modificadas, além de contador de alterações pendentes no botão **Salvar**.
   - Ação e atalho rápido **Definir como NULL** com distinção visual explícita entre valor ausente (`NULL`) e texto vazio (`""`).
   - Reversão granular por célula para restaurar apenas o valor original daquela célula, exibindo o valor anterior em tooltip estilizado.
3. **Barra de Ações e Prévia SQL:**
   - Botões **Salvar**, **Cancelar** (descarta todas as edições pendentes) e modal **Ver SQL** para inspecionar e copiar os comandos `UPDATE` gerados antes da execução.
   - Em conexões marcadas como **Produção**, aplica confirmação reforçada integrada ao `REC-015`.
4. **Persistência Segura e Transacional nos 3 SGBDs:**
   - Execução 100% parametrizada (`$1` no PostgreSQL, `?` no MySQL/MariaDB e `@p1` no MSSQL) com validação `affectedRows === 1` por registro atualizado.
   - Em modo transacional **Manual** ou **Inteligente** (`REC-014`), executa dentro da transação aberta da aba (permitindo **Commit** ou **Rollback** posterior).
   - Em modo **Auto-commit**, envolve todo o lote em uma transação atômica própria, executando rollback integral caso qualquer registro falhe ou não afete exatamente 1 linha.
5. **Integração Bidirecional com o Painel de Valor (`REC-049`):**
   - Permite editar textos longos, JSON, XML e datas diretamente no `CellValuePanel.tsx`, refletindo em tempo real no *staging* da grade de resultados.
6. **Guarda contra Perda Acidental:**
   - Alerta e solicita confirmação antes de fechar a aba, re-executar a consulta ou trocar a base de dados ativa enquanto houver edições pendentes não salvas.

## Fora de Escopo na Fase 1
Os itens abaixo pertencem exclusivamente à **Fase 2**, já desmembrada na `IDEIA-061` (Lote 6 da branch `feature/pacote-atualizacoes-v3`):
- Inserção de nova linha (`+`).
- Duplicação de linha existente.
- Exclusão de linha selecionada.

## Requisitos Técnicos
- **Contratos compartilhados (`src/shared/database.ts` e `src/shared/ipc.ts`):**
  - Tipos de metadados de editabilidade (`QueryEditabilityMetadata`, `GridEditableTableRef`, `GridEditableColumnBinding`, `GridEditabilityKeyKind`, `GridReadOnlyReasonCode`) retornados em `QueryExecutionResult.editability`.
  - Payloads de atualização em lote (`GridCellChangePayload`, `GridKeyMatchValue`, `GridRowUpdatePayload`, `GridApplyEditsRequest`, `GridApplyEditsResult`).
  - Canal IPC `south:query:apply-grid-edits` (`IPC_CHANNELS.QUERY_APPLY_GRID_EDITS`) e método `applyGridEdits` em `SouthApi` / `DatabaseAdapter`.
- **Analisador puro de editabilidade (`src/shared/gridEditability.ts`):**
  - Tokenizador SQL consciente de comentários (`--`, `/* */`), strings (`'...'`), identificadores delimitados (`"..."`, `` `...` ``, `[...]`) e profundidade de parênteses.
  - Função `analyzeSqlForGridEditability(sql)` identificando elegibilidade da consulta, tabela alvo, alias e projeções (distinguindo `*`, colunas diretas e expressões/subconsultas).
  - Função `evaluateGridEditability(input)` cruzando a análise SQL com metadados de tabela/colunas/índices, priorizando `PK` e em seguida `UNIQUE` não-nulo/unitário (incluindo `R_E_C_N_O_`), com mensagens funcionais claras.
  - Zero dependências de Node, Electron ou DOM, permitindo reutilização entre `src/main/` e `src/renderer/`.
- **Separação estrita de processos Electron:**
  - `src/main/adapters/*` executa introspecção de chaves e aplicação parametrizada do lote de `UPDATE` com validação de integridade.
  - `src/preload/index.ts` expõe `applyGridEdits` via `contextBridge` utilizando exclusivamente `import type` para compatibilidade com `sandbox: true`.
  - `src/renderer/` nunca importa drivers nativos nem constrói execução SQL direta fora dos canais IPC tipados.

## Interface / UX
- Todos os estilos devem utilizar exclusivamente tokens CSS de `src/renderer/styles/` com paridade nos modos **Clean** e **Dark**.
- **Proibido `title="..."` nativo:** todas as tooltips (indicador de editabilidade, motivo de somente leitura, valor original em célula editada e ações) devem usar o componente oficial `Tooltip.tsx`.
- **Proibido `<select>` nativo:** caso haja qualquer controle de seleção, utilizar `SearchableSelect.tsx` (ou `SearchableCombobox.tsx`).
- **Blindagem de detalhes técnicos na UI:** mensagens de motivo, alertas e tooltips devem permanecer em linguagem corporativa, clara e funcional em português brasileiro (ex.: *"Somente leitura: inclua a chave primária no resultado para editar."*).

## Critérios de Aceite
- [x] Contratos de metadados de editabilidade e payload de `UPDATE` definidos em `src/shared/database.ts`, `src/shared/ipc.ts` e espelhados em `src/preload/index.ts`.
- [x] Analisador puro em `src/shared/gridEditability.ts` identifica `SELECT` de tabela única com `PK`/`UNIQUE` (incluindo `R_E_C_N_O_`) e retorna motivo funcional claro para consultas somente leitura.
- [x] Testes unitários do analisador de editabilidade e contratos IPC passando no Vitest.
- [x] Introspecção de chaves/metadados de editabilidade e `UPDATE` parametrizado (`$1`, `?`, `@p1`) com validação `affectedRows === 1` e política transacional (`REC-014`) implementados nos 3 adaptadores e no handler IPC (`INB-011`).
- [x] Indicador Editável/Somente Leitura, *staging* local, **Definir como NULL**, reversão granular, barra **Salvar/Cancelar/Ver SQL**, confirmação em Produção (`REC-015`), edição bidirecional com `CellValuePanel.tsx` (`REC-049`) e guarda contra perda acidental implementados na UI (`INB-012`).
- [x] Validações técnicas (`npm run lint`, `npm test`, `npm run build`) aprovadas sem erros e transição para `🧪 Em Testes` (`INB-013`).
- [x] Homologação explícita aprovada pelo usuário.

## Dependências
- `REC-014` (`IDEIA-010`) — Controle de Transações por Aba.
- `REC-015` (`IDEIA-011`) — Proteção Avançada contra Comandos Destrutivos (confirmação reforçada em Produção).
- `REC-046` (`IDEIA-013`) — Modos de Operação do Cursor na Grade de Resultados.
- `REC-049` (`IDEIA-015`) — Painel de Visualização e Formatação de Valor de Célula (`CellValuePanel.tsx`).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_050_edicao_inline_grade_resultados.md](../../recursos_implementados/rec_050_edicao_inline_grade_resultados.md)
- **Ideia de Origem:** [IDEIA-021: Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-021)
- **Requisito Funcional:** [RF-055](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
