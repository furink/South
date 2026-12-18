---
tipo: especificacao
rec: REC-010
titulo: Atualização Automática Multiplataforma (Auto-Update via GitHub Releases)
ideia:
  - IDEIA-001
rf:
  - RF-015
status: concluido
criado: 2026-12-17
atualizado: 2026-12-17
---
# Especificação: Atualização Automática Multiplataforma (Auto-Update via GitHub Releases)

> **Esforço do Agente:** 🧠 High  
> **Ideia de Origem:** `IDEIA-001`  
> **Requisito Funcional:** `RF-015`

## Visão Geral
Implementar verificação, download e instalação de novas versões do South diretamente das **GitHub Releases** públicas (`owner: "furink"`, `repo: "South"`), utilizando `electron-updater` no Windows (NSIS) e Linux (AppImage) e fluxo híbrido seguro no macOS sem assinatura paga, integrado ao card **Atualizações do Aplicativo** na página de Configurações (`REC-009`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-015 | Atualização Automática Multiplataforma (Auto-Update via GitHub Releases) | Média |

## Requisitos Técnicos
- **Configuração de Build & Entitlements (`package.json` e `build/`):**
  - Adicionar `electron-updater` às dependências do `package.json`.
  - Configurar `build.publish` com `{ "provider": "github", "owner": "furink", "repo": "South" }`.
  - Criar `build/entitlements.mac.plist` e `build/entitlements.mac.inherit.plist` compatíveis com empacotamento macOS.
- **Serviço de Atualização no Processo Main (`src/main/autoUpdater.ts`):**
  - Ativar verificação automática somente quando `app.isPackaged === true` (em modo Dev exibir estado claro de ambiente de desenvolvimento sem disparar downloads).
  - Desabilitar `allowDowngrade` e `allowPrerelease`; usar comparação SemVer explícita.
  - Checagem inicial pós-boot (não bloqueante) e periódica a cada 4 horas (`4 * 60 * 60 * 1000` ms), com timeout de download e tratamento amigável de erros de rede.
  - **Windows / Linux:** delegar verificação, progresso, download e `quitAndInstall()` ao `electron-updater`.
  - **macOS (fluxo híbrido sem Apple Developer ID):** consultar `latest-mac.yml` da release pública, baixar o instalador `.dmg` em stream via `fetch` nativo do Node para `~/Downloads` emitindo progresso em tempo real, guardar contra execução direta em `/Volumes/`, executar remoção de quarentena (`xattr -cr` apenas quando necessário e seguro) e abrir via `shell.openPath()` / `shell.showItemInFolder()`.
- **Contratos IPC (`src/shared/ipc.ts`, `src/preload/index.ts`, `src/main/index.ts`):**
  - Definir `UpdateStatusSnapshot` (estado, versão atual, versão disponível, percentual de progresso, data da última verificação, mensagem amigável, suporte a instalação automática vs manual).
  - Expor métodos tipados em `SouthApi`: `getUpdateStatus`, `checkForUpdates`, `downloadUpdate`, `installUpdate` e assinatura `onUpdateStatus`.
- **Interface (`REC-009` + Feedback Discreto):**
  - Conectar o card **Atualizações do Aplicativo** na seção **Geral** e o botão **Verificar atualizações** do rodapé das Configurações ao fluxo IPC real.
  - Exibir aviso discreto não intrusivo quando houver atualização disponível ou pronta para reiniciar.
- **Testes (`tests/autoUpdater.test.ts`):**
  - Cobrir comparação SemVer, parsing de `latest-mac.yml`, guarda de ambiente `isPackaged` / `/Volumes/` e máquina de estados do snapshot.

## Interface / UX
- Linguagem estritamente amigável e funcional na UI (sem stack traces, códigos HTTP brutos ou nomes internos de módulo).
- Paridade total com modos Clean, Dark e Dev usando exclusivamente tokens CSS e `<Tooltip>`.

## Critérios de Aceite
- [x] `build.publish` configurado e `electron-updater` integrado ao processo `main`.
- [x] Contratos IPC tipados entre `main`, `preload` e `renderer` para status, verificação, download e instalação.
- [x] Fluxo macOS híbrido (parsing `latest-mac.yml`, stream para `Downloads`, guarda `/Volumes/`) e fluxo Windows/Linux (`quitAndInstall`) implementados e testados unitariamente.
- [x] Card **Atualizações do Aplicativo** em Configurações (`REC-009`) funcional com badges de versão, última verificação, progresso e ações.
- [x] Validações de `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` com 0 erros.
- [x] Homologação aprovada pelo usuário.

## Dependências
- `REC-009` (Página de Configurações — card **Atualizações do Aplicativo**).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_010_auto_update_github_releases.md](../../recursos_implementados/rec_010_auto_update_github_releases.md)
- **Ideia de Origem:** [IDEIA-001: Atualização Automática Multiplataforma (Auto-Update via GitHub Releases)](../../novas_ideias/registro_ideias.md#ideia-001)
- **Requisito Funcional:** [RF-015](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
