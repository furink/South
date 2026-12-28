---
tipo: plano_lotes
titulo: Pacote de Atualizações v9 — Modo Script e Autocomplete Assistido de JOIN
branch: feature/pacote-atualizacoes-v9
criado: 2026-12-28
atualizado: 2026-12-28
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
- **Iniciado em:** —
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

## Lote 4 — Monitoramento em Tempo Real (Auto-Refresh Somente Leitura e Live Diff)

- **Itens:** IDEIA-056
- **Depende de:** Lote 3
- **Iniciado em:** —
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 4 do pacote v9 composto por IDEIA-056 (Atualização Automática Configurável de Consultas — Auto-Refresh com Trava Somente Leitura e Live Diff Flash):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-28_pacote_atualizacoes_v9.md --lote 4`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-056 na branch `feature/pacote-atualizacoes-v9` usando `npm run rec:promover` e preencher `especificacao.md` e `plano_desenvolvimento.md`.
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, sem `<select>` nativo e sem `title` nativo) e as convenções do projeto:
   - Validação allowlist somente leitura em `src/renderer/utils/sqlTools.ts` reutilizando `classifySqlForTransaction()` (`category === 'read'`), acrescida de trava explícita contra `SELECT ... INTO` e comandos `EXEC`/procedimentos (`category === 'other'`), com mensagem amigável na interface quando bloqueado.
   - Controle de auto-refresh por aba em `src/renderer/stores/useQueryTabsStore.ts` e `src/renderer/components/SqlEditorPane.tsx`: seletor estilizado com intervalos pré-definidos (`5s`, `10s`, `30s`, `60s`, `5 min`) + valor customizado em segundos, snapshot congelado da última consulta aprovada, contagem regressiva discreta com pausa/parada rápida, backpressure (aguardar conclusão antes do próximo ciclo), pausa automática ao perder visibilidade/desconectar/fechar aba/cancelar, aviso adicional em Produção e envio de `isAutoRefresh: true` em `executeTabQuery` (ignorando `IDEIA-055` e histórico Undo/Redo).
   - Destaque Visual de Alterações entre Ciclos ("Live Diff Flash") em `src/renderer/stores/useQueryTabsStore.ts`, `src/renderer/components/ResultsGrid.tsx`, `src/renderer/styles/tokens.css` e `src/renderer/styles/global.css`: diff leve em memória entre o resultado anterior e o atual, destacando temporariamente células alteradas e linhas novas via tokens CSS Clean/Dark e exibindo micro-indicador na barra da grade (`Atualizado há Xs • N alterações`).
   - Cobrir allowlist somente leitura (incluindo CTEs com escrita e `SELECT ... INTO`), controle de timer/backpressure e cálculo de diff em memória com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar o recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX`.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar que `project_docs/checklist_master.md` (status `🧪` em `Recursos — Em Desenvolvimento`) e `status: em_testes` em `especificacao.md` estão sincronizados (`npm run sync:status`), além do campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
6. NÃO marcar o recurso como `✅ Concluído`, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status da ideia de origem (permanecem `🚀 Promovida`). Encerrar apresentando o roteiro de testes e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e os próximos passos.
```
