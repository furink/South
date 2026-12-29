---
tipo: testes
rec: REC-021
titulo: Adaptação da Caixa de Palavras-Chave no Autocomplete ao Padrão de Formatação SQL (Modo South)
ideia:
  - IDEIA-034
rf:
  - RF-026
status_homologacao: homologado
inicio_testes: 2026-12-21
conclusao_testes: 2026-12-21
atualizado: 2026-12-21
---
# Plano e Registro de Testes: Adaptação da Caixa de Palavras-Chave no Autocomplete ao Padrão de Formatação SQL (Modo South)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática / Lint (`npm run lint`) — 0 erros
- [x] Verificação de Tipos (`npm run typecheck`) — 0 erros
- [x] Suíte de Testes Unitários (`npm test` — Vitest: 30 arquivos, 209 testes aprovados)
- [x] Compilação Completa (`npm run build` — `build:renderer` + `build:electron`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Selecionar o modo **South** no seletor rápido da barra do Editor SQL e digitar `sel` ou `wh` | Sugestões de palavras-chave exibidas e inseridas em caixa baixa (`select`, `where`) | ✅ Aprovado |
| CT-02 | No modo **South**, abrir sugestões de funções SQL (ex.: `co`, `ca`) em uma consulta `select ` | Funções nativas exibidas e inseridas em minúsculas (`count`, `coalesce`, `cast`) | ✅ Aprovado |
| CT-03 | No modo **South**, digitar manualmente em caixa alta (ex.: `SEL`) | Palavras-chave ainda são exibidas e inseridas em minúsculas (`select`), sem exceção por digitação manual em caixa alta | ✅ Aprovado |
| CT-04 | Trocar o seletor rápido de **South** para **Clássico** (e vice-versa) na mesma aba sem reiniciar | Mudança refletida imediatamente na próxima abertura/atualização do menu de sugestões (`SELECT` / `COUNT` no Clássico) | ✅ Aprovado |
| CT-05 | Verificar identificadores de banco (ex.: coluna `CodigoCliente`, tabela `PedidosVenda`) em ambos os modos | Grafia original dos identificadores preservada intacta em ambos os padrões | ✅ Aprovado |
| CT-06 | Validar busca *case-insensitive* (digitar `sel` no Clássico e `SEL` no South) | Correspondências encontradas corretamente em ambos os sentidos | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 21-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 6 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_021_autocomplete_caixa_palavras_chave_south.md](../../recursos_implementados/rec_021_autocomplete_caixa_palavras_chave_south.md)
- **Ideia de Origem:** [IDEIA-034: Adaptação da Caixa de Palavras-Chave no Autocomplete ao Padrão de Formatação SQL (Modo South)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-034)
- **Requisito Funcional:** [RF-026](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
