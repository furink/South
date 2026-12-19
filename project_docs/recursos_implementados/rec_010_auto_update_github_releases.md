---
tipo: implementado
rec: REC-010
titulo: Atualização Automática Multiplataforma (Auto-Update via GitHub Releases)
ideia:
  - IDEIA-001
rf:
  - RF-015
inicio: 2026-12-17
conclusao: 2026-12-17
---
# Recurso Implementado: Atualização Automática Multiplataforma (Auto-Update via GitHub Releases)

> **Especificação original:** `project_docs/novos_recursos/rec_010_auto_update_github_releases/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_010_auto_update_github_releases/testes.md`  

---

## O que foi desenvolvido
Implementação completa do fluxo de verificação, download e instalação de atualizações do South via **GitHub Releases** públicas (`owner: "furink"`, `repo: "South"`), com suporte multiplataforma para Windows (NSIS), Linux (AppImage) e fluxo híbrido seguro para macOS, integrado ao card **Atualizações do Aplicativo** em Configurações (`REC-009`) e à barra de status da interface.

## Decisões Técnicas
- **Configuração de Build e Entitlements macOS:** Adição de `electron-updater` às dependências de produção, configuração de `build.publish` no `package.json` e criação dos arquivos `build/entitlements.mac.plist` e `build/entitlements.mac.inherit.plist` com `hardenedRuntime: true`.
- **Serviço `AutoUpdaterService` (`src/main/autoUpdater.ts`):**
  - Bloqueio automático de chamadas de rede em modo de desenvolvimento (`!app.isPackaged`), retornando o estado seguro `dev-mode`.
  - Comparação SemVer estrita (`parseSemVer`, `compareSemVer`, `isNewerStableVersion`) com `allowDowngrade = false` e `allowPrerelease = false`.
  - Checagem inicial pós-boot (`8s`) e periódica a cada `4` horas (`UPDATE_CHECK_INTERVAL_MS`), com timeouts configurados e mensagens amigáveis sem exposição de códigos HTTP ou stack traces.
  - Fluxo nativo via `electron-updater` no Windows/Linux (`checkForUpdates`, `downloadUpdate`, `quitAndInstall`) e fluxo híbrido no macOS (`parseLatestMacYaml` sobre `latest-mac.yml`, stream via `fetch` para `~/Downloads` com arquivo temporário `.part`, guarda de execução em `/Volumes/`, remoção não bloqueante de quarentena via `xattr -cr` e abertura via `shell.openPath` / `shell.showItemInFolder`).
- **Contratos IPC e UI:** Exposição tipada em `src/shared/ipc.ts`, `src/preload/index.ts` (compatível com `sandbox: true`) e `src/main/index.ts`, conectada ao card **Atualizações do Aplicativo** e ao rodapé do `SettingsModal`, além de pílula discreta na barra de status em `App.tsx` utilizando tokens CSS e `<Tooltip>` do Design System.

## Resultado Final
Recurso funcional, protegido para ambiente de desenvolvimento, testado unitariamente e homologado em QA em 17-12-2026.

## Arquivos Principais
- `package.json`, `build/entitlements.mac.plist`, `build/entitlements.mac.inherit.plist`
- `src/main/autoUpdater.ts`, `src/main/index.ts`
- `src/shared/ipc.ts`, `src/preload/index.ts`
- `src/renderer/App.tsx`, `src/renderer/components/SettingsModal.tsx`, `src/renderer/styles/global.css`
- `tests/autoUpdater.test.ts`, `tests/ipcContracts.test.ts`

## Testes
- Validações automatizadas aprovadas com `0` erros: `npm run lint`, `npm run typecheck`, `npm test` (`23` arquivos / `112` testes) e `npm run build`.
- Bateria de testes funcionais (`CT-01` a `CT-07`) homologada pelo usuário em `17-12-2026` conforme registrado em [testes.md](../novos_recursos/rec_010_auto_update_github_releases/testes.md).

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_010_auto_update_github_releases/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_010_auto_update_github_releases/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_010_auto_update_github_releases/testes.md)
- **Ideia de Origem:** [IDEIA-001: Atualização Automática Multiplataforma (Auto-Update via GitHub Releases)](../novas_ideias/registro_ideias.md#ideia-001)
- **Requisito Funcional:** [RF-015](../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
