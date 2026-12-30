---
tipo: especificacao
rec: REC-052
titulo: Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados
ideia:
  - IDEIA-061
rf:
  - RF-057
status: concluido
criado: 2026-12-30
atualizado: 2026-12-30
---
# Especificação: Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados

> **Esforço do Agente:** 🧠 High  
> **Ideia de Origem:** `IDEIA-061`  
> **Requisito Funcional:** `RF-057`

## Visão Geral
Implementação da **Fase 2** da edição inline na Grade de Resultados (`ResultsGrid.tsx`), expandindo a fundação entregue no `REC-050` (`IDEIA-021`) para cobrir o ciclo completo de manutenção de registros (inserção, duplicação e exclusão) diretamente na interface tabular, com *staging* local unificado, prévia SQL completa (`DELETE`, `UPDATE` e `INSERT`), execução 100% parametrizada nos três SGBDs (PostgreSQL, MySQL/MariaDB e MSSQL) e integração nativa ao Controle de Transações por Aba (`REC-014`) e à Proteção contra Comandos Destrutivos (`REC-015`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-057 | Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados | Alta |

### Escopo Funcional
1. **Inserir nova linha (`+`):**
   - Cria uma linha rascunho em *staging* local diretamente na Grade de Resultados (disponível pela barra de ações da grade e pelo menu de contexto quando o resultado é editável).
   - Detecta automaticamente colunas com valor padrão (`DEFAULT`) ou geração automática (`SERIAL`/`IDENTITY`/`AUTO_INCREMENT`), marcando-as inicialmente para serem omitidas do comando `INSERT` para respeitar o comportamento nativo do SGBD.
   - Permite alternar explicitamente cada célula da linha rascunho entre valor digitado, valor padrão (`DEFAULT`) e valor ausente (`NULL`).
   - Permite descartar a linha rascunho individualmente antes de salvar.
2. **Duplicar linha existente:**
   - Clona os valores efetivos da linha selecionada (já considerando alterações pendentes em *staging*) em uma nova linha rascunho.
   - Limpa automaticamente colunas autoincrementais, chaves primárias e colunas de índices únicos (`UNIQUE`, incluindo chaves corporativas como `R_E_C_N_O_`), marcando-as como `DEFAULT` (quando suportado) ou `NULL`.
3. **Excluir linha(s):**
   - Marca uma ou mais linhas selecionadas para remoção lógica em *staging*, com destaque visual semântico via tokens CSS nos modos Clean e Dark.
   - Permite desmarcar/reverter a exclusão individualmente ou pelo menu de contexto antes da persistência.
4. **Staging Unificado e Barra de Ações:**
   - Contador consolidado exibindo quantidades de registros inseridos, células/registros alterados e registros marcados para exclusão.
   - Botões **Salvar**, **Cancelar** e **Ver SQL** abrangendo todo o lote pendente.
   - Guarda contra perda acidental (`GridPendingEditsModal.tsx`) ampliada para considerar inserções, alterações e exclusões pendentes ao fechar aba, re-executar consulta, limpar resultados, trocar de base, desconectar ou encerrar o aplicativo.
5. **Persistência Segura e Transacional nos 3 SGBDs:**
   - Execução 100% parametrizada (`$1` no PostgreSQL, `?` no MySQL/MariaDB e `@p1` no MSSQL), respeitando a omissão de colunas marcadas como `DEFAULT`/autoincremento no `INSERT` (incluindo `DEFAULT VALUES` em PostgreSQL/MSSQL e `() VALUES ()` em MySQL/MariaDB quando todas as colunas forem omitidas).
   - Ordem determinística dentro da transação: `DELETE` → `UPDATE` → `INSERT`, reduzindo conflitos temporários de chaves únicas.
   - Validação estrita de `affectedRows === 1` por operação (`DELETE`, `UPDATE` e `INSERT`).
   - Integração nativa com `REC-014` (executa na transação aberta da aba com `SAVEPOINT` nos modos Manual/Inteligente; em Auto-commit, executa em transação atômica própria com rollback integral em caso de falha).
   - Integração com `REC-015` (confirmação reforçada em conexões de Produção quando houver exclusões pendentes).
6. **Modal Ver SQL:**
   - Exibe e permite copiar com realce de sintaxe todos os comandos `DELETE`, `UPDATE` e `INSERT` equivalentes do lote pendente, com contagem por tipo de operação e aviso reforçado quando houver exclusões.

## Requisitos Técnicos
- **Contratos compartilhados (`src/shared/database.ts`):**
  - Campos opcionais `isAutoIncrement?: boolean` e `hasDefault?: boolean` em `ColumnMetadata`.
  - Campos opcionais `isAutoIncrement?: boolean`, `hasDefault?: boolean`, `defaultValue?: string | null` e `isUnique?: boolean` em `GridEditableColumnBinding`.
  - Novos contratos `GridRowInsertPayload`, `GridRowDeletePayload` e extensão retrocompatível de `GridApplyEditsRequest` (`inserts?`, `deletes?`) e `GridApplyEditsResult` (`insertedRows?`, `deletedRows?`).
- **Analisador de editabilidade (`src/shared/gridEditability.ts`):**
  - Propaga metadados de autoincremento, valor padrão e unicidade para cada `GridEditableColumnBinding`.
- **Introspecção nos adaptadores (`postgresAdapter.ts`, `mysqlAdapter.ts`, `mssqlAdapter.ts`):**
  - PostgreSQL: consulta `is_identity` e detecta `nextval(` em `column_default`.
  - MySQL/MariaDB: consulta `EXTRA` identificando `auto_increment`.
  - MSSQL: consulta `c.is_identity` em `sys.columns`.
- **Builder parametrizado (`src/main/adapters/gridUpdateBuilder.ts`):**
  - Funções `buildParameterizedGridInsert`, `buildParameterizedGridDelete`, `buildParameterizedGridMutationBatch` e validação `assertSingleAffectedRowForOperation`.
- **Staging e preview no renderer (`src/renderer/utils/gridInlineEdit.ts`):**
  - Extensão retrocompatível de `TabGridStagingState` com `insertedRows` e `deletedRowIndices`.
  - Funções puras para inserção, duplicação, edição/reversão de rascunho, marcação/desmarcação de exclusão, payload IPC, prévia SQL combinada e avaliação de segurança para exclusões.
- **Store e UI:**
  - `src/renderer/stores/useQueryTabsStore.ts`, `src/renderer/components/ResultsGrid.tsx`, `src/renderer/components/GridSqlPreviewModal.tsx`, `src/renderer/components/GridPendingEditsModal.tsx`.
  - Novos tokens CSS semânticos em `src/renderer/styles/tokens.css` (Clean e Dark) e estilos em `src/renderer/styles/global.css`.

## Interface / UX
- Uso exclusivo de tokens CSS com paridade total entre os modos **Clean** e **Dark**.
- **Proibido `title="..."` nativo:** todas as tooltips utilizam `Tooltip.tsx`.
- **Proibido `<select>` nativo:** nenhum select nativo é introduzido.
- **Blindagem de detalhes técnicos na UI:** todas as labels, tooltips, badges, confirmações e mensagens de retorno usam linguagem clara e funcional em português brasileiro.
- Após salvar inserções, exibe orientação clara informando que o usuário pode re-executar a consulta para visualizar chaves ou valores padrão gerados automaticamente pelo banco.

## Critérios de Aceite
- [x] Contratos de inserção/exclusão e metadados de `DEFAULT`/autoincremento/unicidade implementados em `src/shared/` e propagados pelos 3 adaptadores.
- [x] `INSERT`, `UPDATE` e `DELETE` 100% parametrizados com validação `affectedRows === 1`, ordem segura (`DELETE` → `UPDATE` → `INSERT`) e integração transacional (`REC-014`).
- [x] Ações **Inserir nova linha (`+`)**, **Duplicar linha** e **Excluir linha(s)** disponíveis na barra de ações e no menu de contexto de `ResultsGrid.tsx` com suporte a `DEFAULT`, `NULL`, limpeza de chaves na duplicação e reversão granular.
- [x] Modal **Ver SQL** exibe e permite copiar comandos `INSERT`, `UPDATE` e `DELETE`, com confirmação reforçada em Produção quando houver exclusões (`REC-015`).
- [x] Guarda contra perda acidental cobre inserções, alterações e exclusões pendentes.
- [x] Testes unitários no Vitest cobrindo geração de `INSERT`/`DELETE`, tratamento de `DEFAULT`/autoincremento, duplicação com limpeza de chave, *staging*/reversão granular e validações dos adaptadores.
- [x] Validações técnicas (`npm run build`, `npm test`, `npm run lint`) aprovadas com 0 erros.
- [ ] Recurso homologado pelo usuário (`🧪 Em Testes`).

## Dependências
- `REC-050` (`IDEIA-021`) — Edição Inline de Registros na Grade de Resultados (Fase 1).
- `REC-014` (`IDEIA-010`) — Controle de Transações por Aba.
- `REC-015` (`IDEIA-011`) — Proteção Avançada contra Comandos Destrutivos.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_052_insercao_duplicacao_exclusao_linhas_grade.md](../../recursos_implementados/rec_052_insercao_duplicacao_exclusao_linhas_grade.md)
- **Ideia de Origem:** [IDEIA-061: Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-061)
- **Requisito Funcional:** [RF-057](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
