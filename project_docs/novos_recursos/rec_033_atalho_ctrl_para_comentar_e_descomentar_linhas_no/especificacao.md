---
tipo: especificacao
rec: REC-033
titulo: Atalho Ctrl+/ para Comentar e Descomentar Linhas no Editor SQL
ideia:
  - IDEIA-049
rf:
  - RF-038
status: concluido
criado: 2026-12-28
atualizado: 2026-12-28
---
# Especificação: Atalho Ctrl+/ para Comentar e Descomentar Linhas no Editor SQL

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-049`  
> **Requisito Funcional:** `RF-038`

## Visão Geral
Permitir que o usuário alterne comentários de linha (`-- `) e comentários de bloco inline (`/* ... */`) diretamente no Editor SQL por meio de atalhos de teclado padrão de mercado, preservando a seleção atual, a hierarquia visual de indentação e a atomicidade na pilha de Desfazer/Refazer (`REC-031`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-038 | Atalho `Ctrl+/` (e `Cmd+/`) para comentar e descomentar linhas e `Ctrl+Shift+/` (e `Cmd+Shift+/`) para comentário de bloco no Editor SQL | Alta |

## Requisitos Técnicos
- **Utilitário puro (`src/renderer/utils/sqlCommentToggle.ts`):**
  - `isLineCommentShortcut(event)`: reconhece `Ctrl`/`Cmd` sem `Alt`/`Shift` combinado com `e.key === '/'`, `e.code === 'Slash'`, `e.code === 'NumpadDivide'` ou fallback ABNT2 `Ctrl+;` / `Cmd+;` (`e.key === ';'` ou `e.code === 'Semicolon'`).
  - `isBlockCommentShortcut(event)`: reconhece `Ctrl`/`Cmd` + `Shift` sem `Alt` combinado com `e.key === '/'`, `e.key === '?'`, `e.code === 'Slash'` ou `e.code === 'NumpadDivide'`.
  - `toggleSqlLineComment(sql, selectionStart, selectionEnd)`:
    - Opera sobre todas as linhas abrangidas pela seleção (quando o fim da seleção cai exatamente na coluna 0 de uma linha seguinte com `selectionEnd > selectionStart`, não inclui essa linha extra).
    - Ignora linhas puramente vazias (ou contendo apenas espaços/tabs) tanto na decisão de comentar/descomentar quanto na inserção do prefixo `-- `.
    - Se ao menos uma linha não vazia ainda não estiver comentada com `--`, insere `-- ` na **menor indentação comum** entre as linhas não vazias do bloco.
    - Se todas as linhas não vazias já estiverem comentadas com `--`, remove `-- ` (ou `--`, quando não houver espaço após os hífens) de cada linha não vazia.
    - Preserva quebras de linha (`\n` e `\r\n`) e devolve o novo intervalo de seleção ajustado para permitir alternâncias consecutivas sem perder o contexto.
  - `toggleSqlBlockComment(sql, selectionStart, selectionEnd)`:
    - Sem seleção ou com texto selecionado, alterna `/* ... */` exatamente no trecho selecionado (ou envolve/remove `/* ... */` quando já delimitado interna ou imediatamente externamente pela seleção).
    - Mantém a seleção correspondente ao trecho comentado/descomentado.
- **Integração no Editor SQL (`src/renderer/components/SqlEditorPane.tsx`):**
  - Interceptação no `handleEditorKeyDown` antes de outros gatilhos de texto, impedindo disparo do popup de autocomplete.
  - Registro como operação atômica na pilha de histórico (`kind: 'comment'`, `label: 'comentário'` em `src/renderer/utils/sqlEditorHistory.ts`).
  - Restauração síncrona/em `requestAnimationFrame` de `selectionStart`, `selectionEnd`, `cursorPos` e métricas do cursor customizado (`REC-030`).
  - Compatibilidade nativa com destaque semântico (`REC-028`) e Indent-Rainbow (`REC-029`).

## Interface / UX
- Nenhuma poluição visual adicional na toolbar.
- As linhas comentadas são estilizadas imediatamente com os tokens CSS existentes de comentário (Clean e Dark).
- Tooltips de Desfazer/Refazer exibem descrição amigável: `Desfazer comentário (Ctrl+Z)` e `Refazer comentário (Ctrl+Y)`.
- Zero exposição de detalhes técnicos internos na interface.

## Critérios de Aceite
- [ ] `Ctrl+/` / `Cmd+/` comenta e descomenta linha única (sem seleção) e blocos multi-linha (com seleção).
- [ ] Alinhamento pela menor indentação comum e omissão de linhas puramente vazias.
- [ ] `Ctrl+Shift+/` / `Cmd+Shift+/` alterna comentário de bloco `/* ... */` no trecho selecionado.
- [ ] Compatibilidade ABNT2: `e.key === '/'`, `e.code === 'Slash'`, `e.code === 'NumpadDivide'` e fallback `Ctrl+;`.
- [ ] Seleção preservada após alternância, sem abrir autocomplete e com passo atômico em `Ctrl+Z` / `Ctrl+Y`.
- [ ] Testes unitários em `tests/sqlCommentToggle.test.ts`, além de `npm run lint`, `npm test` e `npm run build` sem erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-028` (Destaque semântico de sintaxe SQL) — já implementado.
- `REC-029` (Coloração de níveis de indentação — Indent-Rainbow) — já implementado.
- `REC-031` (Histórico de edição Undo/Redo por aba) — já implementado.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_033_atalho_ctrl_para_comentar_e_descomentar_linhas_no.md](../../recursos_implementados/rec_033_atalho_ctrl_para_comentar_e_descomentar_linhas_no.md)
- **Ideia de Origem:** [IDEIA-049: Atalho Ctrl+/ para Comentar e Descomentar Linhas no Editor SQL](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-049)
- **Requisito Funcional:** [RF-038](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
