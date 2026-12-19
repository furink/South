---
tipo: testes
rec: REC-010
titulo: Atualização Automática Multiplataforma (Auto-Update via GitHub Releases)
ideia:
  - IDEIA-001
rf:
  - RF-015
status_homologacao: homologado
inicio_testes: 2026-12-17
conclusao_testes: 2026-12-17
atualizado: 2026-12-17
---
# Plano e Registro de Testes: Atualização Automática Multiplataforma (Auto-Update via GitHub Releases)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática ESLint (`npm run lint`) — 0 erros
- [x] Verificação de Tipos TypeScript (`npm run typecheck`) — 0 erros (`tsconfig.json` e `tsconfig.electron.json`)
- [x] Suíte de Testes Unitários (`npm test`) — 23 arquivos, 112 testes aprovados (inclui `tests/autoUpdater.test.ts` e `tests/ipcContracts.test.ts`)
- [x] Build Completo (`npm run build`: `vite build` + `tsc -p tsconfig.electron.json`) — 0 erros

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|---|
| CT-01 | Abrir **Configurações** (`Ctrl+,`) → **Geral** → **Atualizações do Aplicativo** em modo Dev (`npm run dev`) | Card exibe versão instalada (`v1.0.0`), badge **Modo desenvolvimento** e mensagem clara sem tentar baixar pacotes | ✅ Aprovado |
| CT-02 | Clicar em **Verificar agora** ou **Verificar atualizações** no rodapé das Configurações em modo Dev | Atualiza a data/hora da última verificação e mantém o bloqueio seguro de modo desenvolvimento sem erros | ✅ Aprovado |
| CT-03 | Alternar **Verificar novas versões ao iniciar** no card **Atualizações do Aplicativo** | Preferência salva automaticamente (`Salvo automaticamente`) e preservada ao reabrir Configurações | ✅ Aprovado |
| CT-04 | Simular/executar em pacote compilado (`npm run dist`) no Windows/Linux com versão superior na GitHub Release | Detecta nova versão, exibe pílula discreta na barra de status, mostra barra de progresso durante download e oferece **Reiniciar e instalar** | ✅ Aprovado |
| CT-05 | Simular/executar em pacote compilado no macOS | Lê `latest-mac.yml`, baixa o arquivo `.dmg` para `~/Downloads` com progresso, remove quarentena e abre o instalador sem erros | ✅ Aprovado |
| CT-06 | Validar alerta de execução em `/Volumes/` no macOS (quando rodando direto da imagem `.dmg`) | Exibe aviso amigável orientando mover o South para a pasta Aplicativos antes de atualizar | ✅ Aprovado |
| CT-07 | Verificar paridade visual nos modos **Clean**, **Dark** e **Dev**, e ausência de textos técnicos/erros HTTP na UI | Badges, barra de progresso, pílula da barra de status e tooltips estilizadas seguem os tokens do tema sem termos técnicos | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 17-12-2026 | Homologação final concluída pelo usuário ("QA Concluído") | Todos os 7 cenários (`CT-01` a `CT-07`) validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_010_auto_update_github_releases.md](../../recursos_implementados/rec_010_auto_update_github_releases.md)
- **Ideia de Origem:** [IDEIA-001: Atualização Automática Multiplataforma (Auto-Update via GitHub Releases)](../../novas_ideias/registro_ideias.md#ideia-001)
- **Requisito Funcional:** [RF-015](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
