---
tipo: testes
rec: REC-048
titulo: Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável)
ideia:
  - IDEIA-012
rf:
  - RF-053
status_homologacao: homologado
inicio_testes: 2026-12-29
conclusao_testes: 2026-12-29
atualizado: 2026-12-29
---
# Plano e Registro de Testes: Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática ESLint (`npm run lint`) — 0 erros
- [x] Suíte de Testes Unitários Vitest (`npm test`) — 50 arquivos, 462 testes aprovados (`tests/gridCalculations.test.ts` + `tests/ipcContracts.test.ts`)
- [x] Compilação React Renderer (`npm run build:renderer`)
- [x] Compilação Electron Main (`npm run build:electron`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Abrir e ocultar o painel auxiliar pelo botão de calculadora na barra da Grade de Resultados | Painel lateral acoplado abre à direita da grade exibindo abas `Cálculo \| Valor`; clicar novamente ou no `X` oculta o painel e mantém a preferência ao reabrir o app | ✅ Aprovado |
| CT-02 | Selecionar células numéricas (faixa, `Ctrl+Clique` ou coluna inteira) no modo Seleção (`+`) | Tipo detectado exibe **Numérico** e todas as 9 métricas são atualizadas em tempo real: Contagem, Distintos, Soma, Média, Mínimo, Máximo, Mediana, Moda e Nulos | ✅ Aprovado |
| CT-03 | Selecionar células de data/horário | Tipo detectado exibe **Data e hora** com Contagem, Distintos, Mínimo, Máximo, Mediana, Moda e Nulos (sem Soma/Média) | ✅ Aprovado |
| CT-04 | Selecionar células de texto e conjuntos mistos | Textos exibem métricas lexicográficas; conjuntos mistos exibem **Misto** e oferecem atalho rápido **Calcular como número** | ✅ Aprovado |
| CT-05 | Alternar modo de interpretação (`Auto \| Num \| Txt`) | Alternar para `Num` calcula numericamente ignorando valores inválidos com aviso discreto; alternar para `Txt` ordena alfabeticamente e oculta Soma/Média | ✅ Aprovado |
| CT-06 | Copiar valor de uma métrica em um clique | Valor é copiado para a área de transferência e o ícone alterna temporariamente para confirmação verde | ✅ Aprovado |
| CT-07 | Configurar métricas visíveis no popover | Desmarcar/marcar métricas oculta/exibe imediatamente; não é possível ocultar a última métrica ativa; **Padrão** restaura todas as 9 | ✅ Aprovado |
| CT-08 | Destacar como widget flutuante e testar **Sempre no topo** | Abre mini-janela leve sem moldura, redimensionável e arrastável, mantendo atualização em tempo real ao mudar seleção na grade; botão de alfinete alterna `alwaysOnTop` | ✅ Aprovado |
| CT-09 | Sincronização de tema (Clean/Dark/Dev) e retorno ao modo acoplado | Trocar o tema na janela principal atualiza imediatamente o widget flutuante; clicar em **Acoplar** fecha o widget e reabre o painel acoplado na janela principal | ✅ Aprovado |
| CT-10 | Alterar interpretação ou métricas no widget flutuante | Alterações feitas dentro do widget refletem instantaneamente no painel acoplado ao retornar | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 29-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 10 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_048_painel_calculo_widget_destacavel.md](../../recursos_implementados/rec_048_painel_calculo_widget_destacavel.md)
- **Ideia de Origem:** [IDEIA-012: Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável)](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-012)
- **Requisito Funcional:** [RF-053](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
