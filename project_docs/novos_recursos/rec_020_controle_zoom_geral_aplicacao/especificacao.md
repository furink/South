---
tipo: especificacao
rec: REC-020
titulo: Controle de Zoom Geral da Aplicação (Atalhos, Configurações e Persistência)
ideia:
  - IDEIA-039
rf:
  - RF-025
status: concluido
criado: 2026-12-19
atualizado: 2026-12-19
---
# Especificação: Controle de Zoom Geral da Aplicação (Atalhos, Configurações e Persistência)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-039`  
> **Requisito Funcional:** `RF-025`

## Visão Geral
Permitir ajustar o nível de zoom global da interface do South de forma uniforme e nítida, utilizando a API nativa do Electron (`webContents.setZoomFactor()`) no processo principal, além de oferecer ajuste rápido e independente do tamanho da fonte do Editor SQL via `Ctrl + Scroll`.

> **Escopo alinhado em 19-12-2026:**
> - **Zoom geral da interface:** faixa segura de **75% a 150%** (`0.75` a `1.50`), padrão **100%** (`1.00`), em incrementos de **10%** (`0.10`), respeitando *clamp* nos extremos.
> - **Zoom independente do Editor SQL:** `Ctrl + Scroll` (ou `Cmd + Scroll` no macOS) dentro da área de edição de `SqlEditorPane.tsx` ajusta exclusivamente o tamanho da fonte do editor (`EDITOR_FONT_SIZE_MIN` a `EDITOR_FONT_SIZE_MAX`, já existentes em `useSettingsStore.ts`), sem alterar o zoom global da janela.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-025 | Controlar o zoom global da aplicação (`75%`–`150%`, passo `10%`, padrão `100%`) por atalhos, Configurações e persistência via `webContents.setZoomFactor()`, com feedback visual discreto e `Ctrl + Scroll` independente para o tamanho da fonte do Editor SQL. | Alta |

## Requisitos Técnicos
- **Cálculo e normalização (função pura compartilhável ou utilitário dedicado):**
  - Constantes oficiais: `ZOOM_FACTOR_MIN = 0.75`, `ZOOM_FACTOR_MAX = 1.5`, `ZOOM_FACTOR_DEFAULT = 1.0`, `ZOOM_FACTOR_STEP = 0.1`.
  - Funções puras com arredondamento preciso (evitando erro de ponto flutuante como `1.1 + 0.1 = 1.2000000000000002`):
    - `clampZoomFactor(value: unknown): number` (fallback `1.0`, arredondado para 2 casas decimais e limitado a `[0.75, 1.5]`).
    - `stepZoomFactor(current: number, direction: 'in' | 'out'): number` (incremento/decremento de `0.10`, respeitando `clamp`).
    - `formatZoomPercent(factor: number): string` (ex.: `'110%'`).
    - `computeNextEditorFontSize(current: number, deltaY: number): number` (para `Ctrl + Scroll` no Editor SQL, usando `EDITOR_FONT_SIZE_MIN = 11` e `EDITOR_FONT_SIZE_MAX = 20`).
- **Aplicação nativa no processo principal (`src/main/`):**
  - Utilizar `mainWindow.webContents.setZoomFactor(zoomFactor)` (nunca CSS `zoom` nem `transform: scale()`), preservando nitidez vetorial e posicionamento correto de `Tooltip` (`REC-001`), modais e popup de autocomplete (`REC-016`).
  - Aplicar o valor salvo no evento de inicialização da `BrowserWindow` (na criação e no `did-finish-load`) para evitar salto visual perceptível no boot.
  - Persistir `zoomFactor` junto às preferências da janela em `userData/storage/window-preferences.json` (módulo `src/main/windowPreferences.ts` de `REC-018`).
- **Contratos IPC (`src/shared/ipc.ts` e `src/preload/index.ts`):**
  - Reaproveitar `WINDOW_GET_PREFERENCES` / `WINDOW_UPDATE_PREFERENCES` (ou expor helper específico `WINDOW_SET_ZOOM` caso necessário para retorno imediato do valor aplicado com *clamp*).
  - Manter o `preload` sincronizado inline devido a `sandbox: true`.
- **Atalhos globais da janela e prevenção de zoom paralelo do navegador:**
  - `Ctrl + +` / `Ctrl + =` (e `NumpadAdd`): aumentar zoom global em `+10%`.
  - `Ctrl + -` (e `NumpadSubtract`): diminuir zoom global em `-10%`.
  - `Ctrl + 0` (e `Numpad0`): restaurar zoom global para `100%`.
  - No macOS, aceitar `Cmd` (`metaKey`) além de/no lugar de `Ctrl`.
  - Prevenir o comportamento nativo paralelo de zoom do Chromium para que `window.southApi` seja sempre a fonte única de verdade e persistência.
- **Zoom independente da fonte do Editor SQL (`SqlEditorPane.tsx`):**
  - Interceptar evento `wheel` dentro da área do editor SQL quando `(event.ctrlKey || event.metaKey)` estiver pressionado: `event.preventDefault()` e atualizar `settings.editor.fontSize` via `useSettingsStore.getState().updateEditor({ fontSize })`.
  - Garantir persistência automática (já realizada por `useSettingsStore`) e disponibilizar feedback discreto (ex.: `"Fonte do editor: 14px"`) e botão de restauração do tamanho padrão (`13px`) nas Configurações.

## Interface / UX
- **Seção Geral (bloco Aparência e escala) em `SettingsModal.tsx`:**
  - Controle de **Zoom da interface** com botões `−` / `+` (e/ou slider), leitura numérica em percentual (ex.: `100%`) e botão **Restaurar 100%**.
  - Na seção **Editor**, manter o controle de tamanho da fonte existente com indicação clara de que `Ctrl + Scroll` no editor ajusta apenas a fonte do código e botão discreto para restaurar o padrão (`13px`).
  - Indexar os novos controles na busca de `SettingsModal.tsx` (`settingsSearch.ts`) com termos como *"zoom"*, *"escala"*, *"tamanho"*, *"interface"*, *"atalho"* e *"fonte"*.
- **Indicador temporário discreto (pill/toast):**
  - Ao alterar o zoom global por atalho (ou fonte do editor via `Ctrl + Scroll`), exibir um indicador flutuante discreto (ex.: `Zoom: 110%`) com fade-out automático (~1,4 s), sem bloquear cliques (`pointer-events: none`), estilizado exclusivamente com tokens CSS (Clean e Dark).
- **Blindagem de termos técnicos e regras de UI:**
  - Proibido usar atributo HTML nativo `title="..."`; usar exclusivamente o componente oficial `Tooltip`.
  - Zero cores hardcoded; usar tokens de `src/renderer/styles/tokens.css`.
  - Textos claros em português sem jargões técnicos (`webContents`, `zoomFactor`, `IPC`, `clamp`).

## Critérios de Aceite
- [ ] Atalhos `Ctrl + +` / `Ctrl + =`, `Ctrl + -` e `Ctrl + 0` (e `Cmd` no macOS) ajustam o zoom global entre `75%` e `150%` em passos de `10%`, com *clamp* nos limites e feedback visual discreto.
- [ ] O ajuste de zoom global também está disponível em Configurações com controle visual e botão **Restaurar 100%**, indexado na busca.
- [ ] O nível de zoom escolhido é persistido e restaurado automaticamente ao reabrir o South, sem salto visual.
- [ ] Tooltips (`REC-001`), modais e dropdown de autocomplete (`REC-016`) permanecem posicionados corretamente nos extremos (`75%` e `150%`).
- [ ] `Ctrl + Scroll` dentro do Editor SQL altera exclusivamente o tamanho da fonte do editor (`11px`–`20px`) sem alterar o zoom global da interface, com persistência e feedback discreto.
- [ ] Validações `npm test`, `npm run lint` e `npm run build` concluídas com sucesso e homologação aprovada pelo usuário.

## Dependências
- `REC-001` (validação visual de `Tooltip` sob zoom).
- `REC-009` (página de Configurações — `SettingsModal.tsx`).
- `REC-016` (validação visual do dropdown de autocomplete sob zoom).
- Compartilha o módulo de persistência `src/main/windowPreferences.ts` com `REC-018`.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_020_controle_zoom_geral_aplicacao.md](../../recursos_implementados/rec_020_controle_zoom_geral_aplicacao.md)
- **Ideia de Origem:** [IDEIA-039: Controle de Zoom Geral da Aplicação (Atalhos, Configurações e Persistência)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-039)
- **Requisito Funcional:** [RF-025](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
