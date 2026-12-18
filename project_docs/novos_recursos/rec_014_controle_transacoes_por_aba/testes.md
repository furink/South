---
tipo: testes
rec: REC-014
titulo: Controle de Transações por Aba do Editor SQL (Commit, Rollback, Modos e Log)
ideia:
  - IDEIA-010
rf:
  - RF-019
status_homologacao: homologado
inicio_testes: 2026-12-18
conclusao_testes: 2026-12-18
atualizado: 2026-12-18
---
# Plano e Registro de Testes: Controle de Transações por Aba do Editor SQL (Commit, Rollback, Modos e Log)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática ESLint (`npm run lint`) — 0 erros
- [x] Verificação de Tipos TypeScript (`npm run typecheck`) — 0 erros (Renderer e Electron Main)
- [x] Suíte de Testes Unitários Vitest (`npm test`) — 25 arquivos, 152 testes aprovados (incluindo `tests/transactionControl.test.ts` com 12 testes dedicados ao REC-014 e contratos IPC em `tests/ipcContracts.test.ts`)
- [x] Compilação de Produção (`npm run build`: `build:renderer` + `build:electron`) — 0 erros

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | **Modo Auto-commit (padrão em Desenvolvimento):** Abrir aba em conexão de Desenvolvimento, executar `SELECT` e `UPDATE`/`INSERT` | Alterações são confirmadas imediatamente; contador permanece em `0`; botões **Commit** e **Rollback** permanecem desabilitados | ✅ Aprovado |
| CT-02 | **Modo Commit manual (padrão em Produção):** Abrir aba em conexão de Produção (ou selecionar **Commit manual** na barra), executar comandos e validar isolamento entre duas abas da mesma conexão | A aba com transação aberta enxerga as alterações pendentes, enquanto uma segunda aba não enxerga até acionar **Commit** (`Ctrl+Alt+C`); ao acionar **Rollback** (`Ctrl+Alt+R`), as alterações são revertidas e o contador retorna a `0` | ✅ Aprovado |
| CT-03 | **Modo Commit inteligente (padrão em Homologação):** Selecionar **Commit inteligente**, executar `SELECT` e depois `INSERT`/`UPDATE`/`DELETE` ou DDL (`CREATE`/`ALTER`/`DROP`/`TRUNCATE`) | `SELECT` inicial não abre transação (contador `0`, botões desabilitados); comandos de escrita/DDL abrem transação automaticamente, incrementam o contador numérico e habilitam **Commit** e **Rollback**; `SELECT` posterior enxerga os dados ainda não confirmados sem inflar o contador | ✅ Aprovado |
| CT-04 | **Níveis de isolamento configuráveis nos 3 motores:** Alterar o nível (`Read Uncommitted`, `Read Committed`, `Repeatable Read`, `Serializable`) antes de iniciar transação em PostgreSQL, MySQL/MariaDB e MSSQL | Nível escolhido é aplicado ao iniciar a transação conforme a sintaxe de cada motor e o seletor fica bloqueado enquanto houver transação aberta | ✅ Aprovado |
| CT-05 | **Log de Transações e filtros:** Clicar no contador numérico (ou pressionar `Ctrl+Alt+L`) após executar consultas de leitura e escrita e finalizar uma transação | Modal **Log de Transações** exibe Hora, Tipo, Consulta, Duração, Linhas afetadas e Resultado; filtros **Mostrar todas as consultas** e **Mostrar transações anteriores** funcionam corretamente e permitem inspecionar o comando selecionado | ✅ Aprovado |
| CT-06 | **Proteção ao fechar aba, alternar para Auto-commit ou desconectar com pendências:** Deixar alterações pendentes e tentar fechar a aba, mudar o modo para Auto-commit ou desconectar do servidor | Modal de confirmação solicita escolha explícita entre **Confirmar (Commit)**, **Reverter (Rollback)** e **Cancelar**; nenhuma operação é perdida ou deixada presa em *lock* | ✅ Aprovado |
| CT-07 | **Proteção ao encerrar o aplicativo e encerramento forçado:** Deixar transação aberta e clicar no botão fechar da janela (ou Sair na bandeja do sistema) | O fechamento é interceptado com o modal de confirmação (**Confirmar (Commit)**, **Reverter (Rollback)** ou **Cancelar**); em desconexão/encerramento abrupto, o processo principal executa `ROLLBACK` automático antes de encerrar os pools | ✅ Aprovado |
| CT-08 | **Alinhamento com REC-013 (Seletor de Base Ativa) e Configurações:** Abrir transação em base/esquema customizado e conferir bloqueio do seletor de base; ajustar modos padrão por ambiente em **Configurações → Segurança & Banco de Dados** | Troca de base/esquema fica bloqueada enquanto houver transação aberta; novas abas herdam o modo padrão configurado por ambiente e o nível de isolamento inicial | ✅ Aprovado |
| CT-09 | **Paridade visual (Clean, Dark e Modo Dev) e Tooltips:** Alternar temas Clean, Dark e ambiente Dev, passar o mouse nos botões Commit, Rollback, modo, isolamento, contador e badge da aba | Todos os controles, badges e modais usam exclusivamente tokens CSS (contraste legível nos 3 modos) e exibem o `<Tooltip>` estilizado oficial, sem tooltips nativos ou termos técnicos vazados | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 18-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 9 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_014_controle_transacoes_por_aba.md](../../recursos_implementados/rec_014_controle_transacoes_por_aba.md)
- **Ideia de Origem:** [IDEIA-010: Controle de Transações por Aba do Editor SQL (Commit, Rollback, Modos e Log)](../../novas_ideias/registro_ideias.md#ideia-010)
- **Requisito Funcional:** [RF-019](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
