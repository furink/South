---
tipo: plano
rec: REC-020
titulo: Controle de Zoom Geral da Aplicação (Atalhos, Configurações e Persistência)
criado: 2026-12-19
atualizado: 2026-12-19
---
# Plano de Desenvolvimento: Controle de Zoom Geral da Aplicação (Atalhos, Configurações e Persistência)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e alinhamento (75%–150%, passo 10% + `Ctrl + Scroll` no editor) | Agente / Usuário | ✅ | Concluído em 19-12-2026 |
| 2 | Criar utilitário puro de cálculo/clamp (`src/shared/zoom.ts` ou `src/renderer/utils/zoomUtils.ts`) | Agente | ⬜ | Baixo |
| 3 | Integrar persistência e aplicação de `webContents.setZoomFactor()` em `src/main/windowPreferences.ts` e `src/main/index.ts` | Agente | ⬜ | Baixo |
| 4 | Expor/sincronizar contrato IPC (`src/shared/ipc.ts` e `src/preload/index.ts`) | Agente | ⬜ | Baixo |
| 5 | Implementar atalhos globais, pill de feedback em `App.tsx`, controles em `SettingsModal.tsx` e `Ctrl + Scroll` em `SqlEditorPane.tsx` | Agente | ⬜ | Médio |
| 6 | Testes unitários Vitest em `tests/` + `npm run lint`, `npm test`, `npm run build` | Agente | ⬜ | Baixo |
| 7 | Fase `🧪 Em Testes` (`testes.md`) e homologação pelo usuário | Usuário / Agente | ⬜ | — |

## Arquitetura e Arquivos Impactados

- **`src/shared/zoom.ts` (novo, compartilhado entre `main` e `renderer`):**
  - Exportar constantes `ZOOM_FACTOR_MIN = 0.75`, `ZOOM_FACTOR_MAX = 1.5`, `ZOOM_FACTOR_DEFAULT = 1.0`, `ZOOM_FACTOR_STEP = 0.1`.
  - Funções puras `clampZoomFactor`, `stepZoomFactor`, `formatZoomPercent` e `computeNextEditorFontSize` (usando `min = 11`, `max = 20`).
- **`src/main/windowPreferences.ts` e `src/main/index.ts`:**
  - Persistir `zoomFactor` no mesmo `window-preferences.json` de `REC-018`.
  - Aplicar `mainWindow.webContents.setZoomFactor(preferences.zoomFactor)` na criação da janela e em `did-finish-load`.
  - Ao atualizar `zoomFactor` via IPC (`WINDOW_UPDATE_PREFERENCES`), aplicar imediatamente na `BrowserWindow` e retornar o snapshot normalizado.
- **`src/shared/ipc.ts` e `src/preload/index.ts`:**
  - Incluir `zoomFactor: number` em `WindowPreferences` / `WindowPreferencesPatch` (espelhando qualquer novo canal inline no `preload` por conta de `sandbox: true`).
- **`src/renderer/App.tsx`:**
  - Hidratar `zoomFactor` inicial via `window.southApi.getWindowPreferences()`.
  - Registrar listener global `keydown` para `Ctrl + +`/`=`/`NumpadAdd`, `Ctrl + -`/`NumpadSubtract` e `Ctrl + 0`/`Numpad0` (suportando `metaKey` no macOS) com `preventDefault()`, atualizando o zoom via IPC e exibindo pill flutuante discreto (~1,4 s, `pointer-events: none`, tokens CSS).
- **`src/renderer/components/SettingsModal.tsx` e `src/renderer/utils/settingsSearch.ts`:**
  - Na seção **Geral**, adicionar controle de **Zoom da interface** (`−` / leitura `%` / `+` / **Restaurar 100%**).
  - Na seção **Editor**, adicionar dica de `Ctrl + Scroll` e botão discreto para restaurar fonte padrão (`13px`), se ainda não existir.
  - Atualizar `settingsSearch.ts` para indexar termos de busca de zoom e escala.
- **`src/renderer/components/SqlEditorPane.tsx`:**
  - No manipulador `onWheel` da área de edição (textarea/container do editor), quando `event.ctrlKey || event.metaKey`, chamar `event.preventDefault()`, calcular novo tamanho via `computeNextEditorFontSize` e atualizar `useSettingsStore.getState().updateEditor({ fontSize })`, disparando feedback discreto (`Fonte do editor: Npx`).
- **`tests/zoomUtils.test.ts` (novo):**
  - Testar `clampZoomFactor` (abaixo de `0.75`, acima de `1.5`, `NaN`, arredondamento decimal).
  - Testar `stepZoomFactor` (passos de `0.10` sem deriva de ponto flutuante, limites `0.75` e `1.50`).
  - Testar `formatZoomPercent` (`0.75` → `'75%'`, `1.0` → `'100%'`, `1.5` → `'150%'`).
  - Testar `computeNextEditorFontSize` (`deltaY < 0` aumenta, `deltaY > 0` diminui, `deltaY === 0` mantém, respeita limites `11`–`20`).

## Dependências Técnicas
- API nativa do Electron: `webContents.setZoomFactor()`.
- Integração compartilhada com `src/main/windowPreferences.ts` (`REC-018`) e `useSettingsStore.ts`.
- Nenhuma dependência externa adicional.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Deriva de ponto flutuante nos passos de `10%` (`1.1 + 0.1 = 1.2000000000000002`) | Baixo | Trabalhar com aritmética inteira em percentual (`Math.round(v * 100)`) antes de dividir por `100` |
| Zoom nativo do Chromium disparar em paralelo aos atalhos do South | Médio | Usar `event.preventDefault()` no `keydown` e aplicar valor canônico via `webContents.setZoomFactor()` |
| `Ctrl + Scroll` dentro do editor dar zoom global em vez de ajustar apenas a fonte | Médio | Interceptar `wheel` no editor SQL com `event.preventDefault()` e `event.stopPropagation()` quando `ctrlKey`/`metaKey` |
| Coordenadas de `Tooltip` ou popup de autocomplete deslocadas em zoom extremo | Médio | Usar exclusivamente `webContents.setZoomFactor()` (não CSS `zoom`/`transform`) e incluir checagem em `75%` e `150%` no `testes.md` |

## Notas de Implementação
- Escopo aprovado pelo usuário em 19-12-2026: **zoom global `75%`–`150%` em passos de `10%` + `Ctrl + Scroll` independente para fonte do Editor SQL**.
- Seguir estritamente o Design System em `src/renderer/styles/` (tokens CSS Clean/Dark), sem atributo HTML nativo `title="..."` e sem jargões técnicos na interface.
- Ao concluir implementação e verificações (`npm test`, `npm run lint`, `npm run build`), mover o recurso para `🧪 Em Testes` (nunca marcar `✅ Concluído` antes da homologação explícita do usuário).

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_020_controle_zoom_geral_aplicacao.md](../../recursos_implementados/rec_020_controle_zoom_geral_aplicacao.md)
- **Ideia de Origem:** [IDEIA-039: Controle de Zoom Geral da Aplicação (Atalhos, Configurações e Persistência)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-039)
- **Requisito Funcional:** [RF-025](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
