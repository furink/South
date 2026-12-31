---
tipo: implementado
rec: REC-045
titulo: Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL
ideia:
  - IDEIA-060
rf:
  - RF-050
inicio: 2026-12-29
conclusao: 2026-12-29
---
# Recurso Implementado: Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL

> **Especificação original:** `project_docs/novos_recursos/rec_045_indentacao_linhas_editor_sql/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_045_indentacao_linhas_editor_sql/testes.md`  

---

## O que foi desenvolvido
- Extensão de `src/renderer/utils/sqlLineActions.ts` com as ações `indent_line` e `outdent_line` em `applySqlLineAction(..., { indentStep })`, usando sempre espaços conforme `editor.indentRainbowStep` (`2`, `3` ou `4`).
- Atalhos universais com compatibilidade nativa ABNT2: `Ctrl+]` / `Ctrl+[` (`Cmd+]` / `Cmd+[` no macOS) priorizando `e.key` com fallback para `e.code` (`BracketRight`/`BracketLeft`), além de `Tab` em bloco multi-linha (com autocomplete fechado) e `Shift+Tab` em linha única ou bloco.
- *Snap to Indent Grid*: ao avançar ou recuar linhas desalinhadas (*Indent-Rainbow* `REC-029`), o recuo/avanço ajusta automaticamente para o múltiplo mais próximo de `indentRainbowStep`; ao recuar, também remove `1` caractere `\t` quando a linha inicia com tabulação.
- Preservação de linhas vazias em blocos multi-linha (sem *trailing whitespace*), mantendo o avanço normal quando o cursor está em uma única linha vazia.
- *Smart Backspace* na área de indentação via função pura `computeSmartIndentBackspace`: quando não há seleção e existem apenas espaços antes do cursor na linha, `Backspace` recua diretamente para o nível anterior de `indentRainbowStep`.

## Decisões Técnicas
- Reaproveitamento direto de `getLineBlockRange()`, preservação de `\r\n`/`\n` e reposicionamento de `selectionStart`/`selectionEnd` em `src/renderer/utils/sqlLineActions.ts`, sem criar novos utilitários nem opções extras de configuração.
- Reutilização de `normalizeIndentRainbowStep` de `src/renderer/utils/sqlIndentRainbow.ts`.
- Substituição do `Tab` hardcoded de 2 espaços em `src/renderer/components/SqlEditorPane.tsx` pelo fluxo unificado (`kind: 'indent'`, histórico atômico `REC-031`), posicionado após o tratamento de autocomplete e sem empilhar entradas no histórico quando `changed: false`.

## Resultado Final
Recurso totalmente funcional, integrado ao Editor SQL e homologado pelo usuário via Prancheta QA em **29-12-2026**.

## Arquivos Principais
- `src/renderer/utils/sqlLineActions.ts`
- `src/renderer/components/SqlEditorPane.tsx`
- `tests/sqlLineActions.test.ts`

## Testes
- Build (`npm run build`), linter (`npm run lint` — 0 erros) e suíte unitária (`npm test` — 47 arquivos, 431 testes aprovados, incluindo 23 em `tests/sqlLineActions.test.ts`).
- Homologação formalizada em `testes.md` em **29-12-2026**.

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_045_indentacao_linhas_editor_sql/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_045_indentacao_linhas_editor_sql/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_045_indentacao_linhas_editor_sql/testes.md)
- **Ideia de Origem:** [IDEIA-060: Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL](../novas_ideias/arquivo/ideias_051_a_075.md#ideia-060)
- **Requisito Funcional:** [RF-050](../especificacao_geral_sistema.md#6-requisitos-funcionais)
