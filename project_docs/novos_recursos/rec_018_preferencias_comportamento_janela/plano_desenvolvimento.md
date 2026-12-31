---
tipo: plano
rec: REC-018
titulo: Preferências de Comportamento da Janela (Iniciar Maximizado e Minimizar para a Bandeja)
criado: 2026-12-19
atualizado: 2026-12-19
---
# Plano de Desenvolvimento: Preferências de Comportamento da Janela (Iniciar Maximizado e Minimizar para a Bandeja)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e alinhamento funcional (escopo completo) | Agente / Usuário | ✅ | Concluído em 19-12-2026 |
| 2 | Criar módulo de preferências e geometria de janela (`src/main/windowPreferences.ts`) | Agente | ⬜ | Baixo |
| 3 | Contratos IPC (`src/shared/ipc.ts` e `src/preload/index.ts`) | Agente | ⬜ | Baixo |
| 4 | Integrar ciclo de vida da janela e menu inteligente da bandeja em `src/main/index.ts` | Agente | ⬜ | Médio |
| 5 | Atualizar store/UI (`SettingsModal.tsx`, `settingsSearch.ts`, `useSettingsStore.ts` se aplicável) | Agente | ⬜ | Baixo |
| 6 | Testes unitários Vitest em `tests/` + `npm run lint`, `npm test`, `npm run build` | Agente | ⬜ | Baixo |
| 7 | Fase `🧪 Em Testes` (`testes.md`) e homologação pelo usuário | Usuário / Agente | ⬜ | — |

## Arquitetura e Arquivos Impactados

- **`src/main/windowPreferences.ts` (novo):**
  - Funções puras testáveis para sanitização (`sanitizeWindowPreferences`), validação de visibilidade em múltiplos monitores (`resolveRestoredWindowBounds`) e persistência JSON em `userData/storage/window-preferences.json`.
  - Mantém defaults seguros (`startMaximized: false`, `minimizeToTrayOnClose: false`, `zoomFactor: 1`, `bounds: null`).
- **`src/shared/ipc.ts` e `src/preload/index.ts`:**
  - Declarar `WindowPreferences`, `WindowPreferencesPatch` e canais `WINDOW_GET_PREFERENCES` / `WINDOW_UPDATE_PREFERENCES`.
  - Expor `getWindowPreferences` e `updateWindowPreferences` em `SouthApi` (lembrar de espelhar `IPC_CHANNELS` inline no `preload` devido a `sandbox: true`).
- **`src/main/index.ts`:**
  - Carregar preferências antes de `createMainWindow()`.
  - Aplicar `bounds` validados (ou `1360×860` padrão) e `mainWindow.maximize()` se `startMaximized === true`.
  - Registrar listeners `resize` e `move` com *debounce* para persistir `bounds` somente quando a janela não estiver maximizada/minimizada.
  - Atualizar `close` para ocultar na bandeja (`mainWindow.hide()`) quando `minimizeToTrayOnClose === true && !quitRequested && !allowWindowClose && appTray !== null`.
  - Garantir `quitRequested = true` em `before-quit` e no clique de **Sair** na bandeja.
  - Extrair helper `buildTrayMenuTemplate(...)` (testável via Vitest) que recebe a lista de conexões ativas (filtradas via `connectionManager.listConnections()` + `connectionManager.isConnected(id)`) e constrói o menu inteligente com **Conexões ativas**, **Desconectar todas**, **Abrir South** e **Sair**.
  - Reconstruir o menu da bandeja após `CONNECTIONS_CONNECT`, `CONNECTIONS_DISCONNECT`, `CONNECTIONS_DELETE`, `CONNECTIONS_SAVE` e `disconnectAll()`.
- **`src/renderer/components/SettingsModal.tsx` e `src/renderer/utils/settingsSearch.ts`:**
  - Adicionar bloco **Comportamento da janela** na seção **Geral** com *switches* para *Iniciar com janela maximizada* e *Minimizar para a bandeja ao fechar*.
  - Sincronizar estado com `window.southApi.getWindowPreferences()` e persistir alterações via `window.southApi.updateWindowPreferences()`.
  - Adicionar metadados de busca em `settingsSearch.ts`.
- **`tests/windowPreferences.test.ts` (novo):**
  - Cobrir defaults (`false`), sanitização de valores inválidos/corrompidos, validação de `bounds` em múltiplos monitores (dentro da tela, fora da tela, monitor desconectado, dimensões abaixo do mínimo) e montagem do template do menu da bandeja (sem conexões, com conexões ativas e ação **Desconectar todas**).

## Dependências Técnicas
- Electron `screen`, `Tray`, `Menu`, `BrowserWindow` (já disponíveis).
- Reaproveitamento dos ícones em `build/` (`resolveAppIcon`).
- Coordenação com `REC-020` para evitar gravação concorrente em `window-preferences.json` (usar a mesma instância/helper de persistência).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Janela abrir fora da área visível após desconectar monitor secundário | Médio | Validar interseção mínima com `workArea` de `screen.getAllDisplays()`; cair para `1360×860` centralizado se inválida |
| Fechamento para bandeja impedir encerramento real ou atualização automática (`REC-010`) | Alto | Checar `quitRequested` e `allowWindowClose` antes de `event.preventDefault()`; `Sair` e `before-quit` sempre marcam `quitRequested = true` |
| **Desconectar todas** pela bandeja abortar transações abertas silenciosamente | Alto | Verificar `connectionManager.hasOpenTransactions()`; se houver, restaurar/focar a janela e disparar `APP_BEFORE_CLOSE` em vez de desconectar direto |
| Menu da bandeja ficar desatualizado após conectar/desconectar | Baixo | Centralizar `refreshTrayMenu()` e chamá-lo em todo handler IPC que altere sessões ou nomes de conexão |

## Notas de Implementação
- Escopo aprovado pelo usuário em 19-12-2026: **Completo** (iniciar maximizado, minimizar para bandeja com menu inteligente de conexões ativas + **Desconectar todas**, e memória de geometria/monitor).
- Seguir estritamente o Design System em `src/renderer/styles/` (tokens CSS Clean/Dark) e blindagem de termos técnicos na interface.
- Ao concluir implementação e verificações (`npm test`, `npm run lint`, `npm run build`), mover o recurso para `🧪 Em Testes` (nunca marcar `✅ Concluído` antes da homologação explícita do usuário).

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_018_preferencias_comportamento_janela.md](../../recursos_implementados/rec_018_preferencias_comportamento_janela.md)
- **Ideia de Origem:** [IDEIA-031: Preferências de Comportamento da Janela (Iniciar Maximizado e Minimizar para a Bandeja)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-031)
- **Requisito Funcional:** [RF-023](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
