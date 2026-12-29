---
tipo: plano
rec: REC-019
titulo: Instância Única do Aplicativo com Foco na Janela Principal
criado: 2026-12-19
atualizado: 2026-12-19
---
# Plano de Desenvolvimento: Instância Única do Aplicativo com Foco na Janela Principal

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e alinhamento de escopo (sem abertura de `.sql` via CLI) | Agente / Usuário | ✅ | Concluído em 19-12-2026 |
| 2 | Criar helper puro e testável (`src/main/singleInstance.ts`) | Agente | ⬜ | Baixo |
| 3 | Integrar `requestSingleInstanceLock()` e `second-instance` em `src/main/index.ts` | Agente | ⬜ | Baixo |
| 4 | Testes unitários Vitest em `tests/singleInstance.test.ts` + `npm run lint`, `npm test`, `npm run build` | Agente | ⬜ | Baixo |
| 5 | Fase `🧪 Em Testes` (`testes.md`) e homologação pelo usuário | Usuário / Agente | ⬜ | — |

## Arquitetura e Arquivos Impactados

- **`src/main/singleInstance.ts` (novo):**
  - `restoreAndFocusWindow(win)`: função pura/desacoplada que valida janela existente/não destruída, chama `restore()` se `isMinimized()`, chama `show()` e `focus()`.
  - `setupSingleInstanceGuard(options)`: encapsula a checagem de `requestSingleInstanceLock()`, chama `onLockFailed()` (`app.quit()`) quando `false` e registra o handler `second-instance` quando `true`.
- **`src/main/index.ts`:**
  - Invocar `setupSingleInstanceGuard` logo após `if (devUserDataPath) { app.setPath('userData', devUserDataPath); }`.
  - Proteger o registro de `app.whenReady().then(...)` para só executar quando o lock de instância única for obtido.
  - Reaproveitar `restoreAndFocusWindow` dentro de `focusMainWindow()` (usada tanto pelo `Tray` de `REC-018` quanto por `second-instance`).
- **`tests/singleInstance.test.ts` (novo):**
  - Testar aquisição bem-sucedida do lock (registra listener `second-instance` e não chama `quit`).
  - Testar falha na aquisição do lock (chama `quit` imediatamente e não registra listener nem dispara bootstrap).
  - Testar `restoreAndFocusWindow`: janela minimizada (`restore` → `show` → `focus`), janela oculta na bandeja (`show` → `focus` sem `restore`), janela destruída/`null` (chama fallback de criação quando app pronto).

## Dependências Técnicas
- API nativa do Electron: `app.requestSingleInstanceLock()` e evento `second-instance`.
- Nenhuma dependência externa adicional nem novos canais IPC.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Bloquear abertura simultânea de produção e Modo Dev | Médio | Executar `app.requestSingleInstanceLock()` somente **após** `app.setPath('userData', devUserDataPath)` |
| Segunda instância disparar `before-quit` ou `disconnectAll()` ao sair | Baixo | Não inicializar `ConnectionManager`, `Tray` ou `AutoUpdaterService` quando o lock não for obtido |
| Evento `second-instance` chegar antes da `BrowserWindow` existir | Baixo | Em `focusMainWindow()`, só chamar `createMainWindow()` se `app.isReady()` for verdadeiro |

## Notas de Implementação
- Escopo aprovado pelo usuário em 19-12-2026: **apenas instância única + restaurar/focar janela** (abertura de arquivos `.sql` via linha de comando adiada para `IDEIA-038`).
- Ao concluir implementação e verificações (`npm test`, `npm run lint`, `npm run build`), mover o recurso para `🧪 Em Testes` (nunca marcar `✅ Concluído` antes da homologação explícita do usuário).

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_019_instancia_unica_foco_janela.md](../../recursos_implementados/rec_019_instancia_unica_foco_janela.md)
- **Ideia de Origem:** [IDEIA-032: Instância Única do Aplicativo com Foco na Janela Principal](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-032)
- **Requisito Funcional:** [RF-024](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
