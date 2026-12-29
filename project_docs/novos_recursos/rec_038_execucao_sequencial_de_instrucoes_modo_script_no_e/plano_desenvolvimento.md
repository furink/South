---
tipo: plano
rec: REC-038
titulo: Execução Sequencial de Instruções (Modo Script no Editor SQL)
criado: 2026-12-28
atualizado: 2026-12-28
---
# Plano de Desenvolvimento: Execução Sequencial de Instruções (Modo Script no Editor SQL)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Divisor puro `sqlScriptSplitter.ts` e re-exportação em `sqlTools.ts` | Agente | ✅ | — |
| 3 | Contratos em `database.ts` e orquestração sequencial em `useQueryTabsStore.ts` | Agente | ✅ | — |
| 4 | UI em `SqlEditorPane.tsx`, `ResultsGrid.tsx`, `App.tsx` e `global.css` | Agente | ✅ | — |
| 5 | Testes unitários (`tests/scriptExecution.test.ts`), lint e build | Agente | ✅ | — |
| 6 | Liberação para testes (`🧪 Em Testes`) e homologação | Usuário / Agente | 🔄 | — |

## Dependências Técnicas
- Reaproveitamento integral de `api.executeQuery`, `cancelTabQuery`, `beginTabTransaction`, `commitTabTransaction`, `rollbackTabTransaction` e `detectDestructiveSql`.
- Nenhuma nova dependência npm nem novos canais IPC na `v1`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Separação incorreta de `;` em strings, comentários ou blocos `$$` | Alto | Scanner léxico dedicado em `sqlScriptSplitter.ts` com suíte de testes Vitest cobrindo escapes e blocos *dollar-quoted* |
| Cancelamento de script deixando etapas presas em `running` | Médio | Flag `cancelledScriptTabs` checada antes e após cada `await` com marcação explícita das etapas restantes como `cancelled` |
| Uso de `SELECT`/`ALTER` destrutivo no script sem confirmação | Alto | Verificação prévia em passada única via `detectDestructiveSql` sobre o SQL das etapas a executar |
| Regressão visual nos modos Clean e Dark | Baixo | Uso exclusivo de tokens CSS em `src/renderer/styles/tokens.css`, componentes `Tooltip` e menus estilizados sem `<select>`/`title` nativos |

## Notas de Implementação
- Recurso promovido da `IDEIA-051` no Lote 2 do pacote `feature/pacote-atualizacoes-v9`.
- `queryTab.scriptExecution` definido como opcional para preservar compatibilidade com mocks e testes existentes.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_038_execucao_sequencial_de_instrucoes_modo_script_no_e.md](../../recursos_implementados/rec_038_execucao_sequencial_de_instrucoes_modo_script_no_e.md)
- **Ideia de Origem:** [IDEIA-051: Execução Sequencial de Instruções (Modo Script no Editor SQL)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-051)
- **Requisito Funcional:** [RF-043](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
