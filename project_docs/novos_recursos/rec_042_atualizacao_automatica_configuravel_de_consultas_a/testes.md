---
tipo: testes
rec: REC-042
titulo: Atualização Automática Configurável de Consultas (Auto-Refresh) com Trava Somente Leitura
ideia:
  - IDEIA-056
rf:
  - RF-047
status_homologacao: homologado
inicio_testes: 2026-12-28
conclusao_testes: 2026-12-28
atualizado: 2026-12-28
---
# Plano e Registro de Testes: Atualização Automática Configurável de Consultas (Auto-Refresh) com Trava Somente Leitura

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron`)
- [x] Compilação React Renderer (`npm run build:renderer`)
- [x] Análise Estática ESLint (`npm run lint`)
- [x] Suíte de Testes Unitários Vitest (`npm test` — 45 arquivos, 408 testes aprovados)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Com uma consulta `SELECT` no editor, abrir **Auto**, selecionar `5s` e clicar em **Iniciar** | Contagem regressiva inicia na barra e reexecuta a consulta automaticamente a cada 5 segundos | ✅ Aprovado |
| CT-02 | Informar um intervalo personalizado em segundos (ex.: `7`) e testar valores extremos | Intervalo respeita os limites de `2` a `3600` segundos e aplica corretamente | ✅ Aprovado |
| CT-03 | Tentar ativar **Auto** sobre `INSERT`, `UPDATE`, `DELETE`, `DROP`, `WITH ... DELETE`, `SELECT ... INTO`, `EXEC` ou `BEGIN` | Sistema bloqueia a ativação e exibe alerta amigável explicando que apenas consultas de leitura são permitidas | ✅ Aprovado |
| CT-04 | Editar o texto do editor para outro comando enquanto o auto-refresh está ativo | O snapshot da consulta aprovada continua sendo executado sem sobrescrever ou formatar o texto do editor e sem adicionar entradas ao histórico Desfazer/Refazer | ✅ Aprovado |
| CT-05 | Alterar um registro no banco durante o monitoramento e aguardar o próximo ciclo (**Live Diff Flash**) | Células alteradas e linhas novas recebem destaque visual temporário (duração de `intervalo - 2s`, ou persistente até a próxima execução quando intervalo `<= 3s`) e a barra exibe micro-indicador com idade da atualização e contagem de alterações | ✅ Aprovado com ajuste |
| CT-06 | Testar pausa/retomada manual, cancelamento de execução lenta, minimização da janela (`visibilitychange`) e desconexão | Auto-refresh pausa automaticamente em cada evento e respeita backpressure (sem sobrepor execuções lentas) | ✅ Aprovado |
| CT-07 | Abrir o popover **Auto** em uma conexão marcada como **Produção** | Alerta visual adicional informa que a consulta será repetida automaticamente no servidor de Produção | ✅ Aprovado |
| CT-08 | Com auto-refresh ativo, acionar **Limpar resultados da aba** (`REC-041`) | Auto-refresh é encerrado imediatamente junto com a limpeza da grade | ✅ Aprovado |
| CT-09 | Validar exibição nos temas **Clean** e **Dark** | Popover, pílula de status, destaque Live Diff Flash e tooltips seguem os tokens CSS sem vazamento de termos técnicos | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 28-12-2026 | `CT-05`: realce do Live Diff Flash muito curto; solicitado durar `intervalo - 2s` (ex.: `10s` → `8s`) ou até a próxima execução quando intervalo `<= 3s` | Adicionada `resolveDiffFlashDurationMs()` em `resultsDiff.ts`; duração dinâmica via `--diff-flash-duration` e modo persistente `.is-diff-persistent` em `ResultsGrid.tsx`, `App.tsx` e `global.css`, com keyframes mantendo realce por 55% do tempo antes do fade-out; teste em `tests/resultsClearAndAutoRefresh.test.ts` | ✅ Aplicado |
| 28-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 9 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_042_atualizacao_automatica_configuravel_de_consultas_a.md](../../recursos_implementados/rec_042_atualizacao_automatica_configuravel_de_consultas_a.md)
- **Ideia de Origem:** [IDEIA-056: Atualização Automática Configurável de Consultas (Auto-Refresh) com Trava Somente Leitura](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-056)
- **Requisito Funcional:** [RF-047](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
