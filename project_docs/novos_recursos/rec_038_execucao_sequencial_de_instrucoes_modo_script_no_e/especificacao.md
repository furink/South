---
tipo: especificacao
rec: REC-038
titulo: Execução Sequencial de Instruções (Modo Script no Editor SQL)
ideia:
  - IDEIA-051
rf:
  - RF-043
status: concluido
criado: 2026-12-28
atualizado: 2026-12-28
---
# Especificação: Execução Sequencial de Instruções (Modo Script no Editor SQL)

> **Esforço do Agente:** 🧠 High  
> **Ideia de Origem:** `IDEIA-051`  
> **Requisito Funcional:** `RF-043`

## Visão Geral
Implementar a execução sequencial de múltiplas instruções SQL em modo script no Editor SQL do South, complementando a execução de instrução única e por seleção. A solução reaproveita a sessão dedicada da aba, o controle transacional (`REC-014`) e a proteção contra comandos destrutivos (`REC-015`), mantendo leveza, previsibilidade e ausência de novos canais IPC na entrega inicial (`v1`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-043 | Execução sequencial de instruções SQL (Modo Script) com progresso por etapa, propagação de `USE <banco>`, modo Tudo-ou-Nada / Prévia Segura (*Dry-Run*), retomada a partir de falha/cursor e resumo consolidado clicável | Alta |

## Requisitos Técnicos
1. **Divisor puro (`src/renderer/utils/sqlScriptSplitter.ts`):**
   - Função `splitSqlScript(sql, engine)` preservando offsets exatos (`startOffset`, `endOffset`) e números de linha (`startLine`, `endLine` base 1).
   - Ignora `;` dentro de literais `'...'` (escapes `''` e `\'`), identificadores delimitados (`"..."`, `` `...` ``, `[...]`), comentários (`--` e `/* ... */`) e blocos *dollar-quoted* do PostgreSQL (`$$...$$` e `$tag$...$tag$`).
   - Reconhece o separador de lote `GO` em linha isolada para Microsoft SQL Server (`engine === 'mssql'`).
   - Identifica comandos `USE <banco>` (suportando `[db]`, `` `db` ``, `"db"` e `db`) para propagação de contexto entre etapas.
   - Funções auxiliares `findStatementAtCursor(statements, cursorOffset)` e `sliceStatementsFromCursor(statements, cursorOffset)`.
2. **Contratos compartilhados (`src/shared/database.ts`):**
   - Tipos `ScriptErrorMode`, `ScriptTransactionPolicy`, `ScriptStepStatus`, `ScriptStepState` e `ScriptExecutionState`.
   - Campo opcional `scriptExecution?: ScriptExecutionState | null` em `QueryTab`.
3. **Orquestração sequencial (`src/renderer/stores/useQueryTabsStore.ts`):**
   - Ação `executeTabScript(tabId, options)` reaproveitando `api.executeQuery`, `cancelTabQuery`, controle transacional (`REC-014`) e verificação destrutiva em passada única (`REC-015` via `detectDestructiveSql`).
   - Propagação automática de `USE <banco>` para as etapas subsequentes e atualização de `tab.database` ao concluir com sucesso.
   - Políticas de erro (`stop-on-error` padrão e `continue-on-error`) e políticas transacionais (`default`, `all-or-nothing` com *commit*/*rollback* automático e `dry-run` mantendo transação aberta para conferência antes da confirmação).
   - Retomada a partir de etapa específica (`startFromStepIndex`) ou do cursor (`cursorOffset`).
   - Ações `selectScriptStepResult(tabId, stepIndex)` e `clearScriptExecution(tabId)`.
4. **Recorte para evolução futura (`v2`):**
   - Suporte a `DELIMITER` customizado do MySQL.
   - Exportação de relatório consolidado da execução do script.

## Interface / UX
- **Botão split e atalhos (`SqlEditorPane.tsx`):**
  - `Ctrl+Enter` (ou botão principal **Executar**): executa seleção ou apenas a instrução sob o cursor usando `splitSqlScript` + `findStatementAtCursor`.
  - `Ctrl+Shift+Enter`: dispara a execução sequencial completa.
  - Menu dropdown estilizado com tokens CSS (Clean e Dark, sem `<select>` nativo nem atributo `title`): **Executar Script Completo**, **Executar a partir do Cursor**, **Tudo-ou-Nada (Transação Automática)**, **Prévia Segura (Dry-Run)** e opção alternável **Continuar ao encontrar erro**.
- **Destaque de linha e salto:**
  - Linhas da etapa em execução (`is-script-running-line`) e da etapa com erro (`is-script-error-line`) destacadas no gutter do editor.
  - Clique em etapa do resumo posiciona cursor e seleção no trecho correspondente e rola o editor até a linha.
- **Resumo consolidado clicável (`ResultsGrid.tsx`):**
  - Cabeçalho com progresso (`concluídas/total`), status de *rollback* automático ou confirmação pendente de prévia segura, botão **Retomar da etapa N** em caso de falha e botões **Confirmar Transação** / **Reverter Prévia** no modo *Dry-Run*.
  - Lista compacta de etapas clicáveis com número, prévia do comando, status, registros/afetados, tempo de execução, erro amigável e atalho para ir até a linha.
  - Grade tabular abaixo exibe o resultado da etapa selecionada.
- **Blindagem de termos técnicos:** mensagens amigáveis em português corporativo claro na interface.

## Critérios de Aceite
- [x] Divisor puro `splitSqlScript` com suporte a `$$`, `GO`, comentários, strings, `USE` e offsets precisos.
- [x] Orquestração sequencial no store com `stop-on-error`, `continue-on-error`, propagação de `USE`, `all-or-nothing`, `dry-run`, retomada e proteção destrutiva em passada única.
- [x] Botão split, atalhos `Ctrl+Enter`/`Ctrl+Shift+Enter`, destaque de linha no editor e resumo consolidado clicável na grade de resultados.
- [x] Cobertura com testes unitários Vitest, `npm run lint` e `npm run build` sem erros.
- [ ] Homologação explícita aprovada pelo usuário.

## Dependências
- `REC-014` — Controle de Transações por Aba do Editor SQL.
- `REC-015` — Proteção Avançada contra Comandos Destrutivos e Alterações em Massa.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_038_execucao_sequencial_de_instrucoes_modo_script_no_e.md](../../recursos_implementados/rec_038_execucao_sequencial_de_instrucoes_modo_script_no_e.md)
- **Ideia de Origem:** [IDEIA-051: Execução Sequencial de Instruções (Modo Script no Editor SQL)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-051)
- **Requisito Funcional:** [RF-043](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
