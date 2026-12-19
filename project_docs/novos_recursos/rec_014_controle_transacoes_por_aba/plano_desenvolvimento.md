---
tipo: plano
rec: REC-014
titulo: Controle de Transações por Aba do Editor SQL (Commit, Rollback, Modos e Log)
criado: 2026-12-17
atualizado: 2026-12-18
---
# Plano de Desenvolvimento: Controle de Transações por Aba do Editor SQL (Commit, Rollback, Modos e Log)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Projetar e tipar sessões transacionais por `tabId` em `src/shared/database.ts`, `preload` e `DatabaseAdapter` | Agente | ✅ | — |
| 3 | Implementar gerenciamento de sessão dedicada, `COMMIT`/`ROLLBACK` e isolamento em `PostgresAdapter`, `MysqlAdapter` e `MssqlAdapter` | Agente | ✅ | — |
| 4 | Implementar estado transacional na store (`useQueryTabsStore`), modos Auto/Manual/Inteligente, proteção de fechamento e Log de Transações | Agente | ✅ | — |
| 5 | Construir UI na barra do Editor SQL (Commit, Rollback, seletor de modo, contador e modal/painel de Log) | Agente | ✅ | — |
| 6 | Testes unitários no Vitest + validação de `lint`, `typecheck`, `test` e `build` | Agente | ✅ | — |
| 7 | Testes funcionais e homologação | Usuário / Agente | 🧪 | — |

## Dependências Técnicas
- `src/main/adapters/` (`DatabaseAdapter`, `PostgresAdapter`, `MysqlAdapter`, `MssqlAdapter`).
- `src/shared/database.ts` e `src/preload/` (contratos IPC de sessão, commit, rollback e isolamento).
- `src/renderer/store/useQueryTabsStore.ts` e `SqlEditorPane`.
- Design System em `src/renderer/styles/tokens.css` (Clean, Dark e Modo Dev).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Conexão presa ao pool com transação aberta gerando *locks* no servidor | Alto | Interceptar fechamento de aba, desconexão e `before-quit` no Electron com confirmação ao usuário e `Rollback` automático em encerramentos forçados |
| Diferenças de API transacional entre `pg`, `mysql2` e `mssql` | Médio | Encapsular ciclo `begin`/`commit`/`rollback`/isolamento por adaptador atrás de um contrato único de sessão |
| Falso positivo/negativo ao classificar leitura vs escrita no modo Inteligente | Médio | Reutilizar tokenizador SQL ignorando comentários e strings literais com testes unitários dedicados |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-010` em 17-12-2026 e alocado na branch `feature/pacote-atualizacoes-v2`.
- Alinhar contexto da sessão dedicada com `REC-013` (Seletor de Base de Dados Ativa por Aba).

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_014_controle_transacoes_por_aba.md](../../recursos_implementados/rec_014_controle_transacoes_por_aba.md)
- **Ideia de Origem:** [IDEIA-010: Controle de Transações por Aba do Editor SQL (Commit, Rollback, Modos e Log)](../../novas_ideias/registro_ideias.md#ideia-010)
- **Requisito Funcional:** [RF-019](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
