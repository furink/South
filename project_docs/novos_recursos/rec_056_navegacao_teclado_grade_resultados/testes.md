---
tipo: testes
rec: REC-056
titulo: Navegação nas Células da Grade de Resultados pelas Setas do Teclado
ideia:
  - IDEIA-064
rf:
  - RF-061
status_homologacao: homologado
inicio_testes: 2026-12-31
conclusao_testes: 2026-12-31
atualizado: 2026-12-31
---
# Plano e Registro de Testes: Navegação nas Células da Grade de Resultados pelas Setas do Teclado

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática / Lint (`npm run lint`) — 0 erros
- [x] Suíte de Testes (`npm test`) — 61 arquivos, 594 testes aprovados (incluindo novos casos em `tests/gridSelection.test.ts`)
- [x] Build / Compilação (`npm run build`) — renderer e electron compilados com sucesso

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Clicar em uma célula da Grade de Resultados e pressionar `↑`, `↓`, `←`, `→` | A célula ativa se desloca respeitando os limites da grade e permanece visível sem ficar atrás do cabeçalho fixo ou coluna `#` | ✅ Aprovado |
| CT-02 | Pressionar `Shift+Setas` a partir de uma célula | A seleção retangular se expande a partir da âncora e atualiza o badge de seleção e o Painel de Cálculo (`REC-048`) | ✅ Aprovado |
| CT-03 | Pressionar `Shift+Espaço` e `Ctrl+Espaço` | `Shift+Espaço` seleciona a linha inteira e `Ctrl+Espaço` seleciona a coluna inteira, sem ativar o modo Pan (`Espaço` isolado continua ativando Pan temporário) | ✅ Aprovado |
| CT-04 | Pressionar `Home`, `End`, `Ctrl+Home`, `Ctrl+End`, `Ctrl+Setas`, `PageUp` e `PageDown` | Saltam corretamente para início/fim da linha, início/fim da grade, extremos na direção escolhida e página visível | ✅ Aprovado |
| CT-05 | Pressionar `Tab` na última coluna, `Shift+Tab` na primeira coluna e `Enter` | `Tab`/`Shift+Tab` quebram para a linha seguinte/anterior; `Enter` desce uma linha (`F2` e duplo clique continuam abrindo a edição inline `REC-050`) | ✅ Aprovado |
| CT-06 | Observar o rodapé da grade ao navegar | Exibe coordenada discreta no formato `L12 • Col 4/18 (status)` atualizada em tempo real | ✅ Aprovado |
| CT-07 | Pressionar `Ctrl+G` com foco na grade | Abre mini-campo flutuante no topo aceitando número de linha ou parte do nome da coluna; `Enter` salta à célula e `Esc` fecha | ✅ Aprovado |
| CT-08 | Selecionar um valor repetido (`REC-047`) e pressionar `F3` / `Shift+F3` | Salta circularmente para a próxima/anterior ocorrência do mesmo valor normalizado na grade | ✅ Aprovado |
| CT-09 | Verificar modos Clean e Dark | Contorno de foco, rodapé de coordenada e mini-campo `Ctrl+G` legíveis e estilizados com tokens CSS | ✅ Aprovado |
| CT-10 | Digitar no Editor SQL ou em campos de entrada | Setas e atalhos da grade não interferem no editor nem em inputs | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 31-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 10 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_056_navegacao_teclado_grade_resultados.md](../../recursos_implementados/rec_056_navegacao_teclado_grade_resultados.md)
- **Ideia de Origem:** [IDEIA-064: Navegação nas Células da Grade de Resultados pelas Setas do Teclado](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-064)
- **Requisito Funcional:** [RF-061](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
