---
tipo: testes
rec: REC-033
titulo: Atalho Ctrl+/ para Comentar e Descomentar Linhas no Editor SQL
ideia:
  - IDEIA-049
rf:
  - RF-038
status_homologacao: homologado
inicio_testes: 2026-12-28
conclusao_testes: 2026-12-28
atualizado: 2026-12-28
---
# Plano e Registro de Testes: Atalho Ctrl+/ para Comentar e Descomentar Linhas no Editor SQL

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron`)
- [x] Compilação React Renderer (`npm run build:renderer`)
- [x] Análise Estática ESLint (`npm run lint` — 0 erros)
- [x] Testes Unitários Vitest (`npm test` — 40 arquivos, 341 testes passando; incluindo 14 cenários em `tests/sqlCommentToggle.test.ts`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Linha única sem seleção (`Ctrl+/` ou `Cmd+/`) | Comenta a linha atual com `-- ` preservando posição do cursor; pressionar novamente remove o prefixo `-- ` | ✅ Aprovado |
| CT-02 | Bloco multi-linha selecionado (`Ctrl+/`) | Comenta todas as linhas não vazias alinhando `-- ` à menor indentação comum e pula linhas vazias; segunda execução descomenta | ✅ Aprovado |
| CT-03 | Bloco com mistura de linhas comentadas e não comentadas | Primeira execução comenta todas as linhas não vazias; segunda execução descomenta todas | ✅ Aprovado |
| CT-04 | Compatibilidade ABNT2 (`NumpadDivide` e fallback `Ctrl+;`) | Pressionar `Ctrl+/` (teclado principal ou numérico) ou `Ctrl+;` alterna o comentário normalmente | ✅ Aprovado |
| CT-05 | Comentário de bloco inline (`Ctrl+Shift+/` ou `Cmd+Shift+/`) | Envolve o trecho selecionado com `/* ... */` (ou insere `/*  */` sem seleção); repetir remove o comentário preservando o texto | ✅ Aprovado |
| CT-06 | Preservação de seleção, destaque e Undo/Redo | Seleção permanece intacta, autocomplete não abre, linhas comentadas recebem cor de comentário (Clean e Dark) e `Ctrl+Z` / `Ctrl+Y` desfazem/refazem em um único passo ("comentário") | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 28-12-2026 | Ajuste detectado em teste unitário: seleção iniciada na coluna 0 perdia o prefixo `-- ` ao comentar | Corrigido deslocamento de `nextStart` quando há seleção em `src/renderer/utils/sqlCommentToggle.ts` | ✅ Resolvido |
| 28-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 6 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_033_atalho_ctrl_para_comentar_e_descomentar_linhas_no.md](../../recursos_implementados/rec_033_atalho_ctrl_para_comentar_e_descomentar_linhas_no.md)
- **Ideia de Origem:** [IDEIA-049: Atalho Ctrl+/ para Comentar e Descomentar Linhas no Editor SQL](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-049)
- **Requisito Funcional:** [RF-038](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
