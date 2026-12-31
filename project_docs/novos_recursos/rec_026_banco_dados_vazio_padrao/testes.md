---
tipo: testes
rec: REC-026
titulo: "Campo \"Banco de dados\" em branco por padrão ao criar nova conexão"
ideia:
  - IDEIA-041
rf:
  - RF-031
status_homologacao: homologado
inicio_testes: 2026-12-21
conclusao_testes: 2026-12-21
atualizado: 2026-12-21
---
# Plano e Registro de Testes: Campo "Banco de dados" em branco por padrão ao criar nova conexão

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron`)
- [x] Compilação React Renderer (`npm run build:renderer`)
- [x] Análise Estática ESLint (`npm run lint`)
- [x] Testes de Interface E2E Playwright (`npm run test:e2e`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Abrir Nova Conexão (PostgreSQL) | Banco de dados vazio, placeholder orientativo (Ex.: postgres) | ✅ Aprovado |
| CT-02 | Trocar motor para MySQL e MSSQL | Campo segue vazio; placeholder muda (mysql / master) | ✅ Aprovado |
| CT-03 | Preencher servidor/usuário/senha e abrir a lista de bancos | Lista carrega e permite selecionar um banco | ✅ Aprovado |
| CT-04 | Salvar conexão deixando o banco vazio e conectar | Comportamento conforme validação existente, sem erro inesperado | ✅ Aprovado |
| CT-05 | Alternar tema Clean e Dark | Campo e placeholder legíveis nos dois temas | ✅ Aprovado |
| CT-06 (BUG-003) | MSSQL: testar conexão com banco inexistente | Mensagem de banco não encontrado, não de usuário/senha | ✅ Aprovado (21-12-2026) |
| CT-07 (BUG-004) | Recolher o menu lateral com conexões em grupos diferentes | Ordem idêntica à do modo expandido | ✅ Aprovado (21-12-2026) |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 21-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 5 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_026_banco_dados_vazio_padrao.md](../../recursos_implementados/rec_026_banco_dados_vazio_padrao.md)
- **Ideia de Origem:** [IDEIA-041: Campo "Banco de dados" em branco por padrão ao criar nova conexão](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-041)
- **Requisito Funcional:** [RF-031](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
