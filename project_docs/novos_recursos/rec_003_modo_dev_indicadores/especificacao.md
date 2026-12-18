---
tipo: especificacao
rec: REC-003
titulo: Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev)
ideia:
  - IDEIA-009
rf:
  - RF-008
status: concluido
criado: 2026-12-17
atualizado: 2026-12-17
---
# Especificação: Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-009`  
> **Requisito Funcional:** `RF-008`

## Visão Geral
Implementação de indicadores visuais completos e isolamento de dados para distinguir com segurança a execução do South em ambiente de desenvolvimento local (`app.isPackaged === false`) da versão instalada em produção, evitando confusão ao operar ambas as instâncias simultaneamente.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-008 | Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev) | Alta |

## Requisitos Técnicos
- **Detecção de Ambiente e Isolamento de `userData` (`src/main/index.ts`):**
  - Determinar `isDev` no processo principal com base em `!app.isPackaged` (ou modo de desenvolvimento local), garantindo consistência entre `npm run dev` e build empacotado.
  - **Isolamento de `userData` (decisão aprovada pelo usuário):** quando `!app.isPackaged`, redirecionar o diretório `userData` do Electron para uma pasta dedicada `South-Dev` (antes da inicialização de `ConnectionRepository`, `SecretStore` e janelas), impedindo mistura de conexões ou segredos com a instalação de produção.
- **Contrato IPC (`src/shared/ipc.ts`, `src/preload/index.ts`, `src/main/index.ts`):**
  - Estender a interface `AppInfo` em `src/shared/ipc.ts` com `isDev: boolean`.
  - Retornar `isDev` no handler `IPC_CHANNELS.APP_GET_INFO` sem expor `process.env` diretamente ao `renderer`.
- **Tokens CSS de Ambiente Dev (`src/renderer/styles/tokens.css`):**
  - Aplicar atributo `data-env="dev"` no elemento raiz (`document.documentElement`) quando `AppInfo.isDev === true`.
  - Definir seletores `:root[data-env="dev"]` (modo Clean) e `:root[data-theme="dark"][data-env="dev"]` (modo Dark) sobrescrevendo o acento primário (`--color-brand`, `--color-brand-hover`, `--color-brand-light`, `--color-brand-bg`, `--color-active-text`, `--scrollbar-thumb` e correlatos) para paleta âmbar/dourada com contraste mínimo AA (WCAG), mantendo o texto sobre marca (`--color-on-brand`) legível.
- **Superfícies de Identificação:**
  - **TitleBar (`src/renderer/components/TitleBar.tsx`):** exibir badge discreto **Dev** em tom âmbar ao lado do logotipo/nome **South** apenas quando `isDev === true`.
  - **Janela e System Tray (`src/main/index.ts`):** adicionar o sufixo `[Dev]` no título da janela (`BrowserWindow`) e no tooltip da System Tray (`Tray.setToolTip(...)`).

## Interface / UX
- O acento âmbar do Modo Dev e o badge **Dev** na barra de título devem permanecer visualmente distintos dos badges de ambiente das conexões cadastradas (`Desenvolvimento`, `Homologação`, `Produção`) e dos alertas vermelhos de prevenção a operações destrutivas em Produção.
- Em execução empacotada de produção (`app.isPackaged === true`), nenhum badge **Dev**, sufixo `[Dev]` ou acento âmbar deve ser exibido; a marca mantém a paleta azul royal padrão (`#0047BB`).

## Critérios de Aceite
- [x] `AppInfo` em `src/shared/ipc.ts` inclui `isDev: boolean` e é retornado pelo canal `APP_GET_INFO`.
- [x] Diretório `userData` isolado automaticamente para `South-Dev` quando `!app.isPackaged`, antes de inicializar o `ConnectionManager` e `BrowserWindow`.
- [x] Atributo `data-env="dev"` aplicado no `renderer` em modo Dev, ativando tokens âmbar com contraste AA nos modos Clean e Dark.
- [x] Badge `Dev` exibido na `TitleBar.tsx` apenas em modo Dev, e sufixo `[Dev]` aplicado ao título da janela e tooltip da System Tray.
- [x] Testes unitários no Vitest cobrindo a detecção de modo Dev, isolamento de `userData` e exibição condicional dos indicadores.
- [x] Validações de `npm run lint`, `npm test` e `npm run build` executadas com 0 erros.
- [x] Homologação aprovada pelo usuário.

## Dependências
- Integra-se naturalmente ao `REC-002` (System Tray e logotipo na `TitleBar.tsx`) e respeita o `REC-001` (sem uso de `title` nativo caso haja tooltip no badge).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_003_modo_dev_indicadores.md](../../recursos_implementados/rec_003_modo_dev_indicadores.md)
- **Ideia de Origem:** [IDEIA-009: Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev)](../../novas_ideias/registro_ideias.md#ideia-009)
- **Requisito Funcional:** [RF-008](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
