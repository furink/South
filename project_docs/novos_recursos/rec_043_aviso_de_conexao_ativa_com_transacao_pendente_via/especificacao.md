---
tipo: especificacao
rec: REC-043
titulo: Aviso de Conexão Ativa com Transação Pendente via Notificação do SO
ideia:
  - IDEIA-057
rf:
  - RF-048
status: concluido
criado: 2026-12-28
atualizado: 2026-12-28
---
# Especificação: Aviso de Conexão Ativa com Transação Pendente via Notificação do SO

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-057`  
> **Requisito Funcional:** `RF-048`

## Visão Geral
O recurso **Aviso de Conexão Ativa com Transação Pendente via Notificação do SO** (`REC-043` / `RF-048`) protege o operador contra o esquecimento de alterações abertas em banco de dados quando o aplicativo South é minimizado, ocultado na bandeja ou perde o foco.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-048 | Aviso de Conexão Ativa com Transação Pendente via Notificação do SO | Alta |

## Requisitos Técnicos
- **Fonte de verdade no processo `main`:** `openTabTransactions` em `src/main/connections/connectionManager.ts` enriquecido com metadados (`connectionId`, `tabId`, `connectionName`, `environment`, `startedAt`, `hasPendingChanges`), sem efeito quando o modo autocommit estiver ativo ou sem alterações pendentes.
- **Rastreador e notificações nativas:** `src/main/transactionAlerts.ts` (`TransactionAlertTracker`, `buildPendingTransactionNotification`, `buildOverlayBadgeSvgDataUrl`) com debounce curto (`6s`) anti-spam, priorização de conexões de **Produção** e lembrete periódico opcional (`0`, `5`, `15` ou `30` minutos).
- **Integração Electron (`src/main/index.ts` e `src/main/windowPreferences.ts`):** `Notification` nativa nos eventos `blur`/`minimize`/`hide`, alerta no menu da bandeja (`refreshTrayMenu()`), badge numérico na barra de tarefas/dock (`setOverlayIcon` no Windows, `app.setBadgeCount` no macOS/Linux) e evento IPC `south:transaction:focus-pending` ao clicar na notificação.
- **Preferências e UI:** novos campos em `SecuritySettings` (`notifyPendingTransactionOnBlur`, `pendingTransactionReminderMinutes`) configuráveis em `SettingsModal.tsx` usando `SearchableSelect` (sem `<select>` nativo) e destaque visual pulsante por ~2,2s nos botões **Confirmar** e **Reverter** da aba focada (`SqlEditorPane.tsx`, token `--tx-alert-pulse-ring`).

## Interface / UX
- Texto funcional claro nas notificações e bandeja, sem jargões técnicos ou identificadores internos.
- Destaque pulsante nos botões de transação adaptado aos temas Clean e Dark, respeitando `prefers-reduced-motion`.

## Critérios de Aceite
- [x] Implementação de código finalizada e validada.
- [x] Validações de build, testes unitários e lint executadas com sucesso.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- Nenhuma dependência externa impeditiva.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_043_aviso_de_conexao_ativa_com_transacao_pendente_via.md](../../recursos_implementados/rec_043_aviso_de_conexao_ativa_com_transacao_pendente_via.md)
- **Ideia de Origem:** [IDEIA-057: Aviso de Conexão Ativa com Transação Pendente via Notificação do SO](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-057)
- **Requisito Funcional:** [RF-048](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
