---
tipo: plano
rec: REC-043
titulo: Aviso de Conexão Ativa com Transação Pendente via Notificação do SO
criado: 2026-12-28
atualizado: 2026-12-28
---
# Plano de Desenvolvimento: Aviso de Conexão Ativa com Transação Pendente via Notificação do SO

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Implementação do código | Agente | ✅ | — |
| 3 | Testes e homologação | Usuário / Agente | 🧪 | — |

## Dependências Técnicas
- Integração com `Notification`, `Tray`, `BrowserWindow.setOverlayIcon` e `app.setBadgeCount` do Electron.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Excesso de notificações ao alternar janelas rapidamente | Médio | Debounce de 6s com cancelamento imediato ao retornar o foco |
| Divergência de layout | Baixo | Uso de `SearchableSelect`, `ToggleSwitch` e tokens CSS Clean/Dark |

## Notas de Implementação
- Criado `src/main/transactionAlerts.ts` com lógica pura testável e `tests/transactionAlerts.test.ts`.
- Atualizados `connectionManager.ts`, `windowPreferences.ts`, `src/main/index.ts`, `src/shared/ipc.ts`, `src/preload/index.ts`, `useSettingsStore.ts`, `settingsSearch.ts`, `SettingsModal.tsx`, `App.tsx`, `SqlEditorPane.tsx`, `tokens.css` e `global.css`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_043_aviso_de_conexao_ativa_com_transacao_pendente_via.md](../../recursos_implementados/rec_043_aviso_de_conexao_ativa_com_transacao_pendente_via.md)
- **Ideia de Origem:** [IDEIA-057: Aviso de Conexão Ativa com Transação Pendente via Notificação do SO](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-057)
- **Requisito Funcional:** [RF-048](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
