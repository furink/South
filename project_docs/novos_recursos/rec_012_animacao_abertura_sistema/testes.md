---
tipo: testes
rec: REC-012
titulo: Animação de Abertura do Sistema (Rumo ao Sul • 180°)
ideia:
  - IDEIA-030
rf:
  - RF-017
status_homologacao: homologado
inicio_testes: 2026-12-17
conclusao_testes: 2026-12-17
atualizado: 2026-12-17
---
# Plano e Registro de Testes: Animação de Abertura do Sistema (Rumo ao Sul • 180°)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática ESLint (`npm run lint`) — 0 erros
- [x] Verificação de Tipos TypeScript (`npm run typecheck`) — 0 erros
- [x] Suíte de Testes Unitários (`npm test` — 21 arquivos, 89 testes passando, incluindo `tests/splashScreen.test.ts`)
- [x] Build de Produção (`npm run build` — `vite build` e `tsc -p tsconfig.electron.json`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|---|
| CT-01 | Iniciar o South com a preferência padrão (`south.splash.enabled` ativa) | A animação **Rumo ao Sul • 180°** executa fluidamente em ~3,5 s: plano cartográfico, convergência dos 6 chips, rosa dos ventos travando o azimute em `180° S`, gravação do emblema com anéis de banco e ponta Sul ciano, palavra `SOUTH` e abertura em íris losangular | ✅ Aprovado |
| CT-02 | Observar a transição da íris para a tela principal e os ícones da sidebar | A íris abre revelando o workspace sem nenhum spinner ou tela em branco intermediária; o `<SouthLogo />` no menu lateral permanece com gradientes intactos (sem colisão de IDs SVG) e aceita cliques imediatamente durante a saída | ✅ Aprovado |
| CT-03 | Pular a animação clicando na tela ou pressionando `Escape`, `Enter` ou `Espaço` | Assim que os dados iniciais carregam (`ready`), a dica discreta aparece e clicar ou pressionar uma das teclas dispara imediatamente a saída em íris | ✅ Aprovado |
| CT-04 | Validar orquestração com o Modal de Novidades (`REC-011`) no primeiro acesso | Com `south.last_seen_version` ausente, o `WhatsNewModal` aguarda o encerramento completo da animação de abertura antes de aparecer, sem sobreposição | ✅ Aprovado |
| CT-05 | Definir `south.splash.enabled = "false"` no `localStorage` e reabrir o aplicativo | O workspace abre instantaneamente sem exibir a animação e sem flash visual | ✅ Aprovado |
| CT-06 | Testar nos modos **Clean**, **Dark** e **Modo Dev** | Fundo, grade, chips, rosa dos ventos, telemetria e selo `Dev` (em ambiente de desenvolvimento) seguem integralmente os tokens do Design System | ✅ Aprovado |
| CT-07 | Ativar `prefers-reduced-motion: reduce` no sistema operacional / DevTools | O emblema e o azimute `180° S` aparecem já montados sem movimento intenso e encerram com fade rápido suave | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 17-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 7 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_012_animacao_abertura_sistema.md](../../recursos_implementados/rec_012_animacao_abertura_sistema.md)
- **Ideia de Origem:** [IDEIA-030: Animação de Abertura do Sistema — Conceito A ("Rumo ao Sul • 180°")](../../novas_ideias/registro_ideias.md#ideia-030)
- **Requisito Funcional:** [RF-017](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
