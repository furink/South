---
tipo: testes
rec: REC-045
titulo: Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL
ideia:
  - IDEIA-060
rf:
  - RF-050
status_homologacao: homologado
inicio_testes: 2026-12-29
conclusao_testes: 2026-12-29
atualizado: 2026-12-29
---
# Plano e Registro de Testes: Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron`)
- [x] Compilação React Renderer (`npm run build:renderer`)
- [x] Testes unitários Vitest (`npm test` — 47 arquivos, 431 testes aprovados)
- [x] Análise Estática ESLint (`npm run lint` — 0 erros)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Avançar/recuar linha única com `Ctrl+]` / `Ctrl+[` (`Cmd+]` / `Cmd+[` no macOS) a partir de qualquer coluna | Linha avança ou recua usando espaços conforme `indentRainbowStep` (`2`, `3` ou `4`) e cursor acompanha o deslocamento | ✅ Aprovado |
| CT-02 | Testar atalhos `Ctrl+]` / `Ctrl+[` em teclado ABNT2 | Funcionamento nativo via `e.key` com fallback para `e.code` (`BracketRight`/`BracketLeft`) | ✅ Aprovado |
| CT-03 | Selecionar bloco multi-linha e pressionar `Tab` (com autocomplete fechado) | Todas as linhas não vazias avançam pelo passo configurado **sem apagar o texto selecionado** | ✅ Aprovado |
| CT-04 | Pressionar `Shift+Tab` em linha única ou bloco multi-linha | Recua corretamente pelo passo configurado e não altera nada quando já está na coluna 0 | ✅ Aprovado |
| CT-05 | Avançar/recuar linha desalinhada (`isMisaligned` no *Indent-Rainbow*) | *Snap to Indent Grid* ajusta automaticamente para o múltiplo mais próximo de `indentRainbowStep` | ✅ Aprovado |
| CT-06 | Recuar linha iniciada com tabulação (`\t`) de SQL colado | Remove `1` caractere `\t` por acionamento | ✅ Aprovado |
| CT-07 | Avançar bloco multi-linha contendo linhas vazias entre cláusulas vs. linha única vazia | No bloco, linhas vazias ficam sem *trailing whitespace*; em linha única vazia, insere indentação normal | ✅ Aprovado |
| CT-08 | Posicionar cursor após apenas espaços no início da linha (sem seleção) e pressionar `Backspace` | *Smart Backspace* recua diretamente para o nível anterior de `indentRainbowStep`; com texto antes do cursor ou seleção, mantém Backspace nativo | ✅ Aprovado |
| CT-09 | Verificar autocomplete aberto e Desfazer/Refazer (`Ctrl+Z` / `Ctrl+Y`) | Com autocomplete aberto, `Tab` aceita a sugestão; ações de indentação são desfeitas/refeitas atomicamente sem entradas redundantes quando `changed: false` | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 29-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 9 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_045_indentacao_linhas_editor_sql.md](../../recursos_implementados/rec_045_indentacao_linhas_editor_sql.md)
- **Ideia de Origem:** [IDEIA-060: Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-060)
- **Requisito Funcional:** [RF-050](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
