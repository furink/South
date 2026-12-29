---
tipo: especificacao
rec: REC-042
titulo: Atualização Automática Configurável de Consultas (Auto-Refresh) com Trava Somente Leitura
ideia:
  - IDEIA-056
rf:
  - RF-047
status: concluido
criado: 2026-12-28
atualizado: 2026-12-28
---
# Especificação: Atualização Automática Configurável de Consultas (Auto-Refresh) com Trava Somente Leitura

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-056`  
> **Requisito Funcional:** `RF-047`

## Visão Geral
Disponibiliza controle de atualização automática (auto-refresh) por aba no Editor SQL para reexecutar periodicamente a última consulta de leitura aprovada, com trava estrita somente leitura, backpressure, pausa automática em eventos de ciclo de vida e destaque visual temporário das células e linhas alteradas entre ciclos (**Live Diff Flash**).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-047 | Atualização automática configurável por aba com trava estrita somente leitura, snapshot congelado e destaque visual de alterações entre ciclos | Alta |

## Requisitos Técnicos
- Validador allowlist `validateSqlForAutoRefresh(sql)` em `src/renderer/utils/sqlTools.ts`, reaproveitando `classifySqlForTransaction()` (`category === 'read'`) com bloqueio explícito contra `SELECT ... INTO` no nível raiz (incluindo corpos de CTE) e comandos procedurais (`EXEC`, `EXECUTE`, `CALL`, `DO`, `MERGE`, `COPY`, `GRANT`, `REVOKE`, `LOCK`).
- Utilitário puro `src/renderer/utils/resultsDiff.ts` (`computeResultsDiff`, `formatRelativeUpdateAge`, `formatDiffChangesLabel`) comparando em memória o resultado anterior e o atual (limite seguro de 500 linhas por ciclo) para identificar células alteradas e linhas novas.
- Gerenciamento por aba em `src/renderer/stores/useQueryTabsStore.ts` (`autoRefreshByTabId`, `resultsDiffByTabId`, `startTabAutoRefresh`, `pauseTabAutoRefresh`, `resumeTabAutoRefresh`, `stopTabAutoRefresh`, `setTabAutoRefreshInterval`, `tickTabAutoRefresh`, `pauseAllAutoRefreshByVisibility`, `resumeAutoRefreshAfterVisibility`, `pauseAutoRefreshForConnection`).
- Envio de `isAutoRefresh: true` em `executeTabQuery`, ignorando formatação automática ao executar (`REC-040`), preservando o texto editado e sem registrar entradas adicionais no histórico Desfazer/Refazer (`REC-031`).
- Backpressure (aguarda término da consulta anterior antes de disparar novo ciclo), pausa automática ao ocultar a janela (`visibilitychange`), cancelar manualmente, desconectar ou ocorrer erro de execução, e encerramento limpo ao acionar `clearTabResults` (`REC-041`).

## Interface / UX
- Controle compacto **Auto** na barra do Editor SQL (`src/renderer/components/SqlEditorPane.tsx`) ao lado do limite de linhas, abrindo popover estilizado com intervalos pré-definidos (`5s`, `10s`, `30s`, `60s`, `5 min`), entrada numérica personalizada (`2`–`3600` segundos), aviso adicional em conexões de **Produção** e alerta amigável quando a consulta for bloqueada pela trava somente leitura.
- Durante a execução ativa, exibe contagem regressiva em segundos com ações rápidas de pausar/parar e indicador de espera durante backpressure.
- Na barra da grade (`src/renderer/components/ResultsGrid.tsx`), exibe micro-indicador com idade da atualização e total de alterações (ex.: `Atualizado há 4s • 2 alterações`) e animação suave de destaque nas células modificadas e linhas novas usando tokens CSS (`--grid-diff-cell-*` e `--grid-diff-row-*`) em `tokens.css` (Clean e Dark).

## Critérios de Aceite
- [x] Allowlist somente leitura bloqueia DML, DDL, CTE com escrita, `SELECT ... INTO`, procedimentos e comandos de transação.
- [x] Snapshot congelado evita disparar consultas pela metade durante a edição.
- [x] Backpressure e pausas automáticas por visibilidade, erro, cancelamento e desconexão validados.
- [x] Live Diff Flash destaca células alteradas e linhas novas nos temas Clean e Dark.
- [x] Parada limpa integrada ao botão **Limpar resultados** (`REC-041`).
- [x] Validações de build, testes e lint executadas com sucesso.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-015` (Classificação e proteção de instruções SQL)
- `REC-031` (Histórico Desfazer/Refazer preservado)
- `REC-040` (Bypass de formatação automática via `isAutoRefresh: true`)
- `REC-041` (Parada limpa ao limpar resultados da aba)

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_042_atualizacao_automatica_configuravel_de_consultas_a.md](../../recursos_implementados/rec_042_atualizacao_automatica_configuravel_de_consultas_a.md)
- **Ideia de Origem:** [IDEIA-056: Atualização Automática Configurável de Consultas (Auto-Refresh) com Trava Somente Leitura](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-056)
- **Requisito Funcional:** [RF-047](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
