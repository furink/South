---
tipo: especificacao
rec: REC-013
titulo: Seletor de Base de Dados Ativa por Aba do Editor SQL
ideia:
  - IDEIA-008
rf:
  - RF-018
status: concluido
criado: 2026-12-17
atualizado: 2026-12-18
---
# Especificação: Seletor de Base de Dados Ativa por Aba do Editor SQL

> **Esforço do Agente:** 🧠 High  
> **Ideia de Origem:** `IDEIA-008`  
> **Requisito Funcional:** `RF-018`

## Visão Geral
Adicionar um seletor estilizado com menu dropdown na barra de ferramentas do Editor SQL, posicionado ao lado do botão **Sugestões**, permitindo visualizar e alterar a base de dados (ou esquema) ativa **individualmente por aba de consulta**. Cada aba mantém seu próprio contexto isolado (inicializado com a base padrão da conexão), garantindo que a execução das consultas ocorra exatamente na base escolhida sem interferir nas demais abas abertas.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-018 | Seletor de base de dados (ou esquema) ativa isolada por aba do Editor SQL, com execução contextual por motor de banco e integração ao autocomplete | Alta |

## Requisitos Técnicos
- **Contrato Compartilhado (`src/shared/database.ts` e `src/preload/`):**
  - Estender `QueryTab` e `QueryExecutionRequest` com o campo opcional de base/esquema alvo (`database` / `schema`), mantendo compatibilidade com abas existentes que não informarem o campo.
  - Disponibilizar ou reutilizar listagem de bases/esquemas disponíveis na conexão ativa via IPC tipado para popular o dropdown do seletor.
- **Execução Isolada por Motor de Banco (`DatabaseAdapter` em `src/main/adapters/`):**
  - **MySQL / MariaDB (`MysqlAdapter`):** aplicar a base selecionada na conexão obtida do pool antes de executar a consulta da aba, garantindo que a troca não vaze para execuções concorrentes de outras abas.
  - **MSSQL (`MssqlAdapter`):** aplicar o contexto da base selecionada na sessão/requisição da aba antes de executar a instrução SQL.
  - **PostgreSQL (`PostgresAdapter`):** suportar seleção de esquema ativo (`search_path`) na base conectada e gerenciar troca de base via pool dedicado por `(connectionId, database)` quando aplicável.
  - Todas as consultas internas de introspecção para listar bases e esquemas devem permanecer parametrizadas.
- **Estado no Renderer (`useQueryTabsStore` e `SqlEditorPane`):**
  - Inicializar cada nova aba com a base padrão da conexão ativa e preservar a escolha individual por `tabId` ao alternar entre abas.
  - Integrar o contexto da base/esquema selecionado na aba ao motor de autocomplete SQL (`RF-003` / `REC-016`) para priorizar tabelas e objetos da base ativa.
- **Testes (`tests/`):**
  - Cobrir gerenciamento de estado por aba na store (`useQueryTabsStore`) e aplicação do contexto de base/esquema nos três adaptadores (`PostgresAdapter`, `MysqlAdapter`, `MssqlAdapter`).

## Interface / UX
- Posicionar o botão dropdown estilizado na barra de ações da aba do Editor SQL (`Executar | Formatar | Sugestões | [Base Ativa]`).
- Exibir indicador claro da base/esquema ativo na aba, com campo de filtro/busca quando houver muitas bases e destaque visual do item selecionado.
- Usar exclusivamente tokens CSS de `src/renderer/styles/` (paridade total entre modos Clean, Dark e Modo Dev) e componente `<Tooltip>` do Design System (proibido uso de atributo HTML nativo `title=`).
- Blindagem estrita de UI: nunca expor nomes internos de propriedades, drivers ou termos técnicos internos nas mensagens da interface.

## Critérios de Aceite
- [x] Botão dropdown de base ativa exibido ao lado de **Sugestões** na barra de ferramentas do Editor SQL.
- [x] Cada aba mantém sua própria base/esquema selecionado de forma independente, inicializada pela base padrão da conexão.
- [x] Consultas executadas em abas paralelas da mesma conexão respeitam a base/esquema de cada aba sem contaminação cruzada em PostgreSQL, MySQL/MariaDB e MSSQL.
- [x] Autocomplete SQL da aba considera a base/esquema ativo selecionado.
- [x] Paridade visual nos modos Clean, Dark e Modo Dev usando apenas tokens CSS e `<Tooltip>` oficial.
- [x] Validações de `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` com 0 erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `RF-002` (introspecção de bases/esquemas nos adaptadores), `RF-003` (Editor SQL e `useQueryTabsStore`) e `REC-001` (`<Tooltip>`). Sinergia direta com `REC-014` (sessão por aba) e `REC-016` (chave de cache do autocomplete por base).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_013_seletor_base_dados_ativa_aba.md](../../recursos_implementados/rec_013_seletor_base_dados_ativa_aba.md)
- **Ideia de Origem:** [IDEIA-008: Seletor de Base de Dados Ativa por Aba do Editor SQL](../../novas_ideias/registro_ideias.md#ideia-008)
- **Requisito Funcional:** [RF-018](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
