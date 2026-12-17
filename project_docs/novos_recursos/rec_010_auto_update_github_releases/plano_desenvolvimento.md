---
tipo: plano
rec: REC-010
titulo: Atualização Automática Multiplataforma (Auto-Update via GitHub Releases)
criado: 2026-12-17
atualizado: 2026-12-17
---
# Plano de Desenvolvimento: Atualização Automática Multiplataforma (Auto-Update via GitHub Releases)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e definição de contratos multiplataforma | Agente | ✅ | — |
| 2 | Configuração de `package.json` (`electron-updater`, `build.publish`) e entitlements macOS em `build/` | Agente | ⬜ | — |
| 3 | Serviço `src/main/autoUpdater.ts` (SemVer, fluxo NSIS/AppImage + híbrido macOS) e canais IPC (`shared`/`preload`/`main`) | Agente | ⬜ | — |
| 4 | Integração com o card **Atualizações do Aplicativo** em Configurações (`REC-009`) e banner discreto de atualização | Agente | ⬜ | — |
| 5 | Testes unitários (`tests/autoUpdater.test.ts`) + validação de `lint`, `typecheck`, `test` e `build` | Agente | ⬜ | — |
| 6 | Testes funcionais e homologação | Usuário / Agente | ⬜ | — |

## Dependências Técnicas
- Pacote `electron-updater` e Node `fetch`/streams nativos.
- Página de Configurações (`REC-009`) já implementada.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Execução em modo Dev tentar baixar/instalar release | Médio | Bloquear auto-update real quando `!app.isPackaged` retornando status seguro |
| Falha silenciosa ou download travado por rede instável | Médio | Timeout explícito no stream/verificação e mensagem amigável com opção de tentar novamente |
| Execução no macOS direto da imagem montada (`/Volumes/`) | Baixo | Detectar caminho `/Volumes/` e orientar instalação na pasta Aplicativos |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-001` em 17-12-2026.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Ideia de Origem:** [IDEIA-001: Atualização Automática Multiplataforma (Auto-Update via GitHub Releases)](../../novas_ideias/registro_ideias.md#ideia-001)
- **Requisito Funcional:** [RF-015](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
