---
tipo: plano
rec: REC-013
titulo: Seletor de Base de Dados Ativa por Aba do Editor SQL
criado: 2026-12-17
atualizado: 2026-12-18
---
# Plano de Desenvolvimento: Seletor de Base de Dados Ativa por Aba do Editor SQL

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Estender contratos em `src/shared/database.ts`, `preload` e `useQueryTabsStore` com contexto de base/esquema por aba | Agente | ✅ | — |
| 3 | Implementar isolamento de contexto na execução dos adaptadores (`PostgresAdapter`, `MysqlAdapter`, `MssqlAdapter`) | Agente | ✅ | — |
| 4 | Construir componente dropdown de Base Ativa ao lado de **Sugestões** no `SqlEditorPane` e integrar ao autocomplete | Agente | ✅ | — |
| 5 | Testes unitários no Vitest + validação de `lint`, `typecheck`, `test` e `build` | Agente | ✅ | — |
| 6 | Testes funcionais e homologação | Usuário / Agente | 🧪 | — |

## Dependências Técnicas
- `src/shared/database.ts` (contratos `QueryTab` e `QueryExecutionRequest`).
- `src/main/adapters/` (`DatabaseAdapter`, `PostgresAdapter`, `MysqlAdapter`, `MssqlAdapter`).
- `src/renderer/store/useQueryTabsStore.ts` e `src/renderer/components/` (`SqlEditorPane` e `<Tooltip>`).
- Design System em `src/renderer/styles/tokens.css` (Clean, Dark e Modo Dev).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Vazamento de contexto de banco entre abas concorrentes usando o mesmo pool | Alto | Aplicar contexto na sessão/requisição isolada da execução ou manter pool dedicado por `(connectionId, database)` no PostgreSQL |
| Troca de base durante transação aberta na aba (`REC-014`) | Médio | Bloquear ou alertar antes da troca de base enquanto houver operações pendentes na transação da aba |
| Diferença de semântica entre banco e esquema no PostgreSQL | Médio | Tratar seleção de base (pool dedicado) e esquema (`search_path`) de forma clara por motor |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-008` em 17-12-2026 e alocado na branch `feature/pacote-atualizacoes-v2`.
- Contratos compartilhados estendidos em `src/shared/database.ts` (`QueryTab`, `QueryTabDatabaseContext`, `QueryExecutionRequest`, `QueryExecutionOptions` e `ListObjectsRequest.database`) e canal IPC `south:connections:list-session-databases` exposto em `src/shared/ipc.ts`, `src/preload/index.ts`, `src/main/index.ts` e `ConnectionManager`.
- Isolamento implementado nos três adaptadores em 18-12-2026:
  - `PostgresAdapter`: pools dedicados sob demanda por `(connectionId, database)` com encerramento unificado em `disconnect`, além de configuração parametrizada de `search_path` (`SELECT set_config($1, $2, false)`) e `RESET search_path` antes da devolução do cliente ao pool.
  - `MysqlAdapter`: aplicação de `USE` com escape seguro de identificador na conexão exclusiva do pool durante a execução, restaurando a base padrão (ou descartando a conexão caso a sessão original não possuísse base padrão) antes da liberação.
  - `MssqlAdapter`: pools dedicados sob demanda por `(connectionId, database)` preservando compatibilidade com instruções que exigem início de *batch* (`CREATE VIEW` / `PROCEDURE`) e encerramento completo em `disconnect`.
- Estado por aba e catálogo cacheado por escopo `(connectionId, database, schema)` implementados em `src/renderer/stores/useQueryTabsStore.ts`, integrados ao motor `getAutocompleteSuggestions` (`sqlTools.ts`) e ao seletor estilizado ao lado de **Sugestões** em `SqlEditorPane.tsx`.
- Suíte dedicada `tests/activeDatabaseContext.test.ts` adicionada e validada em 18-12-2026.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_013_seletor_base_dados_ativa_aba.md](../../recursos_implementados/rec_013_seletor_base_dados_ativa_aba.md)
- **Ideia de Origem:** [IDEIA-008: Seletor de Base de Dados Ativa por Aba do Editor SQL](../../novas_ideias/registro_ideias.md#ideia-008)
- **Requisito Funcional:** [RF-018](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
