---
tipo: especificacao
rec: REC-045
titulo: Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL
ideia:
  - IDEIA-060
rf:
  - RF-050
status: concluido
criado: 2026-12-29
atualizado: 2026-12-29
---
# Especificação: Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-060`  
> **Requisito Funcional:** `RF-050`

## Visão Geral
Extensão ergonômica do Editor SQL para avançar (*indent*) e recuar (*outdent*) a indentação da linha atual ou de blocos selecionados utilizando os atalhos universais sem conflito entre sistemas operacionais (`Ctrl+]` / `Ctrl+[`, `Cmd+]` / `Cmd+[` no macOS, com fallback nativo ABNT2 via `e.code`, além de `Tab` em blocos multi-linha e `Shift+Tab` em linha única ou bloco). A unidade de indentação segue sempre `editor.indentRainbowStep` (`2`, `3` ou `4` espaços), com alinhamento automático à grade (*Snap to Indent Grid*), preservação de linhas vazias em blocos multi-linha e **Smart Backspace** na área de indentação.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-050 | Avançar e recuar indentação de linha ou bloco no Editor SQL (`Ctrl+]`/`Ctrl+[` com suporte ABNT2, `Tab` em bloco multi-linha e `Shift+Tab`), usando espaços conforme `indentRainbowStep`, *Snap to Indent Grid*, preservação de linhas vazias em bloco, remoção de `\t` inicial ao recuar e *Smart Backspace* na área de indentação | Alta |

## Requisitos Técnicos
- Estender `src/renderer/utils/sqlLineActions.ts` com as ações `indent_line` e `outdent_line` em `applySqlLineAction(..., { indentStep })`, reaproveitando `getLineBlockRange()`, preservação de `\r\n`/`\n` e reposicionamento de `selectionStart`/`selectionEnd`.
- Reaproveitar `normalizeIndentRainbowStep` de `src/renderer/utils/sqlIndentRainbow.ts` para normalizar `editor.indentRainbowStep` (`2`, `3` ou `4` espaços).
- Detectar `Ctrl+]`/`Ctrl+[` (`Cmd+]`/`Cmd+[`) priorizando `e.key === ']'` / `e.key === '['` com fallback para `e.code === 'BracketRight'` / `'BracketLeft'` (compatibilidade ABNT2).
- Adicionar a função pura `computeSmartIndentBackspace` em `src/renderer/utils/sqlLineActions.ts` para recuar diretamente ao múltiplo anterior de `indentRainbowStep` quando houver apenas espaços antes do cursor na linha (sem seleção).
- Integrar em `src/renderer/components/SqlEditorPane.tsx` substituindo o `Tab` hardcoded de 2 espaços pelo fluxo unificado (`kind: 'indent'`, histórico atômico `REC-031`), sem sobrescrever seleções multi-linha e sem empilhar entradas redundantes quando `changed: false`.

## Interface / UX
- Sem alteração visual de layout ou novos componentes nativos.
- Comportamento alinhado à régua visual do *Indent-Rainbow* (`REC-029`) nos modos Clean e Dark.
- Feedback instantâneo de cursor/seleção e atualização de métricas do caret (`refreshCaretMetrics`).

## Critérios de Aceite
- [x] `indent_line`, `outdent_line` e `computeSmartIndentBackspace` implementados em `src/renderer/utils/sqlLineActions.ts`.
- [x] Atalhos `Ctrl+]`/`Ctrl+[` (com fallback ABNT2), `Tab` em bloco multi-linha e `Shift+Tab` integrados em `src/renderer/components/SqlEditorPane.tsx`.
- [x] *Snap to Indent Grid*, preservação de linhas vazias em bloco, recuo de `\t` inicial e *Smart Backspace* cobertos por testes unitários em `tests/sqlLineActions.test.ts`.
- [x] Validações de build, testes e lint confirmadas sem erros.
- [x] Homologação aprovada pelo usuário.

## Dependências
- `REC-029` (*Indent-Rainbow* — `normalizeIndentRainbowStep` e configuração `editor.indentRainbowStep`).
- `REC-031` (Histórico atômico de Desfazer/Refazer).
- `REC-039` (`src/renderer/utils/sqlLineActions.ts` — utilitário base de ações de linha).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_045_indentacao_linhas_editor_sql.md](../../recursos_implementados/rec_045_indentacao_linhas_editor_sql.md)
- **Ideia de Origem:** [IDEIA-060: Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-060)
- **Requisito Funcional:** [RF-050](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
