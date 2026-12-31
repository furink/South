---
tipo: testes
rec: REC-040
titulo: Formatação Automática de Consulta SQL ao Executar (com Opção nas Configurações)
ideia:
  - IDEIA-055
rf:
  - RF-045
status_homologacao: homologado
inicio_testes: 2026-12-28
conclusao_testes: 2026-12-28
atualizado: 2026-12-28
---
# Plano e Registro de Testes: Formatação Automática de Consulta SQL ao Executar (com Opção nas Configurações)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron`)
- [x] Compilação React Renderer (`npm run build:renderer`)
- [x] Análise Estática ESLint (`npm run lint`)
- [x] Testes de Interface E2E Playwright (`npm run test:e2e`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Conferir opção em **Configurações > Editor SQL & Formatador** | A opção **Formatar automaticamente ao executar** aparece desativada por padrão, pode ser localizada pela busca de configurações e persiste ao recarregar o aplicativo | ✅ Aprovado |
| CT-02 | Executar consulta desformatada com a opção **ativada** e sem seleção de texto | O script completo no editor é formatado automaticamente conforme o estilo ativo (**Clássico** ou **South**) e executado em seguida | ✅ Aprovado |
| CT-03 | Executar apenas um trecho selecionado com a opção **ativada** | Apenas o trecho selecionado é formatado no editor (preservando o restante do script) e executado | ✅ Aprovado |
| CT-04 | Executar consulta já formatada ou com a opção **desativada** | Com a opção desativada o texto permanece intacto; quando já formatado não é criada entrada redundante no histórico de Desfazer/Refazer | ✅ Aprovado |
| CT-05 | Executar consulta com erro de sintaxe ou fora do padrão de formatação | Caso a formatação falhe, o editor não trava e executa o SQL original como fallback | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 28-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 5 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_040_formatacao_automatica_de_consulta_sql_ao_executar.md](../../recursos_implementados/rec_040_formatacao_automatica_de_consulta_sql_ao_executar.md)
- **Ideia de Origem:** [IDEIA-055: Formatação Automática de Consulta SQL ao Executar (com Opção nas Configurações)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-055)
- **Requisito Funcional:** [RF-045](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
