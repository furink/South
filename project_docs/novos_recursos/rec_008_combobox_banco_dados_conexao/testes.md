---
tipo: testes
rec: REC-008
titulo: Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão
ideia:
  - IDEIA-019
rf:
  - RF-013
status_homologacao: homologado
inicio_testes: 2026-12-17
conclusao_testes: 2026-12-17
atualizado: 2026-12-17
---
# Plano e Registro de Testes: Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática ESLint (`npm run lint`) — 0 erros
- [x] Verificação de Tipos TypeScript (`npm run typecheck`) — 0 erros
- [x] Suíte de Testes Unitários (`npm test` — 19 arquivos, 80 testes passando, incluindo `tests/databaseCombobox.test.ts`, `tests/connectionManager.test.ts` e `tests/ipcContracts.test.ts`)
- [x] Build de Produção (`npm run build` — `vite build` e `tsc -p tsconfig.electron.json`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|---|
| CT-01 | Abrir **Nova Conexão** (ou **Editar Conexão**), preencher Servidor e Usuário e clicar no botão de atualizar ou na seta do campo **Banco de dados** | O sistema consulta os bancos disponíveis no servidor (PostgreSQL, MySQL/MariaDB ou MSSQL, inclusive via túnel SSH) e exibe a lista no dropdown estilizado | ✅ Aprovado |
| CT-02 | Digitar parte do nome de um banco no campo **Banco de dados** com o dropdown aberto | As opções são filtradas em tempo real (case-insensitive) sem disparar novas conexões a cada tecla pressionada; ao selecionar um item, o valor é preenchido e o dropdown fecha | ✅ Aprovado |
| CT-03 | Navegar pelas opções com as setas `ArrowUp` / `ArrowDown`, confirmar com `Enter` e fechar com `Escape` ou clique externo | A navegação por teclado destaca e seleciona a opção correta; `Escape` e clique fora fecham a lista mantendo o texto atual | ✅ Aprovado |
| CT-04 | Digitar manualmente o nome de um banco com servidor offline, sem permissão de catálogo ou antes do servidor existir | O campo permanece 100% digitável manualmente; falhas exibem mensagem amigável no dropdown sem detalhes técnicos e permitem salvar a conexão normalmente | ✅ Aprovado |
| CT-05 | Carregar a lista de bancos e depois alterar Motor, Servidor, Porta, Usuário ou configuração de Túnel SSH | O cache anterior é invalidado automaticamente para evitar exibição de bancos de outro servidor | ✅ Aprovado |
| CT-06 | Preencher os dados de conexão e acionar **Testar Conexão** com sucesso | Além do feedback positivo do teste, a lista de bancos disponíveis é carregada em segundo plano para seleção imediata no Combobox | ✅ Aprovado |
| CT-07 | Conferir o Combobox nos temas Clean, Dark e Dev | Dropdown, bordas, foco, estado selecionado e `<Tooltip>` nos botões utilizam exclusivamente tokens CSS, sem cores hardcoded nem atributos `title=` | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 17-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 7 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_008_combobox_banco_dados_conexao.md](../../recursos_implementados/rec_008_combobox_banco_dados_conexao.md)
- **Ideia de Origem:** [IDEIA-019: Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão](../../novas_ideias/registro_ideias.md#ideia-019)
- **Requisito Funcional:** [RF-013](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
