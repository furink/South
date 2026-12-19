---
tipo: plano
rec: REC-003
titulo: Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev)
criado: 2026-12-17
atualizado: 2026-12-17
---
# Plano de Desenvolvimento: Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e definição de isolamento de `userData` (`South-Dev`) | Agente | ✅ | — |
| 2 | Atualização de `AppInfo` (`src/shared/ipc.ts`), isolamento de `userData` e título/tray `[Dev]` em `src/main/index.ts` | Agente | ✅ | — |
| 3 | Definição dos tokens CSS `[data-env="dev"]` (Clean e Dark) em `src/renderer/styles/tokens.css` | Agente | ✅ | — |
| 4 | Aplicação de `data-env="dev"` no `renderer` e badge `Dev` na `TitleBar.tsx` | Agente | ✅ | — |
| 5 | Testes unitários no Vitest + execução de `lint`, `test` e `build` | Agente | ✅ | — |
| 6 | Testes funcionais e homologação | Usuário / Agente | ✅ | — |

## Dependências Técnicas
- Contrato `AppInfo` em `src/shared/ipc.ts` e canal `IPC_CHANNELS.APP_GET_INFO`.
- Instância de `Tray` e `BrowserWindow` configuradas em `src/main/index.ts` (coordenado com `REC-002`).
- Tokens semânticos definidos em `src/renderer/styles/tokens.css`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Ordem incorreta ao definir `app.setPath('userData', ...)` após criar storage | Alto | Executar redirecionamento para `South-Dev` no topo do ciclo de bootstrap antes de `app.whenReady()` e `getConnectionManager()` |
| Baixo contraste do texto branco sobre acento âmbar no modo Clean | Médio | Escolher tom âmbar com contraste WCAG AA ou ajustar `--color-on-brand` específico em `[data-env="dev"]` |
| Confusão visual entre acento Dev e badge de ambiente/alerta de Produção | Médio | Preservar cores dedicadas dos badges de ambiente e manter `--color-danger` inalterado |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-009` em 17-12-2026.
- Decisão registrada com o usuário em 17-12-2026: isolar o diretório `userData` em `South-Dev` quando executando em modo Dev.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_003_modo_dev_indicadores.md](../../recursos_implementados/rec_003_modo_dev_indicadores.md)
- **Ideia de Origem:** [IDEIA-009: Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev)](../../novas_ideias/registro_ideias.md#ideia-009)
- **Requisito Funcional:** [RF-008](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
