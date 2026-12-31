---
tipo: testes
rec: REC-036
titulo: Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL
ideia:
  - IDEIA-052
rf:
  - RF-041
status_homologacao: homologado
inicio_testes: 2026-12-28
conclusao_testes: 2026-12-28
atualizado: 2026-12-28
---
# Plano e Registro de Testes: Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática / Lint (`npm run lint`) — 0 erros
- [x] Suíte de Testes (`npm test`) — 370/370 aprovados (`tests/pacoteV9Lote1.test.ts`: 15/15; `tests/settingsStore.test.ts`: 11/11)
- [x] Build / Compilação (`npm run build`) — `vite build` + `tsc -p tsconfig.electron.json` sem erros

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | **Geração automática de alias por iniciais (padrão):** em uma aba SQL conectada, digitar `select * from ord` e confirmar a sugestão `ordens_de_servico` no autocomplete. | O texto vira `select * from ordens_de_servico ods` e o trecho `ods` fica selecionado para troca imediata ou confirmação com `→`/`Espaço`/`Enter`. | ✅ Aprovado |
| CT-02 | **Desambiguação em `JOIN` repetido:** continuar a consulta com ` inner join ord` e confirmar `ordens_de_servico`. | O alias inserido é `ods2`, sem colidir com `ods`. | ✅ Aprovado |
| CT-03 | **Preservação de cláusula posterior e alias existente:** em `select * from ord where 1 = 1` (cursor em `ord`) aceitar `ordens_de_servico`; depois em `select * from ord o` aceitar `ordens_de_servico`. | No primeiro caso resulta em `select * from ordens_de_servico ods where 1 = 1` (sem espaço duplicado); no segundo caso mantém `o` (`select * from ordens_de_servico o`) sem sobrescrever. | ✅ Aprovado |
| CT-04 | **Desfazer atômico (`Ctrl+Z`):** logo após aceitar uma tabela com alias gerado, pressionar `Ctrl+Z` uma única vez. | A inserção da tabela e do alias é desfeita em um único passo. | ✅ Aprovado |
| CT-05 | **Preferências nas Configurações:** abrir **Configurações → Editor SQL & Formatador** (ou buscar `"apelido"` / `"auto-alias"`), alternar **Formato do apelido automático** para **Prefixo curto** e confirmar `ordens_de_servico` em `FROM`; depois desativar **Gerar apelido automático ao selecionar tabela** e repetir. | Em **Prefixo curto**, o alias gerado é `ord`. Com a opção desativada, apenas o nome da tabela é inserido, sem alias automático. | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 28-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 5 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_036_criacao_automatica_de_alias_de_tabela_ao_seleciona.md](../../recursos_implementados/rec_036_criacao_automatica_de_alias_de_tabela_ao_seleciona.md)
- **Ideia de Origem:** [IDEIA-052: Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-052)
- **Requisito Funcional:** [RF-041](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
