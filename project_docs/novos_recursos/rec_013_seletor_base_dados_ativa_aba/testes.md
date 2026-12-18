---
tipo: testes
rec: REC-013
titulo: Seletor de Base de Dados Ativa por Aba do Editor SQL
ideia:
  - IDEIA-008
rf:
  - RF-018
status_homologacao: em_testes
inicio_testes: 2026-12-18
atualizado: 2026-12-18
---
# Plano e Registro de Testes: Seletor de Base de Dados Ativa por Aba do Editor SQL

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática ESLint (`npm run lint`)
- [x] Verificação Estrita de Tipos TypeScript (`npm run typecheck`)
- [x] Suíte de Testes Unitários Vitest (`npm test` — 24 suítes / 140 testes aprovados, incluindo `tests/activeDatabaseContext.test.ts`)
- [x] Compilação Completa Renderer + Electron (`npm run build`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Exibição do seletor ao lado do botão **Sugestões** no Editor SQL | Ao conectar em qualquer banco e abrir o Editor SQL, o botão dropdown de base ativa deve aparecer imediatamente à direita de **Sugestões**, exibindo a base padrão da conexão (e `/ public` no PostgreSQL) com `<Tooltip>` estilizada do Design System. | ⬜ Pendente |
| CT-02 | Busca rápida e seleção de base no dropdown | Ao clicar no seletor de base ativa, o menu dropdown deve listar as bases disponíveis no servidor, destacar visualmente o item ativo com ícone de confirmação e tag **Padrão**, permitir filtragem por texto e navegação por teclado (`↑`, `↓`, `Enter`, `Esc`). | ⬜ Pendente |
| CT-03 | Isolamento de base ativa entre abas paralelas (MySQL / MariaDB) | Com duas abas abertas na mesma conexão MySQL/MariaDB, selecionar bases diferentes em cada aba e executar consultas sem qualificar o nome do banco deve consultar exatamente as tabelas da base ativa de cada aba, sem contaminação cruzada. | ⬜ Pendente |
| CT-04 | Isolamento de base ativa entre abas paralelas (MSSQL) | Com duas abas abertas na mesma conexão SQL Server apontando para bases distintas, executar consultas simultâneas ou alternadas (ex.: `SELECT DB_NAME()`) deve retornar o banco específico configurado em cada aba. | ⬜ Pendente |
| CT-05 | Seleção independente de Base de Dados e Esquema no PostgreSQL | Em uma conexão PostgreSQL, o menu dropdown deve permitir alternar tanto a **Base de dados** (via pool dedicado sob demanda) quanto o **Esquema** ativo (`search_path`), refletindo `base / esquema` no botão da aba sem afetar outras abas abertas. | ⬜ Pendente |
| CT-06 | Integração do Autocomplete SQL com a base/esquema ativo da aba | Ao trocar a base ou esquema ativo na aba e acionar sugestões (`Ctrl+Espaço` ou digitação), o autocomplete deve carregar e priorizar as tabelas e *views* pertencentes à base/esquema selecionado naquela aba. | ⬜ Pendente |
| CT-07 | Bloqueio de troca durante execução em andamento | Enquanto uma consulta estiver em execução na aba ativa, o botão do seletor deve permanecer desabilitado com tooltip orientativa até o término ou cancelamento da execução. | ⬜ Pendente |
| CT-08 | Paridade visual nos temas Clean, Dark e Modo Dev | Verificar o botão do seletor (estado padrão e estado customizado) e o menu dropdown nos modos Clean, Dark e em instância local (`Modo Dev`), confirmando contraste adequado, uso exclusivo de tokens CSS e ausência de tooltips nativas. | ⬜ Pendente |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| — | *Aguardando execução da bateria de testes pelo usuário* | — | — |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Ideia de Origem:** [IDEIA-008: Seletor de Base de Dados Ativa por Aba do Editor SQL](../../novas_ideias/registro_ideias.md#ideia-008)
- **Requisito Funcional:** [RF-018](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
