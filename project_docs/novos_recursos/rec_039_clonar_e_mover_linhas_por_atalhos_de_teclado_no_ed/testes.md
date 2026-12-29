---
tipo: testes
rec: REC-039
titulo: Clonar e Mover Linhas por Atalhos de Teclado no Editor SQL
ideia:
  - IDEIA-054
rf:
  - RF-044
status_homologacao: homologado
inicio_testes: 2026-12-28
conclusao_testes: 2026-12-28
atualizado: 2026-12-28
---
# Plano e Registro de Testes: Clonar e Mover Linhas por Atalhos de Teclado no Editor SQL

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron`)
- [x] Compilação React Renderer (`npm run build:renderer`)
- [x] Análise Estática ESLint (`npm run lint`)
- [x] Testes de Interface E2E Playwright (`npm run test:e2e`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Clonar linha atual para baixo com `Ctrl+Alt+↓` (ou `Shift+Alt+↓`) | A linha sob o cursor é duplicada imediatamente abaixo, mantendo a coluna do cursor na nova linha | ✅ Aprovado |
| CT-02 | Clonar linha atual ou bloco selecionado para cima com `Ctrl+Alt+↑` (ou `Shift+Alt+↑`) | A linha ou bloco é duplicado imediatamente acima, preservando a seleção multi-linha e as quebras de linha (`\r\n`/`\n`) | ✅ Aprovado |
| CT-03 | Mover linha ou bloco selecionado para cima/baixo com `Alt+↑` e `Alt+↓` (`Option` no macOS) | A linha ou bloco troca de posição com a linha adjacente sem perder cursor/seleção; no topo ou fim do editor não ocorre alteração | ✅ Aprovado |
| CT-04 | Excluir linha atual ou bloco selecionado com `Ctrl+D` (`Cmd+D` no macOS) | As linhas abrangidas são removidas sem deixar linha em branco sobrando e o cursor permanece na coluna equivalente da linha seguinte | ✅ Aprovado |
| CT-05 | Desfazer (`Ctrl+Z`) e Refazer (`Ctrl+Y`) após clonar, mover ou excluir linhas | Cada atalho gera uma entrada atômica no histórico, permitindo reverter e reaplicar em um único passo | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 28-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 5 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_039_clonar_e_mover_linhas_por_atalhos_de_teclado_no_ed.md](../../recursos_implementados/rec_039_clonar_e_mover_linhas_por_atalhos_de_teclado_no_ed.md)
- **Ideia de Origem:** [IDEIA-054: Clonar e Mover Linhas por Atalhos de Teclado no Editor SQL](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-054)
- **Requisito Funcional:** [RF-044: Clonar e Mover Linhas por Atalhos de Teclado no Editor SQL](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
