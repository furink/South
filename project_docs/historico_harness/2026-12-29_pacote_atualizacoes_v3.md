---
tipo: plano_lotes
titulo: Pacote de Atualizações v3 — Grade de Resultados Avançada, Painéis Auxiliares, Edição Inline e Diff
branch: feature/pacote-atualizacoes-v3
criado: 2026-12-29
atualizado: 2026-12-30
---

# Pacote de Atualizações v3 — Grade de Resultados Avançada, Painéis Auxiliares, Edição Inline e Diff

## Lote 1 — Base de Seleção, Modos de Cursor e Highlight na Grade

- **Itens:** IDEIA-013, IDEIA-014
- **Depende de:** —
- **Iniciado em:** 29-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 1 do pacote v3 composto por IDEIA-013 (Modos de Operação do Cursor na Grade de Resultados — Padrão, Pan e Seleção) e IDEIA-014 (Destaque de Valores Iguais na Grade de Resultados):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-29_pacote_atualizacoes_v3.md --lote 1`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-013 e IDEIA-014 na branch `feature/pacote-atualizacoes-v3` usando `npm run rec:promover` (sincronizando o Trello via skill `sincronizar-trello` após cada promoção) e preencher `especificacao.md` e `plano_desenvolvimento.md` de cada recurso.
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, proibido `title` nativo e `<select>` nativo — usar `Tooltip` e `SearchableSelect`; blindagem de detalhes técnicos na UI):
   - IDEIA-013: adicionar controle segmentado compacto `[Padrão | Pan | Seleção]` na barra superior de `src/renderer/components/ResultsGrid.tsx` com tooltips estilizadas (`Tooltip.tsx`); implementar modo Pan (`grab`/`grabbing`) com rolagem fluida por arraste horizontal/vertical e Pan temporário segurando `Espaço` ou botão do meio do mouse nos demais modos; implementar modo Seleção (`crosshair`) com seleção de célula única, faixa contígua (`Shift+Clique` ou arraste), seleção alternada (`Ctrl+Clique`) e seleção de coluna inteira via utilitário puro `src/renderer/utils/gridSelection.ts`; implementar menu de contexto e atalhos de cópia inteligente (`IN (...)`, `CSV`, `JSON`, tabela Markdown e `INSERT`) via utilitário puro `src/renderer/utils/gridCopy.ts`.
   - IDEIA-014: ao selecionar uma célula na Grade de Resultados, destacar automaticamente todas as células visíveis com valor exatamente igual (independentemente da coluna), ignorando `NULL`/vazio por padrão, com comparação `O(1)` por célula renderizada, tokens CSS semânticos dedicados (modos Clean e Dark com contraste AA) e indicador discreto da quantidade de ocorrências na barra da grade.
   - Cobrir utilitários puros (`gridSelection.ts`, `gridCopy.ts` e lógica de igualdade) e fluxos principais com testes unitários em `tests/`.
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

## Lote 2 — Painel de Cálculo Acoplado e Widget Destacável

- **Itens:** IDEIA-012
- **Depende de:** Lote 1
- **Iniciado em:** 29-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 2 do pacote v3 composto por IDEIA-012 (Painel de Cálculo de Células Selecionadas — Acoplado e Widget Destacável):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-29_pacote_atualizacoes_v3.md --lote 2`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-012 na branch `feature/pacote-atualizacoes-v3` usando `npm run rec:promover` (sincronizando o Trello via skill `sincronizar-trello`) e preencher `especificacao.md` e `plano_desenvolvimento.md`.
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, proibido `title` nativo e `<select>` nativo — usar `Tooltip` e `SearchableSelect`; blindagem de detalhes técnicos na UI):
   - Motor estatístico puro em `src/renderer/utils/gridCalculations.ts`, calculando dinamicamente conforme o tipo de dado (numéricos, datas/horários e textos): Contagem, Distintos, Soma, Mínimo, Máximo, Média, Nulos, Mediana e Moda, incluindo alternância opcional de interpretação numérica vs. texto.
   - Painel lateral auxiliar `src/renderer/components/ResultsAuxPanel.tsx` acoplado à Grade de Resultados (`src/renderer/components/ResultsGrid.tsx`), já estruturado em abas para acomodar `Cálculo | Valor`, com ações rápidas para copiar valor calculado em um clique, configurar métricas visíveis e ocultar/exibir o painel.
   - Modo Widget Destacável via `BrowserWindow` secundária leve e sem moldura (`frame: false`, `resizable: true`, opção `alwaysOnTop`) no processo principal (`src/main/`), exposição tipada em `src/preload/` e contratos em `src/shared/ipc.ts`, sincronizando em tempo real o resumo calculado e o tema ativo (Clean/Dark/Dev), com retorno instantâneo ao modo acoplado.
   - Cobrir o motor estatístico (`gridCalculations.ts`) com testes unitários em `tests/` para números inteiros/decimais, datas e horários, strings, nulos e conjuntos mistos.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar o recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX` para o recurso promovido.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar que `project_docs/checklist_master.md` (status `🧪` em `Recursos — Em Desenvolvimento`) e `status: em_testes` em `especificacao.md` estão sincronizados (`npm run sync:status`), além do campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
   - Sincronizar o Trello (skill `sincronizar-trello`), movendo o card para **Em Testes**.
6. NÃO marcar nenhum recurso como `✅ Concluído`, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status da ideia de origem (permanece `🚀 Promovida`). Encerrar apresentando o roteiro de testes e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 3 — Painel de Visualização e Formatação de Valor de Célula

- **Itens:** IDEIA-015
- **Depende de:** Lote 2
- **Iniciado em:** 29-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 3 do pacote v3 composto por IDEIA-015 (Painel de Visualização e Formatação de Valor de Célula):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-29_pacote_atualizacoes_v3.md --lote 3`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-015 na branch `feature/pacote-atualizacoes-v3` usando `npm run rec:promover` (sincronizando o Trello via skill `sincronizar-trello`) e preencher `especificacao.md` e `plano_desenvolvimento.md`.
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, proibido `title` nativo e `<select>` nativo — usar `Tooltip` e `SearchableSelect`; blindagem de detalhes técnicos na UI):
   - Utilitários puros de detecção e formatação em `src/renderer/utils/cellValueFormatter.ts` cobrindo: JSON (formatado, compactado/minificado, estrutura de árvore e caminho JSONPath), Texto (busca interna com contagem e navegação), Data/Hora (máscaras `DD-MM-YYYY`, `DD/MM/YYYY`, `DD/MM/YY`, `DD-MM-YYYY HH:mm:ss`, `DD/MM/YYYY HH:mm:ss`, `YYYYMMDD` e `YYYY-MM-DD`), XML (formatado com indentação), HTML (código) e Binário (representação hexadecimal com coluna de caracteres legíveis).
   - Componente `src/renderer/components/CellValuePanel.tsx` integrado como aba **Valor** ao lado de **Cálculo** em `src/renderer/components/ResultsAuxPanel.tsx`, com detecção automática e `SearchableSelect` para seleção manual de formato, árvore colapsável interativa para JSON (com cópia de valor e caminho do nó), alternância de quebra de linha (*word wrap*) em Texto, busca interna em JSON/Texto com destaque e navegação entre ocorrências, cópia no formato selecionado e pré-visualização segura de HTML em `iframe` com `sandbox` restritivo (sem execução de scripts).
   - Cobrir os formatadores de JSON, data, XML, binário e busca interna com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar o recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX` para o recurso promovido.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar que `project_docs/checklist_master.md` (status `🧪` em `Recursos — Em Desenvolvimento`) e `status: em_testes` em `especificacao.md` estão sincronizados (`npm run sync:status`), além do campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
   - Sincronizar o Trello (skill `sincronizar-trello`), movendo o card para **Em Testes**.
6. NÃO marcar nenhum recurso como `✅ Concluído`, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status da ideia de origem (permanece `🚀 Promovida`). Encerrar apresentando o roteiro de testes e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 4 — Edição Inline de Registros na Grade (Fase 1)

- **Itens:** IDEIA-021
- **Depende de:** Lote 3
- **Iniciado em:** 29-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 4 do pacote v3 composto pela Fase 1 aprovada da IDEIA-021 (Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-29_pacote_atualizacoes_v3.md --lote 4`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-021 na branch `feature/pacote-atualizacoes-v3` usando `npm run rec:promover` (sincronizando o Trello via skill `sincronizar-trello`) e preencher `especificacao.md` e `plano_desenvolvimento.md` refletindo o escopo da Fase 1 (sem inserção, duplicação ou exclusão de linhas, que ficam para a Fase 2 futura).
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, proibido `title` nativo e `<select>` nativo — usar `Tooltip` e `SearchableSelect`; blindagem de detalhes técnicos na UI) e a separação estrita de processos Electron:
   - Metadados de editabilidade em `src/shared/database.ts`: identificar se a consulta é originada de uma única tabela base (sem `JOIN`, `UNION`, `GROUP BY`, `DISTINCT` ou agregações no nível raiz) e inclui `PK` ou índice único (`UNIQUE`, incluindo `R_E_C_N_O_`); consultas não editáveis retornam o motivo em linguagem funcional clara.
   - Canal IPC e implementação nos 3 adaptadores (`src/main/database/postgresAdapter.ts`, `mysqlAdapter.ts`, `mssqlAdapter.ts`, `src/main/ipc.ts` e `src/preload/`) para persistência 100% parametrizada (`$1`, `?`, `@p1`) com validação `affectedRows === 1` por registro atualizado: em modo transacional Manual/Inteligente (`REC-014`), executa dentro da transação aberta da aba; em modo Auto-commit, envolve o lote em transação atômica própria com rollback integral em caso de falha.
   - Na Grade de Resultados (`src/renderer/components/ResultsGrid.tsx`) e store (`src/renderer/stores/useQueryTabsStore.ts`): indicador visual Editável (verde/lápis) ou Somente Leitura (cadeado) com tooltip funcional; edição inline de células existentes em *staging* local com destaque visual via tokens CSS e contador de pendências; ação/atalho rápido para **Definir como NULL** (distinção explícita entre `NULL` e `""`); reversão granular por célula com tooltip do valor original; barra de ações **Salvar**, **Cancelar** e modal **Ver SQL** (com cópia dos comandos gerados e confirmação reforçada em conexões de Produção via `REC-015`).
   - Integração bidirecional com `src/renderer/components/CellValuePanel.tsx` (`IDEIA-015`), permitindo editar textos longos, JSON, XML ou datas no painel lateral refletindo diretamente no *staging* da grade.
   - Guarda contra perda acidental alertando antes de fechar a aba, re-executar a consulta ou trocar de base enquanto houver edições pendentes não salvas.
   - Cobrir análise de editabilidade, geração de SQL de preview, staging, reversão granular e validações dos adaptadores com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar o recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX` para o recurso promovido.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar que `project_docs/checklist_master.md` (status `🧪` em `Recursos — Em Desenvolvimento`) e `status: em_testes` em `especificacao.md` estão sincronizados (`npm run sync:status`), além do campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
   - Sincronizar o Trello (skill `sincronizar-trello`), movendo o card para **Em Testes**.
6. NÃO marcar nenhum recurso como `✅ Concluído`, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status da ideia de origem (permanece `🚀 Promovida`). Encerrar apresentando o roteiro de testes e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 5 — Comparador Visual de Resultados entre Duas Abas (Diff de Dados)

- **Itens:** IDEIA-018
- **Depende de:** Lote 3
- **Iniciado em:** 30-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 5 do pacote v3 composto por IDEIA-018 (Comparador Visual de Resultados entre Duas Abas — Diff de Dados):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-29_pacote_atualizacoes_v3.md --lote 5`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-018 na branch `feature/pacote-atualizacoes-v3` usando `npm run rec:promover` (sincronizando o Trello via skill `sincronizar-trello`) e preencher `especificacao.md` e `plano_desenvolvimento.md` registrando a decisão de exibição em modal amplo (overlay).
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, proibido `title` nativo e `<select>` nativo — usar `Tooltip` e `SearchableSelect`; blindagem de detalhes técnicos na UI):
   - Motor puro de comparação em memória em `src/renderer/utils/resultsTabDiff.ts`, suportando pareamento por índice de linha (padrão) ou por uma ou mais colunas-chave escolhidas pelo usuário (ex.: `id`, `protocolo`), classificação de linhas adicionadas, removidas e modificadas, divergências por célula, tratamento de tipos variados e colunas ausentes.
   - Componente `src/renderer/components/ResultsDiffModal.tsx` exibido como **Modal amplo (overlay)** acionado por botão na barra da Grade de Resultados ou da aba (mantendo as abas SQL intactas), com seleção das duas abas (incluindo conexões ou bases distintas) via `SearchableSelect`, visão lado a lado com tokens CSS semânticos (Clean e Dark), filtro rápido *Somente diferenças*, exportação opcional do resumo de divergências e inspeção de campos divergentes longos reutilizando os formatadores do Painel de Valor (`src/renderer/utils/cellValueFormatter.ts` — `IDEIA-015`).
   - Cobrir o algoritmo de comparação (`resultsTabDiff.ts`) com testes unitários em `tests/` (índice, chave única, chave composta, linhas adicionadas/removidas, tipos mistos, nulos e colunas divergentes).
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar o recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX` para o recurso promovido.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar que `project_docs/checklist_master.md` (status `🧪` em `Recursos — Em Desenvolvimento`) e `status: em_testes` em `especificacao.md` estão sincronizados (`npm run sync:status`), além do campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
   - Sincronizar o Trello (skill `sincronizar-trello`), movendo o card para **Em Testes**.
6. NÃO marcar nenhum recurso como `✅ Concluído`, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status da ideia de origem (permanece `🚀 Promovida`). Encerrar apresentando o roteiro de testes e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 6 — Inserção, Duplicação e Exclusão de Linhas na Grade

- **Itens:** IDEIA-061
- **Depende de:** Lote 4
- **Iniciado em:** 30-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 6 do pacote v3 composto por IDEIA-061 (Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados — Fase 2 da IDEIA-021):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-29_pacote_atualizacoes_v3.md --lote 6`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-061 na branch `feature/pacote-atualizacoes-v3` usando `npm run rec:promover` (sincronizando o Trello via skill `sincronizar-trello`) e preencher `especificacao.md` e `plano_desenvolvimento.md`.
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, proibido `title` nativo e `<select>` nativo — usar `Tooltip` e `SearchableSelect`; blindagem de detalhes técnicos na UI) e a separação estrita de processos Electron:
   - Reaproveitar integralmente o motor de editabilidade (`SELECT` de tabela única com `PK`/`UNIQUE`), o *staging* local, o contador de pendências, o modal **Ver SQL** e a guarda contra perda acidental entregues na `IDEIA-021` (Lote 4).
   - Na barra de ações e no menu de contexto de `src/renderer/components/ResultsGrid.tsx` e no store `src/renderer/stores/useQueryTabsStore.ts`: adicionar **Inserir nova linha (`+`)** com suporte explícito a `DEFAULT`, autoincremento e `NULL`; **Duplicar linha** clonando valores em linha rascunho e limpando colunas autoincrementais/`UNIQUE` quando aplicável; **Excluir linha** marcando uma ou mais linhas selecionadas para remoção em *staging* com destaque visual semântico via tokens CSS e opção de reverter/desmarcar antes de salvar.
   - Estender o canal IPC e os 3 adaptadores (`src/main/database/postgresAdapter.ts`, `mysqlAdapter.ts`, `mssqlAdapter.ts`, `src/main/ipc.ts` e `src/preload/`) para aplicar `INSERT` e `DELETE` 100% parametrizados (`$1`, `?`, `@p1`) em conjunto com os `UPDATE` pendentes, validando `affectedRows === 1` por operação e respeitando a omissão de colunas `DEFAULT`/autoincremento no `INSERT`.
   - Garantir integração com `REC-014` (transação da aba em modo Manual/Inteligente; transação atômica própria com rollback integral em modo Auto-commit) e `REC-015` (confirmação reforçada em conexões de Produção quando houver exclusões pendentes).
   - Atualizar o modal **Ver SQL** para exibir com clareza e permitir copiar os comandos `INSERT`, `UPDATE` e `DELETE` do lote pendente.
   - Cobrir geração de `INSERT`/`DELETE`, tratamento de `DEFAULT`/autoincremento, duplicação com limpeza de chave, *staging*/reversão granular e validações dos adaptadores com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar o recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX` para o recurso promovido.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar que `project_docs/checklist_master.md` (status `🧪` em `Recursos — Em Desenvolvimento`) e `status: em_testes` em `especificacao.md` estão sincronizados (`npm run sync:status`), além do campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
   - Sincronizar o Trello (skill `sincronizar-trello`), movendo o card para **Em Testes**.
6. NÃO marcar nenhum recurso como `✅ Concluído`, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status da ideia de origem (permanece `🚀 Promovida`). Encerrar apresentando o roteiro de testes e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 7 — Importação de Conexões de Outros Clientes de SGBD

- **Itens:** IDEIA-072
- **Depende de:** —
- **Iniciado em:** 30-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 7 do pacote v3 composto por IDEIA-072 (Importação de Conexões de Outros Clientes de SGBD — Detecção Local, Arquivo, Connection String, .env e docker-compose.yml):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-29_pacote_atualizacoes_v3.md --lote 7`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-072 na branch `feature/pacote-atualizacoes-v3` usando `npm run rec:promover` e preencher `especificacao.md` e `plano_desenvolvimento.md` contemplando todos os itens do refinamento de ROI.
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, proibido `title` nativo e `<select>` nativo — usar `Tooltip` e `SearchableSelect`; blindagem de detalhes técnicos na UI) e a separação estrita de processos Electron:
   - Módulo de importação no processo `main` (`src/main/connections/importers/`) com detector de caminhos padrão (Windows, macOS, Linux) e *parsers* puros e isolados para: DBeaver (`data-sources.json`), pgAdmin 4 (`servers.json`), HeidiSQL (arquivo exportado `.txt`, sem leitura do Registro do Windows nesta v1), DataGrip/JetBrains (`dataSources.xml`), arquivos `.env` (`DATABASE_URL`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME` e variáveis nativas do PostgreSQL) e `docker-compose.yml` (serviços `postgres`, `mysql`, `mariadb`, `mssql` com resolução da porta publicada no host).
   - Parser puro de *Connection String* (`postgres://`, `mysql://`, `Server=...`) em `src/shared/` reutilizado tanto pelo Assistente de Importação quanto por um botão "Colar string de conexão" direto em `src/renderer/components/ConnectionModal.tsx` (sem IPC adicional).
   - Inferência automática de ambiente e proteção destrutiva (`prod`/`prd`/`live` → `production`; `hml`/`homol`/`stg` → `staging`; demais → `development`) preenchendo `environment` e `destructivePolicy` (`src/shared/database.ts`), mapeamento de pastas/grupos para `group` (`groupConnections()` em `ConnectionsSidebar.tsx`) e resumo discreto de conexões ignoradas por motor não suportado.
   - Verificação de disponibilidade de rede em lote (TCP) na prévia via `net.createConnection` no processo `main` (timeout curto de ~2s e limite de concorrência), exibindo status de acessibilidade (`Acessível` / `Inacessível ou requer VPN`) sem autenticar no banco.
   - Persistência segura via `ConnectionRepository.save()` sem tentar descriptografar cofres de terceiros, combinada com prompt rápido de senha sob demanda na primeira conexão quando `hasPassword === false` (com opção "Salvar no cofre seguro" via `SecretStore`).
   - Modal de Importação com dois modos (Detectar no PC / Selecionar arquivo ou pasta / Colar Connection String), tabela de prévia selecionável, resolução de duplicidades no *renderer* contra `useConnectionsStore` (**Ignorar**, **Importar como cópia** ou **Atualizar existente**) e pontos de entrada no estado vazio de `ConnectionsSidebar.tsx`, no fluxo de nova conexão e na aba Backup de `SettingsModal.tsx`.
   - Cobrir todos os *parsers* puros, inferência de ambiente, detecção de duplicidades e verificação TCP com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar o recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX` para o recurso promovido.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar que `project_docs/checklist_master.md` (status `🧪` em `Recursos — Em Desenvolvimento`) e `status: em_testes` em `especificacao.md` estão sincronizados (`npm run sync:status`), além do campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
6. NÃO marcar o recurso como `✅ Concluído`, NÃO criar arquivo em `project_docs/recursos_implementados/` e NÃO alterar o status da ideia de origem (permanece `🚀 Promovida`). Encerrar apresentando o roteiro de testes e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 8 — Ergonomia de Conexões e Grupos (Tela Principal e Menu Lateral)

- **Itens:** IDEIA-073, IDEIA-074
- **Depende de:** —
- **Iniciado em:** 30-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 8 do pacote v3 composto por IDEIA-073 (Exibir o Grupo da Conexão na Tela Principal e Sessão Ativa) e IDEIA-074 (Grupos de Conexões Colapsáveis e Modo Compacto no Menu Lateral):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-29_pacote_atualizacoes_v3.md --lote 8`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-073 e IDEIA-074 na branch `feature/pacote-atualizacoes-v3` usando `npm run rec:promover` e preencher `especificacao.md` e `plano_desenvolvimento.md` de cada recurso contemplando todos os itens do refinamento de ROI.
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, proibido `title` nativo e `<select>` nativo — usar `Tooltip` e `SearchableSelect`; blindagem de detalhes técnicos na UI):
   - IDEIA-073 (`src/renderer/App.tsx` e `src/renderer/styles/global.css`): exibir o grupo da conexão como selo discreto com ícone de pasta ao lado do título no cabeçalho `.south-detail-title` (mantendo simetria do grid de 4 cards em `.south-detail-grid`) e replicar o grupo no cabeçalho da sessão ativa após conectar; exibir selo semântico de ambiente (`Dev`, `Homol`, `Prod` — `REC-024`) omitindo o selo do grupo quando vazio; aplicar truncamento com reticências e `Tooltip` oficial; permitir alternância rápida em 1 clique entre conexões irmãs do mesmo grupo (via `useConnectionsStore` / `selectConnection`, sem IPC adicional); adicionar cópia em 1 clique nos metadados de `.south-detail-grid` (`Servidor`, `Banco de dados`, `Usuário`) com `Tooltip` e feedback visual, além de botão discreto **Testar** ao lado de **Editar** reutilizando `testConnection`.
   - IDEIA-074 (`src/renderer/components/ConnectionsSidebar.tsx` e `src/renderer/styles/global.css`): tornar os cabeçalhos de grupo colapsáveis (`button` com `aria-expanded`, chevron rotativo e contagem de conexões) com persistência em `localStorage`; exibir indicador verde discreto com contador e `Tooltip` listando conexões ativas quando um grupo recolhido possuir sessões abertas (`statuses`); adicionar botão global "Recolher todos / Expandir todos" ao lado do `+` no cabeçalho `Conexões (N)` quando houver 2+ grupos; expandir automaticamente grupos com resultados durante a busca (sem sobrescrever o estado salvo) e ao selecionar externamente uma conexão de um grupo recolhido (sinergia direta com `IDEIA-073`); animar abertura/fechamento em CSS puro (`grid-template-rows: 1fr` → `0fr`); implementar Modo "Foco de Grupo" via `Alt+Clique` no cabeçalho do grupo e Modo Lista Compacta dos cards (`Normal | Compacto`) com ações no *hover*, `Tooltip` reutilizando `buildConnectionTooltipData` e persistência em `localStorage`.
   - Cobrir utilitários/regras de estado (colapso, persistência, foco de grupo, auto-expansão, conexões irmãs e cópia) com testes unitários em `tests/`.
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
