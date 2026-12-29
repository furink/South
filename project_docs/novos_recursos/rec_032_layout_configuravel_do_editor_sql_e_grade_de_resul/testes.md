---
tipo: testes
rec: REC-032
titulo: Layout Configurável do Editor SQL e Grade de Resultados (Vertical, Horizontal e Inversão de Painéis)
ideia:
  - IDEIA-047
rf:
  - RF-037
status_homologacao: homologado
inicio_testes: 2026-12-23
conclusao_testes: 2026-12-28
atualizado: 2026-12-28
---
# Plano e Registro de Testes: Layout Configurável do Editor SQL e Grade de Resultados (Vertical, Horizontal e Inversão de Painéis)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron`)
- [x] Compilação React Renderer (`npm run build:renderer`)
- [x] Análise Estática ESLint (`npm run lint`)
- [x] Checagem de Tipos TypeScript (`npm run typecheck`)
- [x] Testes Unitários Vitest (`npm test` — 38 arquivos, 311 testes aprovados, incluindo `tests/panelLayout.test.ts`, `tests/settingsStore.test.ts`, `tests/explorerLayout.test.ts` e `tests/queryTabsStore.test.ts`)
- [x] Validação do Harness (`npm run harness:loop` — `LOOP_OK`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Alternar entre **Vertical** e **Horizontal** usando o botão no cabeçalho da Grade de Resultados | Painéis alternam entre cima/baixo e lado a lado (`Editor | ✅ Aprovado | ⬜ Pendente |
| CT-02 | No modo Horizontal, clicar em **Inverter lados (`⇄`)** | Botão aparece apenas quando o modo Horizontal está ativo e alterna corretamente entre `Editor | ✅ Aprovado | Editor` | ⬜ Pendente |
| CT-03 | Arrastar o divisor nos 3 modos e dar duplo clique | No modo `horizontal-reversed` (`Grade | ✅ Aprovado | ⬜ Pendente |
| CT-04 | Ajustar proporções diferentes no Vertical e no Horizontal e alternar entre os modos | `verticalRatio` e `horizontalRatio` são preservados separadamente sem precisar reajustar o divisor | ✅ Aprovado |
| CT-05 | Testar presets `80/20`, `50/50`, `20/80` e maximizar/restaurar resultados em ambos os eixos | Presets e maximizar/restaurar funcionam de forma consistente tanto no eixo Vertical quanto no Horizontal | ✅ Aprovado |
| CT-06 | Configurar layout padrão em **Configurações → Editor SQL & Formatador** e testar override por aba | Novas abas herdam o padrão global persistido; alterar uma aba na sessão não modifica o padrão global nem as demais abas | ✅ Aprovado |
| CT-07 | Reduzir a largura da janela abaixo de `760px` com modo Horizontal ativo (*Auto-Stack*) e expandir novamente | Empilha temporariamente na vertical (ícone com tooltip sinalizando *Auto-Stack*) e restaura o modo Horizontal ao ampliar a janela, sem sobrescrever a preferência salva | ✅ Aprovado |
| CT-08 | Reduzir a largura do painel do Editor abaixo de `640px` | Toolbar entra em modo compacto exibindo ícones com tooltips estilizadas sem quebrar ou vazar o layout | ✅ Aprovado |
| CT-09 | Pressionar `Ctrl+Shift+L` (e confirmar que `Ctrl+Alt+L` segue abrindo o Log de Transações) | `Ctrl+Shift+L` alterna orientação Editor/Grade; `Ctrl+Alt+L` continua abrindo/fechando o Log de Transações | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 28-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 9 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_032_layout_configuravel_do_editor_sql_e_grade_de_resul.md](../../recursos_implementados/rec_032_layout_configuravel_do_editor_sql_e_grade_de_resul.md)
- **Ideia de Origem:** [IDEIA-047: Layout Configurável do Editor SQL e Grade de Resultados (Vertical, Horizontal e Inversão de Painéis)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-047)
- **Requisito Funcional:** [RF-037](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
