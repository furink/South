---
tipo: especificacao
rec: REC-014
titulo: Controle de Transações por Aba do Editor SQL (Commit, Rollback, Modos e Log)
ideia:
  - IDEIA-010
rf:
  - RF-019
status: concluido
criado: 2026-12-17
atualizado: 2026-12-18
---
# Especificação: Controle de Transações por Aba do Editor SQL (Commit, Rollback, Modos e Log)

> **Esforço do Agente:** 🧠 High  
> **Ideia de Origem:** `IDEIA-010`  
> **Requisito Funcional:** `RF-019`

## Visão Geral
Implementar controle transacional completo e isolado por aba do Editor SQL, inspirado no fluxo do DBeaver: botões **Commit** e **Rollback**, três modos de operação (**Auto-commit**, **Commit manual** e **Commit inteligente**), nível de isolamento configurável, contador de operações pendentes e painel/modal de **Log de Transações**.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-019 | Controle transacional isolado por aba do Editor SQL com Commit, Rollback, modos Auto/Manual/Inteligente, níveis de isolamento, contador de pendências e log de transações | Alta |

## Requisitos Técnicos
- **Sessões Transacionais no Processo `main` (`src/main/adapters/` e `src/shared/`):**
  - Estender `DatabaseAdapter` e os contratos IPC (`src/shared/database.ts`, `src/preload/`) para gerenciar sessões fixadas por aba (`tabId → sessão dedicada` do pool).
  - Quando uma transação estiver ativa em uma aba, todas as consultas daquela aba utilizam a sessão dedicada em PostgreSQL (`pg`), MySQL/MariaDB (`mysql2`) e MSSQL (`mssql`), garantindo isolamento total entre abas da mesma conexão.
  - Suportar ações explícitas de `commit`, `rollback` e configuração de nível de isolamento (`Read Uncommitted`, `Read Committed`, `Repeatable Read`, `Serializable`), respeitando particularidades de cada SGBD.
- **Modos de Operação por Aba:**
  1. **Auto-commit:** cada instrução é confirmada imediatamente sem manter sessão fixa.
  2. **Commit manual:** mantém transação explícita ativa até o usuário acionar **Commit** ou **Rollback**.
  3. **Commit inteligente:** mantém leituras (`SELECT`) fora de transação pendente e inicia automaticamente uma transação manual ao detectar comandos de alteração de dados ou estrutura (`INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, `DROP`, `TRUNCATE`).
  - Definir modo padrão configurável por ambiente da conexão (ex.: Auto-commit em Desenvolvimento e Commit manual ou Inteligente em Produção).
- **Segurança de Ciclo de Vida (Prevenção de *Locks* Órfãos):**
  - Ao tentar fechar uma aba, desconectar do banco ou encerrar o aplicativo com transação pendente, solicitar confirmação explícita (**Confirmar (Commit)**, **Reverter (Rollback)** ou **Cancelar**).
  - Em encerramentos forçados ou desconexão abrupta, executar `Rollback` automático e devolver a conexão ao pool para evitar bloqueios (*locks*) órfãos no servidor.
- **Contador e Log de Transações:**
  - Manter contador de operações pendentes na transação atual por aba e histórico com Hora, Tipo, Texto da consulta, Duração, Linhas afetadas e Resultado, com filtros opcionais (*Mostrar todas as consultas* e *Mostrar transações anteriores*).
- **Testes (`tests/`):**
  - Cobrir detecção do modo Inteligente, máquina de estados transacional por aba na store e comandos `BEGIN`/`COMMIT`/`ROLLBACK`/isolamento nos adaptadores.

## Interface / UX
- Exibir na barra da aba do Editor SQL os controles **Commit**, **Rollback**, seletor de modo transacional, nível de isolamento e indicador numérico de operações pendentes (clicável para abrir o **Log de Transações**), com atalhos de teclado dedicados.
- Construir integralmente com tokens CSS de `src/renderer/styles/` (modos Clean, Dark e Modo Dev) e componente `<Tooltip>` do Design System (sem atributo nativo `title=`).
- Blindagem estrita de UI: textos funcionais claros em pt-BR sem vazamento de nomes internos de código ou propriedades.

## Critérios de Aceite
- [x] Botões **Commit** e **Rollback** habilitados apenas quando houver transação aberta com alterações pendentes na aba ativa.
- [x] Modos **Auto-commit**, **Commit manual** e **Commit inteligente** funcionais e isolados por aba em PostgreSQL, MySQL/MariaDB e MSSQL.
- [x] Níveis de isolamento configuráveis e aplicados corretamente por motor de banco.
- [x] Contador numérico de operações pendentes e painel **Log de Transações** com filtros funcionais.
- [x] Proteção contra fechamento de aba/desconexão/encerramento do app com transação pendente e rollback automático em encerramento forçado.
- [x] Paridade visual nos modos Clean, Dark e Modo Dev usando apenas tokens CSS e `<Tooltip>` oficial.
- [x] Validações de `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` com 0 erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `RF-001` (conexões e ambientes), `RF-003` (Editor SQL), `REC-001` (`<Tooltip>`), `REC-009` (preferências padrão por ambiente) e sinergia com `REC-013` (base ativa na sessão da aba) e `REC-015` (proteção de comandos destrutivos).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_014_controle_transacoes_por_aba.md](../../recursos_implementados/rec_014_controle_transacoes_por_aba.md)
- **Ideia de Origem:** [IDEIA-010: Controle de Transações por Aba do Editor SQL (Commit, Rollback, Modos e Log)](../../novas_ideias/registro_ideias.md#ideia-010)
- **Requisito Funcional:** [RF-019](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
