---
tipo: plano
rec: REC-008
titulo: Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão
criado: 2026-12-17
atualizado: 2026-12-17
---
# Plano de Desenvolvimento: Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Contrato `listDatabases` nos adaptadores (`main`) e canal IPC (`shared`/`preload`) | Agente | ✅ | — |
| 3 | Componente reutilizável de Combobox pesquisável e integração no `ConnectionModal.tsx` | Agente | ✅ | — |
| 4 | Testes unitários no Vitest + validação de `lint`, `typecheck`, `test` e `build` | Agente | ✅ | — |
| 5 | Testes funcionais e homologação | Usuário / Agente | ✅ | — |

## Dependências Técnicas
- `DatabaseAdapter`, `PostgresAdapter`, `MysqlAdapter`, `MssqlAdapter` e `ConnectionManager`.
- `ConnectionModal.tsx` e tokens de dropdown/superfície em `tokens.css`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Usuário PostgreSQL sem permissão na base `postgres` | Médio | Tentar fallback para `username` / `template1` e sempre permitir digitação livre |
| Disparo excessivo de conexões durante digitação | Médio | Carregar apenas sob demanda (botão atualizar, abertura com lista vazia ou Testar Conexão) |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-019` em 17-12-2026.
- Adicionado o método `listDatabases` no contrato `DatabaseAdapter` (`src/shared/database.ts`), implementado em `PostgresAdapter` (com fallback de base de manutenção `'postgres'` → banco informado → usuário → `'template1'`), `MysqlAdapter` (`SHOW DATABASES` filtrando schemas de sistema) e `MssqlAdapter` (`sys.databases` com `state = 0`).
- Exposto o canal `CONNECTIONS_LIST_DATABASES` (`south:connections:list-databases`) em `src/shared/ipc.ts`, `src/preload/index.ts` e `src/main/index.ts`, com orquestração via `ConnectionManager.listDatabases` reutilizando segredos do cofre e túnel SSH temporário.
- Criado o componente híbrido reutilizável `src/renderer/components/SearchableCombobox.tsx` e os helpers em `src/renderer/utils/comboboxUtils.ts`, integrados ao `ConnectionModal.tsx` com digitação livre permanente, busca case-insensitive, carga sob demanda, reaproveitamento do teste de conexão, invalidação automática de cache e fallback amigável de erros.
- Validado com testes unitários em `tests/databaseCombobox.test.ts`, `tests/connectionManager.test.ts`, `tests/ipcContracts.test.ts` e suíte completa (`lint`, `typecheck`, `test` e `build`).

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_008_combobox_banco_dados_conexao.md](../../recursos_implementados/rec_008_combobox_banco_dados_conexao.md)
- **Ideia de Origem:** [IDEIA-019: Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão](../../novas_ideias/registro_ideias.md#ideia-019)
- **Requisito Funcional:** [RF-013](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
