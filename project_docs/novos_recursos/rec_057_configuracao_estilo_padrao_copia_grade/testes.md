---
tipo: testes
rec: REC-057
titulo: Configuração do Estilo Padrão de Cópia na Grade de Resultados
ideia:
  - IDEIA-067
rf:
  - RF-062
status_homologacao: homologado
inicio_testes: 2026-12-31
conclusao_testes: 2026-12-31
atualizado: 2026-12-31
---
# Plano e Registro de Testes: Configuração do Estilo Padrão de Cópia na Grade de Resultados

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática / Lint (`npm run lint`) — 0 erros
- [x] Suíte de Testes (`npm test`) — 61 arquivos, 594 testes aprovados (incluindo novos casos em `tests/gridCopy.test.ts` e atualização de `tests/settingsStore.test.ts`)
- [x] Build / Compilação (`npm run build`) — renderer e electron compilados com sucesso

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Abrir Configurações → Editor SQL & Formatador → "Estilo Padrão de Cópia na Grade (Ctrl+C)" | Exibe seletor pesquisável (`SearchableSelect`), toggle "Célula única sempre em texto puro" e mini-prévia monoespaçada (2×2) em tempo real | ✅ Aprovado |
| CT-02 | Alterar o formato padrão nas Configurações (ex.: JSON, Markdown, CSV, INSERT) | A mini-prévia 2×2 atualiza imediatamente usando os formatadores reais nos modos Clean e Dark | ✅ Aprovado |
| CT-03 | Selecionar múltiplas células na grade e pressionar `Ctrl+C` | Copia no formato padrão configurado e exibe toast informando o estilo aplicado | ✅ Aprovado |
| CT-04 | Selecionar múltiplas células e pressionar `Ctrl+Shift+C` | Copia em formato tabela com cabeçalho independentemente do padrão configurado | ✅ Aprovado |
| CT-05 | Com toggle de célula única em texto puro ativado e formato estruturado (ex.: JSON), copiar apenas 1 célula | Copia somente o texto puro da célula (sem chaves/array JSON) | ✅ Aprovado |
| CT-06 | No modo Padrão (`REC-046`), selecionar trecho de texto livre dentro de uma célula e pressionar `Ctrl+C` | Preserva a cópia nativa apenas do texto selecionado | ✅ Aprovado |
| CT-07 | Definir formato `Cláusula IN (...)`, selecionar múltiplas colunas e copiar | Copia cláusula `IN (...)` válida e exibe aviso discreto no toast (`múltiplas colunas agrupadas`) | ✅ Aprovado |
| CT-08 | Abrir menu de contexto na grade | Formato padrão exibe tag `Ctrl+C`; clicar na estrela ao lado de qualquer outro formato promove-o a padrão em 1 clique com feedback no toast | ✅ Aprovado |
| CT-09 | Exportar e importar backup de configurações (`REC-009`) | Formato padrão e toggle de célula única são preservados no backup e restaurados corretamente | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 31-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 9 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_057_configuracao_estilo_padrao_copia_grade.md](../../recursos_implementados/rec_057_configuracao_estilo_padrao_copia_grade.md)
- **Ideia de Origem:** [IDEIA-067: Configuração do Estilo Padrão de Cópia (`Ctrl+C`) na Grade de Resultados](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-067)
- **Requisito Funcional:** [RF-062](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
