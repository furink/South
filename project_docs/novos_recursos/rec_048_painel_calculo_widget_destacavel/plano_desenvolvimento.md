---
tipo: plano
rec: REC-048
titulo: Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável)
criado: 2026-12-29
atualizado: 2026-12-29
---
# Plano de Desenvolvimento: Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e contratos IPC (`src/shared/ipc.ts`, `src/preload/index.ts`) | AGT-003 / AGT-004 | ✅ | — |
| 2 | Motor estatístico puro (`src/renderer/utils/gridCalculations.ts`) | AGT-001 | 🔄 | — |
| 3 | Painel lateral acoplado com abas `Cálculo \| Valor` (`src/renderer/components/ResultsAuxPanel.tsx`) | AGT-005 / AGT-001 | ⬜ | — |
| 4 | Gerenciador e UI do widget destacável (`src/main/calcWidgetManager.ts`, `src/renderer/components/CalcWidgetWindow.tsx`) | AGT-004 / AGT-001 | ⬜ | — |
| 5 | Integração na Grade de Resultados (`src/renderer/components/ResultsGrid.tsx`) e tokens CSS | AGT-001 / AGT-005 | ⬜ | — |
| 6 | Testes unitários (`tests/gridCalculations.test.ts`, `tests/ipcContracts.test.ts`) e validação técnica (`build`, `test`, `lint`) | AGT-001 / AGT-002 | ⬜ | — |
| 7 | Liberação para testes e homologação (`testes.md`) | AGT-002 / Usuário | ⬜ | — |

## Dependências Técnicas
- `REC-046` (`src/renderer/utils/gridSelection.ts`) para obtenção da matriz e seleção de células na grade.
- `Electron BrowserWindow` (API nativa) para o widget destacável leve e sem moldura.
- `lucide-react` para ícones do painel e widget.
- `Vitest` para testes unitários do motor estatístico e contratos IPC.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Janela do widget confundida com a janela principal no `main` | Alto | Manter referência explícita `mainWindowRef` em `src/main/index.ts` para foco, tray e fechamento |
| Widget aberto como processo órfão ao encerrar o app | Médio | Destruir a janela do widget no `closed` da janela principal e em `before-quit` |
| Vazamento de imports relativos em `src/preload/index.ts` (`sandbox: true`) | Alto | Declarar `IPC_CHANNELS` inline no preload e validar com `tests/ipcContracts.test.ts` |
| Números formatados em pt-BR (`1.234,56`) ou strings de data ambíguas | Médio | Parser dedicado com regras estritas e testes cobrindo pt-BR, EN, ISO, negativos, decimais e valores mistos |
| Divergência de estado entre janela principal e widget | Médio | Sincronização IPC bidirecional (`pushCalcWidgetState` + `updateCalcWidgetOptions` + `dockCalcWidget`) |

## Notas de Implementação
- A aba **Valor** em `ResultsAuxPanel.tsx` já nasce preparada para receber o conteúdo do Visualizador de Valor de Célula (`IDEIA-015` / Lote 3) via prop opcional.
- Posição, tamanho e preferência `alwaysOnTop` do widget são persistidos em `<userData>/storage/calc-widget-prefs.json` com clamping aos monitores ativos.
- O widget carrega o mesmo bundle Vite com query param `?widget=calc`, minimizando impacto no tempo de build e no uso de memória.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_048_painel_calculo_widget_destacavel.md](../../recursos_implementados/rec_048_painel_calculo_widget_destacavel.md)
- **Ideia de Origem:** [IDEIA-012: Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável)](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-012)
- **Requisito Funcional:** [RF-053](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
