---
tipo: especificacao
rec: REC-008
titulo: Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão
ideia:
  - IDEIA-019
rf:
  - RF-013
status: concluido
criado: 2026-12-17
atualizado: 2026-12-17
---
# Especificação: Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-019`  
> **Requisito Funcional:** `RF-013`

## Visão Geral
Substituir o campo de texto simples de **Banco de dados** no modal de cadastro/edição de conexão (`ConnectionModal.tsx`) por um componente híbrido reutilizável de **Combobox pesquisável**, permitindo tanto a digitação livre quanto a busca e seleção dentre os bancos existentes no servidor (PostgreSQL, MySQL/MariaDB e MSSQL).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-013 | Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão | Média |

## Requisitos Técnicos
- **Contrato de Adaptadores (`src/shared/database.ts` e `src/main/adapters/`):**
  - Adicionar `listDatabases(payload: ConnectionTestPayload): Promise<string[]>` ao contrato `DatabaseAdapter` (ou serviço dedicado reutilizando a infraestrutura de conexão/SSH do `ConnectionManager`).
  - **PostgreSQL:** conectar na base de manutenção (`postgres`, com fallback para `username` ou `template1`) e consultar `pg_database` (`datistemplate = false AND datallowconn = true`, ordenado por nome).
  - **MySQL / MariaDB:** conectar sem `database` fixo e listar via `SHOW DATABASES` (filtrando ou preservando schemas de sistema conforme convenção limpa).
  - **SQL Server (MSSQL):** conectar sem `database` fixo e consultar `sys.databases` (`state = 0`, ordenado por `name`).
  - Reutilizar resolução de túnel SSH temporário e limpeza segura de conexão em `finally`.
- **Contratos IPC (`src/shared/ipc.ts`, `src/main/index.ts`, `src/preload/index.ts`):**
  - Expor canal `CONNECTIONS_LIST_DATABASES` (`south:connections:list-databases`) e método tipado `listDatabases` em `SouthApi`.
  - Opcionalmente retornar/atualizar a lista de bancos também ao acionar **Testar Conexão**, sem quebrar o contrato atual.
- **Componente Reutilizável (`src/renderer/components/DatabaseCombobox.tsx` ou `SearchableCombobox.tsx`):**
  - **Híbrido obrigatório:** o campo deve permanecer sempre digitável manualmente (para contas sem acesso a catálogo, servidores offline ou pré-cadastro).
  - **Carregamento sob demanda (sem auto-fetch por tecla):** popular via botão discreto de atualizar/buscar no campo ou ao abrir o dropdown quando `host` e `username` estiverem preenchidos e a lista ainda vazia; também reaproveitar resultado do botão **Testar Conexão**.
  - **Invalidação e fallback:** limpar cache de opções quando `engine`, `host`, `port`, `username` ou configuração de SSH forem alterados; em caso de falha de rede ou permissão, exibir mensagem amigável no dropdown mantendo digitação livre.
- **Testes (`tests/`):**
  - Cobrir filtragem de busca, invalidação por mudança de parâmetros e consultas/parsing de `listDatabases` por motor no Vitest.

## Interface / UX
- Estilizado exclusivamente via tokens CSS (Clean, Dark e Dev), usando `<Tooltip>` (`REC-001`) e zero atributos `title=`.
- Fechar dropdown com `Escape` ou clique externo.

## Critérios de Aceite
- [x] Canal IPC `listDatabases` implementado para PostgreSQL, MySQL/MariaDB e MSSQL (incluindo túnel SSH).
- [x] Combobox híbrido no `ConnectionModal.tsx` permitindo digitação livre, busca na lista e carregamento sob demanda.
- [x] Cache invalidado automaticamente ao alterar motor, servidor, porta, usuário ou SSH.
- [x] Tratamento amigável de falhas sem vazar detalhes técnicos na UI.
- [x] Validações de `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` com 0 erros.
- [x] Homologação aprovada pelo usuário.

## Dependências
- `REC-001` (`Tooltip`), `ConnectionManager.ts` e `ConnectionModal.tsx`.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_008_combobox_banco_dados_conexao.md](../../recursos_implementados/rec_008_combobox_banco_dados_conexao.md)
- **Ideia de Origem:** [IDEIA-019: Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão](../../novas_ideias/registro_ideias.md#ideia-019)
- **Requisito Funcional:** [RF-013](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
