---
tipo: implementado
rec: REC-008
titulo: Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão
ideia:
  - IDEIA-019
rf:
  - RF-013
inicio: 2026-12-17
conclusao: 2026-12-17
---
# Recurso Implementado: Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão

> **Especificação original:** `project_docs/novos_recursos/rec_008_combobox_banco_dados_conexao/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_008_combobox_banco_dados_conexao/testes.md`  

---

## O que foi desenvolvido
Substituição do campo de texto simples de **Banco de dados** no modal de cadastro e edição de conexão (`ConnectionModal.tsx`) por um componente híbrido reutilizável de **Combobox pesquisável** (`SearchableCombobox.tsx`), permitindo tanto a digitação livre quanto a busca e seleção dentre os bancos disponíveis no servidor para PostgreSQL, MySQL/MariaDB e MSSQL (derivado da `IDEIA-019`).

## Decisões Técnicas
- **Contrato único nos adaptadores (`src/shared/database.ts` e `src/main/adapters/`):** adicionado o método `listDatabases(payload: ConnectionTestPayload): Promise<string[]>` em `DatabaseAdapter`, implementado em `PostgresAdapter` (fallback de base de manutenção `'postgres'` → banco informado → usuário → `'template1'`, consultando `pg_database`), `MysqlAdapter` (`SHOW DATABASES` filtrando schemas de sistema) e `MssqlAdapter` (`sys.databases` com `state = 0`).
- **Camada IPC e cofre seguro (`src/shared/ipc.ts`, `src/preload/index.ts`, `src/main/index.ts` e `src/main/connections/connectionManager.ts`):** exposto o canal `CONNECTIONS_LIST_DATABASES` (`south:connections:list-databases`) com orquestração via `ConnectionManager.listDatabases`, reutilizando credenciais cifradas (`safeStorage`) e túnel SSH temporário com limpeza segura em `finally`.
- **Combobox híbrido reutilizável (`src/renderer/components/SearchableCombobox.tsx`, `src/renderer/utils/comboboxUtils.ts` e `src/renderer/components/ConnectionModal.tsx`):** mantida digitação manual sempre liberada, filtro em tempo real case-insensitive, navegação por teclado (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`), carregamento sob demanda (sem auto-fetch por tecla), reaproveitamento do resultado de **Testar Conexão**, invalidação automática de cache ao alterar motor, servidor, porta, usuário ou SSH e fallback amigável de erros.

## Resultado Final
Seleção rápida e pesquisável de bancos no cadastro e edição de conexões para PostgreSQL, MySQL/MariaDB e MSSQL, com suporte a túnel SSH, digitação livre permanente e paridade visual nos modos Clean, Dark e Dev usando `<Tooltip>` e tokens CSS.

## Arquivos Principais
- `src/shared/database.ts`
- `src/shared/ipc.ts`
- `src/main/adapters/postgresAdapter.ts`
- `src/main/adapters/mysqlAdapter.ts`
- `src/main/adapters/mssqlAdapter.ts`
- `src/main/connections/connectionManager.ts`
- `src/main/index.ts`
- `src/preload/index.ts`
- `src/renderer/components/SearchableCombobox.tsx`
- `src/renderer/utils/comboboxUtils.ts`
- `src/renderer/components/ConnectionModal.tsx`
- `src/renderer/stores/useConnectionsStore.ts`
- `src/renderer/styles/global.css`
- `tests/databaseCombobox.test.ts`
- `tests/connectionManager.test.ts`
- `tests/ipcContracts.test.ts`

## Testes
- Validação técnica (`npm run lint`, `npm run typecheck`, `npm test` — 19 arquivos, 80 testes incluindo `tests/databaseCombobox.test.ts`, `tests/connectionManager.test.ts` e `tests/ipcContracts.test.ts` — e `npm run build`) aprovada com 0 erros.
- Homologação funcional (`CT-01` a `CT-07`) aprovada pelo usuário via Prancheta QA em 17-12-2026 ([testes.md](../novos_recursos/rec_008_combobox_banco_dados_conexao/testes.md)).

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_008_combobox_banco_dados_conexao/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_008_combobox_banco_dados_conexao/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_008_combobox_banco_dados_conexao/testes.md)
- **Ideia de Origem:** [IDEIA-019: Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão](../novas_ideias/registro_ideias.md#ideia-019)
- **Requisito Funcional:** [RF-013](../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
