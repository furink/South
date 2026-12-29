---
tipo: testes
rec: REC-038
titulo: Execução Sequencial de Instruções (Modo Script no Editor SQL)
ideia:
  - IDEIA-051
rf:
  - RF-043
status_homologacao: homologado
inicio_testes: 2026-12-28
conclusao_testes: 2026-12-28
atualizado: 2026-12-28
---
# Plano e Registro de Testes: Execução Sequencial de Instruções (Modo Script no Editor SQL)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron`)
- [x] Compilação React Renderer (`npm run build:renderer`)
- [x] Análise Estática ESLint (`npm run lint`) — 0 erros
- [x] Suíte de Testes Unitários (`npm test` / Vitest) — 43 arquivos, 385 testes aprovados (incluindo `tests/scriptExecution.test.ts` com 12 testes)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Script com múltiplas instruções (`Ctrl+Shift+Enter` ou botão split **Executar Script Completo**) | Todas as etapas executam em sequência, com destaque de linha no gutter durante a execução e resumo clicável exibindo status, contagem e tempo de cada etapa | ✅ Aprovado |
| CT-02 | Execução apenas da instrução sob o cursor (`Ctrl+Enter` sem seleção) | Apenas a instrução onde o cursor está posicionado é executada; demais instruções do script permanecem intactas | ✅ Aprovado |
| CT-03 | Alternância entre resultados no resumo do script | Clicar em uma etapa com `SELECT` atualiza a grade tabular abaixo para exibir o resultado daquela etapa específica | ✅ Aprovado |
| CT-04 | Erro no meio do script (padrão interromper vs. **Continuar ao encontrar erro**) | No padrão, interrompe na falha, marca etapas seguintes como ignoradas, destaca a linha com erro no editor, permite saltar para a linha e exibe o botão **Retomar da etapa N**; com **Continuar ao encontrar erro**, executa as demais etapas | ✅ Aprovado |
| CT-05 | **Executar a partir do Cursor** pelo menu split | Inicia na instrução onde o cursor está posicionado e executa sequencialmente até o final do script | ✅ Aprovado |
| CT-06 | Propagação automática de `USE <banco>` entre etapas (MySQL/MSSQL) | Após executar `USE <banco>` em uma etapa, as instruções seguintes rodam contra a base selecionada e o seletor da aba reflete a base ativa | ✅ Aprovado |
| CT-07 | Modo **Tudo-ou-Nada (Transação Automática)** e **Prévia Segura (Dry-Run)** | No Tudo-ou-Nada, falha reverte automaticamente todas as alterações anteriores; no Dry-Run, a transação permanece aberta com botões **Confirmar Transação** e **Reverter Prévia** | ✅ Aprovado |
| CT-08 | Proteção contra comandos destrutivos em produção (`REC-015`) e paridade Clean/Dark | Script com `DROP`/`TRUNCATE`/`DELETE` sem `WHERE` em produção exige confirmação única antes da execução; menu split, destaque de linha e resumo respeitam os temas Clean e Dark sem texto técnico exposto | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 28-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 8 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_038_execucao_sequencial_de_instrucoes_modo_script_no_e.md](../../recursos_implementados/rec_038_execucao_sequencial_de_instrucoes_modo_script_no_e.md)
- **Ideia de Origem:** [IDEIA-051: Execução Sequencial de Instruções (Modo Script no Editor SQL)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-051)
- **Requisito Funcional:** [RF-043](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
