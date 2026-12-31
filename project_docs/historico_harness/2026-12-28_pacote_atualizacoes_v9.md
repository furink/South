---
tipo: plano_lotes
titulo: Pacote de Atualizações v9 — Modo Script e Autocomplete Assistido de JOIN
branch: feature/pacote-atualizacoes-v9
criado: 2026-12-28
atualizado: 2026-12-29
---

# Pacote de Atualizações v9 — Modo Script e Autocomplete Assistido de JOIN

## Lote 1 — Autocomplete Assistido de JOIN

- **Itens:** IDEIA-052, IDEIA-053
- **Depende de:** —
- **Iniciado em:** 28-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 1 do pacote v9 composto por IDEIA-052 (Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL) e IDEIA-053 (Sugestão Automática da Condição ON em JOIN no Autocomplete SQL):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-28_pacote_atualizacoes_v9.md --lote 1`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-052 e IDEIA-053 na branch `feature/pacote-atualizacoes-v9` usando `npm run rec:promover` (sincronizando o Trello via skill `sincronizar-trello` após cada promoção) e preencher `especificacao.md` e `plano_desenvolvimento.md` de cada recurso.
2. Implementar as alterações nas camadas necessárias seguindo o Design System e as convenções do projeto:
   - IDEIA-052: função pura `generateTableAlias(tableName, existingAliases, reservedKeywords)` evitando palavras reservadas SQL; reaproveitar o extrator de aliases de `REC-027` (`src/renderer/utils/sqlAutocomplete.ts`) para gerar alias somente em cláusulas `FROM`/`JOIN` (sem sobrescrever alias existente nem duplicar espaço), com desambiguação numérica (`ods2`, `ods3`, ...); respeito ao modo South/Clássico (`REC-017`/`REC-021`); deixar o alias inserido selecionado (`selectionStart`/`selectionEnd` em `src/renderer/components/SqlEditorPane.tsx`) para troca instantânea ou confirmação; integração atômica com Desfazer/Refazer (`REC-031`, `src/renderer/utils/sqlEditorHistory.ts`); toggle e opção de formato (**Iniciais** vs **Prefixo curto**) nas Configurações do Editor (`src/renderer/stores/useSettingsStore.ts`, `src/renderer/components/SettingsModal.tsx`, `src/renderer/utils/settingsSearch.ts`).
   - IDEIA-053: sugestão automática da cláusula `ON` em `JOIN` no autocomplete SQL (`src/renderer/utils/sqlAutocomplete.ts` e `src/renderer/components/SqlEditorPane.tsx`), utilizando os aliases já declarados na instrução (`REC-027`), metadados de chaves estrangeiras quando disponíveis ou heurística de colunas correspondentes (`*_id` / `id_*`).
   - Cobrir as regras puras e fluxos principais com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar cada recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX` para cada recurso promovido.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar que `project_docs/checklist_master.md` (status `🧪` em `Recursos — Em Desenvolvimento`) e `status: em_testes` em `especificacao.md` estão sincronizados (`npm run sync:status`), além do campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
   - Sincronizar o Trello (skill `sincronizar-trello`), movendo os cards para **Em Testes**.
6. NÃO marcar nenhum recurso como `✅ Concluído`, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status das ideias de origem (permanecem `🚀 Promovida`). Encerrar apresentando o roteiro de testes de cada recurso e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 2 — Execução Sequencial de Instruções (Modo Script)

- **Itens:** IDEIA-051
- **Depende de:** —
- **Iniciado em:** 28-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 2 do pacote v9 composto por IDEIA-051 (Execução Sequencial de Instruções — Modo Script no Editor SQL):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-28_pacote_atualizacoes_v9.md --lote 2`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-051 na branch `feature/pacote-atualizacoes-v9` usando `npm run rec:promover` (sincronizando o Trello via skill `sincronizar-trello`) e preencher `especificacao.md` e `plano_desenvolvimento.md`.
2. Implementar o escopo `v1` aprovado da `IDEIA-051`, seguindo o Design System e as convenções do projeto:
   - Divisor puro `splitSqlScript(sql, engine)` unificando `lexSqlForFormat`/`splitSignificantStatements` (`src/renderer/utils/sqlTools.ts`) e `analyzeSqlStatements` (`src/renderer/utils/sqlAutocomplete.ts`), adicionando suporte a blocos `$$` (PostgreSQL) e ao separador `GO` (MSSQL), com offsets exatos (`startOffset`/`endOffset`).
   - Orquestração sequencial em `src/renderer/stores/useQueryTabsStore.ts` reutilizando `api.executeQuery`, `cancelTabQuery`, controle transacional (`REC-014`) e proteção contra comandos destrutivos (`REC-015`, via análise prévia em passada única com `detectDestructiveSql`), incluindo propagação automática de `USE <banco>` reaproveitando `detectUseDatabaseAboveCursor`.
   - Botão split e atalhos no `src/renderer/components/SqlEditorPane.tsx`: `Ctrl+Enter` executa apenas a instrução sob o cursor quando não há seleção; `Ctrl+Shift+Enter` (e ação **Executar Script**) dispara a execução sequencial; destaque em tempo real da instrução em execução e do trecho com erro no overlay, com salto automático para a linha ao clicar no resumo.
   - Resumo consolidado clicável em `src/renderer/components/ResultsGrid.tsx` exibindo etapa, comando, status, linhas afetadas, tempo e erro (interromper na primeira falha por padrão ou continuar), com seleção de qual resultado de `SELECT` visualizar.
   - Modo **Tudo-ou-Nada** e **Prévia Segura (Dry-Run)** reutilizando `beginTabTransaction`, `commitTabTransaction` e `rollbackTabTransaction` (`REC-014`).
   - Ações **Retomar da etapa N** (no resumo após falha) e **Executar a partir do cursor** reutilizando os offsets mapeados.
   - Cobrir `splitSqlScript`, orquestração sequencial, propagação de `USE` e retomada com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar o recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX`.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar que `project_docs/checklist_master.md` (status `🧪` em `Recursos — Em Desenvolvimento`) e `status: em_testes` em `especificacao.md` estão sincronizados (`npm run sync:status`), além do campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
   - Sincronizar o Trello (skill `sincronizar-trello`), movendo o card para **Em Testes**.
6. NÃO marcar o recurso como `✅ Concluído`, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status da ideia de origem (permanece `🚀 Promovida`). Encerrar apresentando o roteiro de testes e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e os próximos passos.
```

## Lote 3 — Ergonomia do Editor SQL (Atalhos de Linha e Formatação ao Executar)

- **Itens:** IDEIA-054, IDEIA-055
- **Depende de:** —
- **Iniciado em:** 28-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 3 do pacote v9 composto por IDEIA-054 (Clonar, Mover e Excluir Linhas por Atalhos de Teclado no Editor SQL) e IDEIA-055 (Formatação Automática de Consulta SQL ao Executar):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-28_pacote_atualizacoes_v9.md --lote 3`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-054 e IDEIA-055 na branch `feature/pacote-atualizacoes-v9` usando `npm run rec:promover` e preencher `especificacao.md` e `plano_desenvolvimento.md` de cada recurso.
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, sem `<select>` nativo e sem `title` nativo) e as convenções do projeto:
   - IDEIA-054: criar utilitário puro `src/renderer/utils/sqlLineActions.ts` (espelhando `src/renderer/utils/sqlCommentToggle.ts`) com ações de clonar linha/bloco para cima/baixo (`Ctrl+Alt+↑/↓` e `Shift+Alt+↑/↓`), mover linha/bloco (`Alt+↑/↓`, `Option` no macOS) e excluir linha/bloco (`Ctrl+D` / `Cmd+D`), preservando `\r\n`/`\n`, coluna do cursor e seleção multi-linha; integrar no `src/renderer/components/SqlEditorPane.tsx` com histórico atômico de Desfazer/Refazer (`REC-031`, `src/renderer/utils/sqlEditorHistory.ts`).
   - IDEIA-055: adicionar booleano `autoFormatOnExecute` (padrão `false`) em `EditorSettings` (`src/renderer/stores/useSettingsStore.ts`), `src/renderer/components/SettingsModal.tsx` e `src/renderer/utils/settingsSearch.ts`; ao executar manualmente uma consulta no `SqlEditorPane.tsx`/`useQueryTabsStore.ts`, aplicar `formatSql()` conforme o padrão ativo (`REC-017`) apenas na seleção quando houver trecho selecionado (preservando offsets) ou no script completo, sem empilhar entrada redundante em `sqlEditorHistory.ts` quando o texto não mudar, executando o SQL original como fallback se a formatação falhar, e ignorando quando `isAutoRefresh: true` for passado em `executeTabQuery`.
   - Cobrir utilitários puros e fluxos principais com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar cada recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX` para cada recurso promovido.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar que `project_docs/checklist_master.md` (status `🧪` em `Recursos — Em Desenvolvimento`) e `status: em_testes` em `especificacao.md` estão sincronizados (`npm run sync:status`), além do campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
6. NÃO marcar nenhum recurso como `✅ Concluído`, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status das ideias de origem (permanecem `🚀 Promovida`). Encerrar apresentando o roteiro de testes de cada recurso e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 4 — Grade de Resultados e Monitoramento (Limpar/Recolher Grade e Auto-Refresh)

- **Itens:** IDEIA-058, IDEIA-056
- **Depende de:** Lote 3
- **Iniciado em:** 28-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 4 do pacote v9 composto por IDEIA-058 (Botão para Limpar ou Fechar a Grade de Resultados da Aba no Editor SQL) e IDEIA-056 (Atualização Automática Configurável de Consultas — Auto-Refresh com Trava Somente Leitura e Live Diff Flash), nesta ordem (`IDEIA-058` primeiro e `IDEIA-056` em seguida):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-28_pacote_atualizacoes_v9.md --lote 4`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-058 e IDEIA-056 na branch `feature/pacote-atualizacoes-v9` usando `npm run rec:promover` e preencher `especificacao.md` e `plano_desenvolvimento.md` de cada recurso.
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, sem `<select>` nativo e sem `title` nativo) e as convenções do projeto:
   - IDEIA-058 (implementar primeiro):
     - Ação atômica `clearTabResults(tabId)` em `src/renderer/stores/useQueryTabsStore.ts` limpando `result`, `error` e `scriptExecution` (incluindo resultados do Modo Script `REC-038`), preservando integralmente o SQL do editor, conexão/base ativa e eventual transação aberta (`REC-014`).
     - Recolhimento do painel da grade em `src/renderer/utils/panelLayout.ts` seguindo o padrão `resultsMaximized` / `previousVerticalRatio` / `previousHorizontalRatio` (compatível com os layouts vertical, horizontal, invertido e Auto-Stack de `REC-032` e arraste de `REC-025`), com reabertura automática ao executar uma nova instrução e botão discreto para reexibir manualmente.
     - Botão discreto na barra de `src/renderer/components/ResultsGrid.tsx` (com `Tooltip` estilizada) + atalho rápido (`Ctrl+Shift+L`), desabilitado enquanto `isRunning` estiver ativo ou quando não houver resultado exibido.
     - Aviso discreto no estado vazio da aba quando limpar a grade mantendo transação pendente (`REC-014`), reforçando a proteção cruzada com `IDEIA-057`.
     - Opção configurável em `EditorSettings` (`src/renderer/stores/useSettingsStore.ts`, `src/renderer/components/SettingsModal.tsx`, `src/renderer/utils/settingsSearch.ts`) para o **Modo "Foco Total no Editor" com Auto-Revelação da Grade** (recolher automaticamente quando limpa em 100% editor, reabrindo suavemente na proporção salva ao executar).
   - IDEIA-056 (implementar em seguida, já integrada à `IDEIA-058`):
     - Validação allowlist somente leitura em `src/renderer/utils/sqlTools.ts` reutilizando `classifySqlForTransaction()` (`category === 'read'`), acrescida de trava explícita contra `SELECT ... INTO` e comandos `EXEC`/procedimentos (`category === 'other'`), com mensagem amigável na interface quando bloqueado.
     - Controle de auto-refresh por aba em `src/renderer/stores/useQueryTabsStore.ts` e `src/renderer/components/SqlEditorPane.tsx`: seletor estilizado com intervalos pré-definidos (`5s`, `10s`, `30s`, `60s`, `5 min`) + valor customizado em segundos, snapshot congelado da última consulta aprovada, contagem regressiva discreta com pausa/parada rápida, backpressure (aguardar conclusão antes do próximo ciclo), pausa automática ao perder visibilidade/desconectar/fechar aba/cancelar, parada limpa ao acionar `clearTabResults` da `IDEIA-058`, aviso adicional em Produção e envio de `isAutoRefresh: true` em `executeTabQuery` (ignorando `IDEIA-055` e histórico Undo/Redo).
     - Destaque Visual de Alterações entre Ciclos ("Live Diff Flash") em `src/renderer/stores/useQueryTabsStore.ts`, `src/renderer/components/ResultsGrid.tsx`, `src/renderer/styles/tokens.css` e `src/renderer/styles/global.css`: diff leve em memória entre o resultado anterior e o atual, destacando temporariamente células alteradas e linhas novas via tokens CSS Clean/Dark e exibindo micro-indicador na barra da grade (`Atualizado há Xs • N alterações`).
   - Cobrir `clearTabResults`, recolhimento/auto-revelação de `panelLayout.ts`, allowlist somente leitura (incluindo CTEs com escrita e `SELECT ... INTO`), controle de timer/backpressure (incluindo parada ao limpar resultados) e cálculo de diff em memória com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar cada recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX` para cada recurso promovido.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar que `project_docs/checklist_master.md` (status `🧪` em `Recursos — Em Desenvolvimento`) e `status: em_testes` em `especificacao.md` estão sincronizados (`npm run sync:status`), além do campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
6. NÃO marcar nenhum recurso como `✅ Concluído`, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status das ideias de origem (permanecem `🚀 Promovida`). Encerrar apresentando o roteiro de testes de cada recurso e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 5 — Segurança de Transações no SO e Efeitos Visuais do Live Diff

- **Itens:** IDEIA-057, IDEIA-059
- **Depende de:** Lote 4
- **Iniciado em:** 28-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 5 do pacote v9 composto por IDEIA-057 (Aviso de Conexão Ativa com Transação Pendente via Notificação do SO) e IDEIA-059 (Modos de Efeito Visual do Live Diff no Auto-Refresh — Realce Fixo, Piscar Suave e Variantes):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-28_pacote_atualizacoes_v9.md --lote 5`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-057 e IDEIA-059 na branch `feature/pacote-atualizacoes-v9` usando `npm run rec:promover` e preencher `especificacao.md` e `plano_desenvolvimento.md` de cada recurso.
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, sem `<select>` nativo e sem `title` nativo) e as convenções do projeto:
   - IDEIA-057:
     - Fonte de verdade no processo `main`: enriquecer `openTabTransactions` em `src/main/connections/connectionManager.ts` com metadados (`startedAt`, nome da conexão, ambiente e indicador de instrução pendente de `COMMIT`/`ROLLBACK`), garantindo efeito nulo quando o modo autocommit estiver habilitado ou sem alterações pendentes.
     - Notificação nativa do SO em `src/main/index.ts` via API `Notification` do Electron ao perder foco (`blur`) ou minimizar/ocultar para a bandeja (`REC-018`), com debounce curto (5–10s) anti-spam + lembrete periódico opcional configurável em `SecuritySettings` (`src/renderer/stores/useSettingsStore.ts`, `src/renderer/components/SettingsModal.tsx`, `src/renderer/utils/settingsSearch.ts`), destaque prioritário para conexões de **Produção** e texto funcional sem jargões técnicos ou identificadores internos.
     - Clique na notificação reutiliza `focusMainWindow()` e envia evento IPC tipado (`src/shared/ipc.ts`, `src/preload/index.ts`, `src/renderer/App.tsx`) para focar diretamente a aba com transação pendente e aplicar destaque visual pulsante por ~2s nos botões **Confirmar** e **Reverter** da aba via token CSS em `src/renderer/styles/tokens.css`.
     - Reforço na Bandeja (`refreshTrayMenu()` em `src/main/index.ts`) exibindo alerta de transações pendentes e **Badge Persistente na Barra de Tarefas/Dock** via `BrowserWindow.setOverlayIcon()` (Windows) e `app.setBadgeCount()` (macOS/Linux) enquanto houver transação pendente.
   - IDEIA-059:
     - Espelhar `src/renderer/utils/sqlEditorCursor.ts` (`REC-030`) definindo `LiveDiffEffectMode` (`'solid' | 'smooth' | 'flash' | 'border' | 'off'` — **Fixo**, **Piscar suave**, **Flash gradual**, **Borda discreta** e **Desativado**) em `EditorSettings` (`src/renderer/stores/useSettingsStore.ts`, `src/renderer/components/SettingsModal.tsx` e `src/renderer/utils/settingsSearch.ts`), herdando persistência, exportação/backup e busca interna nas Configurações.
     - Implementação 100% guiada por CSS via atributo `data-live-diff-effect` em `.south-results-table-wrap` (`src/renderer/components/ResultsGrid.tsx`) e `@keyframes` puros em `src/renderer/styles/global.css` reaproveitando `td.is-diff-changed`, `tr.is-diff-added > td` e os tokens `--grid-diff-cell-bg`, `--grid-diff-cell-border` e `--grid-diff-row-bg`, sem loops de animação nem re-renderizações extras.
     - Mini-prévia animada ao vivo na página de Configurações (`SettingsModal.tsx`): micro-grade ilustrativa (2×2 células) usando as classes reais `is-diff-changed` e `is-diff-added` no tema ativo (Clean/Dark).
     - Alternância rápida em 1 clique no micro-indicador do Live Diff na barra da `ResultsGrid.tsx`, sincronizada com `useSettingsStore.ts`.
     - Acessibilidade automática via `@media (prefers-reduced-motion: reduce)` em `src/renderer/styles/global.css`, degradando `smooth` e `flash` para `solid` quando movimento reduzido estiver ativo no SO.
     - **Tooltip "Antes → Depois" nas Células Alteradas:** guardar o valor anterior apenas das células alteradas em `resultsDiff` (`src/renderer/stores/useQueryTabsStore.ts`) e exibir o comparativo (incluindo delta numérico quando aplicável) na tooltip delegada já existente em `ResultsGrid.tsx` (`readCellTooltipContent` via `data-cell-prev`).
   - Cobrir rastreamento de transações pendentes no `ConnectionManager`, regras de disparo/debounce/autocommit, atualização de badge, foco direto da aba, validação/persistência de `LiveDiffEffectMode`, armazenamento do valor anterior em `resultsDiff` e formatação da tooltip **Antes → Depois** (com delta numérico) com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar cada recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX` para cada recurso promovido.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar que `project_docs/checklist_master.md` (status `🧪` em `Recursos — Em Desenvolvimento`) e `status: em_testes` em `especificacao.md` estão sincronizados (`npm run sync:status`), além do campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
6. NÃO marcar nenhum recurso como `✅ Concluído`, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status das ideias de origem (permanecem `🚀 Promovida`). Encerrar apresentando o roteiro de testes de cada recurso e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e os próximos passos.
```

## Lote 6 — Ergonomia de Indentação no Editor SQL (Avançar/Recuar e Smart Backspace)

- **Itens:** IDEIA-060
- **Depende de:** Lote 5
- **Iniciado em:** 29-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 6 do pacote v9 composto por IDEIA-060 (Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-28_pacote_atualizacoes_v9.md --lote 6`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-060 na branch `feature/pacote-atualizacoes-v9` usando `npm run rec:promover` e preencher `especificacao.md` e `plano_desenvolvimento.md`.
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, sem `<select>` nativo e sem `title` nativo) e as convenções do projeto:
   - Estender diretamente `src/renderer/utils/sqlLineActions.ts` (`indent_line` e `outdent_line` em `applySqlLineAction(..., { indentStep })`) reutilizando `getLineBlockRange()`, preservação de `\r\n`/`\n` e reposicionamento de `selectionStart`/`selectionEnd`, usando sempre espaços conforme `editor.indentRainbowStep` (`normalizeIndentRainbowStep` de `src/renderer/utils/sqlIndentRainbow.ts`, `2`, `3` ou `4` espaços).
   - Substituir o `Tab` hardcoded de 2 espaços em `src/renderer/components/SqlEditorPane.tsx` pelo mesmo fluxo (`kind: 'indent'`, histórico atômico `REC-031` em `src/renderer/utils/sqlEditorHistory.ts`), respeitando `indentRainbowStep` e sem apagar texto selecionado em blocos multi-linha.
   - Atalhos universais com compatibilidade nativa ABNT2: `Ctrl+]` / `Ctrl+[` (`Cmd+]` / `Cmd+[` no macOS) priorizando `e.key === ']'` / `e.key === '['` com fallback para `e.code === 'BracketRight'` / `'BracketLeft'` (padrão do `REC-033`) em linha única ou bloco, além de `Tab` (bloco multi-linha com autocomplete fechado) e `Shift+Tab` (linha única ou bloco), evitando `Alt+←/→`.
   - **Snap to Indent Grid:** ao avançar ou recuar linhas desalinhadas (`isMisaligned` no *Indent-Rainbow* `REC-029`), ajustar automaticamente para o múltiplo mais próximo de `indentRainbowStep` (ao recuar, também remover `1` caractere `\t` quando a linha tiver origem em SQL colado/formatado com tabulação).
   - **Preservação de linhas vazias:** ao avançar blocos multi-linha, não inserir espaços soltos (*trailing whitespace*) em linhas vazias entre cláusulas, mantendo o comportamento normal quando o cursor estiver em uma única linha vazia.
   - **Smart Backspace na Área de Indentação:** adicionar função pura `computeSmartIndentBackspace` em `src/renderer/utils/sqlLineActions.ts` conectada ao `handleKeyDown` de `src/renderer/components/SqlEditorPane.tsx`; quando houver apenas espaços antes do cursor na linha (sem seleção), `Backspace` recua diretamente para o nível anterior de `indentRainbowStep`, sem empilhar entrada no histórico quando `changed: false`.
   - Cobrir `indent_line`, `outdent_line`, detecção ABNT2, snap to grid, preservação de linhas vazias em bloco, recuo de `\t` e `computeSmartIndentBackspace` com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar o recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX`.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar que `project_docs/checklist_master.md` (status `🧪` em `Recursos — Em Desenvolvimento`) e `status: em_testes` em `especificacao.md` estão sincronizados (`npm run sync:status`), além do campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
6. NÃO marcar o recurso como `✅ Concluído`, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status da ideia de origem (permanece `🚀 Promovida`). Encerrar apresentando o roteiro de testes e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e os próximos passos.
```
