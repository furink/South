---
tipo: testes
rec: REC-003
titulo: Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev)
ideia:
  - IDEIA-009
rf:
  - RF-008
status_homologacao: homologado
inicio_testes: 2026-12-17
conclusao_testes: 2026-12-17
atualizado: 2026-12-17
---
# Plano e Registro de Testes: Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática ESLint (`npm run lint` — 0 erros)
- [x] Verificação de Tipos TypeScript (`npm run typecheck` — 0 erros)
- [x] Suíte de Testes Vitest (`npm test` — 16 arquivos, 60/60 testes aprovados, incluindo detecção Dev e isolamento `South-Dev`)
- [x] Build Completo (`npm run build` — renderer Vite + Electron main)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|---|
| CT-01 | Executar `npm run dev` e inspecionar a `TitleBar` nos modos Clean e Dark | Badge âmbar **Dev** exibido ao lado de **South**, com acento âmbar nos elementos primários (`--color-brand`) e contraste legível | ✅ Aprovado |
| CT-02 | Conferir o título da janela (Barra de Tarefas) e o tooltip ao passar o mouse na System Tray | Ambos exibem o sufixo `South [Dev]` | ✅ Aprovado |
| CT-03 | Cadastrar uma conexão de teste em Dev e verificar o diretório de dados do sistema (`%APPDATA%\South-Dev`) | Dados e credenciais gravados exclusivamente em `South-Dev`, sem alterar a pasta padrão `South` | ✅ Aprovado |
| CT-04 | Comparar visualmente o acento Dev com os badges de ambiente (`Desenvolvimento`, `Homologação`, `Produção`) e alerta de Produção | Badges de conexão e alertas vermelhos destrutivos permanecem claramente distinguíveis do acento âmbar Dev | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 17-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 4 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_003_modo_dev_indicadores.md](../../recursos_implementados/rec_003_modo_dev_indicadores.md)
- **Ideia de Origem:** [IDEIA-009: Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev)](../../novas_ideias/registro_ideias.md#ideia-009)
- **Requisito Funcional:** [RF-008](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
