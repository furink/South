---
tipo: implementado
rec: REC-046
titulo: Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção)
ideia:
  - IDEIA-013
rf:
  - RF-051
inicio: 2026-12-29
conclusao: 2026-12-29
---
# Recurso Implementado: Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção)

> **Especificação original:** `project_docs/novos_recursos/rec_046_modos_cursor_grade_resultados/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_046_modos_cursor_grade_resultados/testes.md`  

---

## O que foi desenvolvido
- Controle segmentado compacto `[Padrão | Pan | Seleção]` na barra superior da Grade de Resultados, com ícones e tooltips estilizadas (`Tooltip.tsx`) e persistência do último modo selecionado em `localStorage`.
- **Modo Padrão:** preserva seleção livre de texto dentro das células e cópia nativa, capturando `window.getSelection()` quando o usuário aciona o menu de contexto.
- **Modo Pan (`grab` / `grabbing`):** rolagem fluida horizontal e vertical por arraste direto sobre a grade, além de **Pan temporário** ao segurar `Espaço` ou arrastar com o botão do meio do mouse nos outros modos.
- **Modo Seleção (`crosshair`):** seleção de célula única, faixa contígua (arraste ou `Shift+Clique`), seleção alternada (`Ctrl+Clique`) e seleção de coluna inteira ao clicar no cabeçalho.
- **Cópia Inteligente:** menu de contexto estilizado com **Copiar como Tabela** (`Ctrl+C`, sem cabeçalho), **Tabela com cabeçalho**, `IN (...)`, `CSV`, `JSON`, `Tabela Markdown` e `INSERT`.

## Decisões Técnicas
- Lógica pura desacoplada em `src/renderer/utils/gridSelection.ts` e `src/renderer/utils/gridCopy.ts`, facilitando cobertura unitária com Vitest e reuso pelo Painel de Cálculo (`IDEIA-012`).
- Cópia como tabela grava payload duplo via `ClipboardItem` (`text/html` com `<table border="1" style="border-collapse:collapse;">` + fallback `text/plain` TSV), garantindo colagem formatada em Microsoft Teams, Excel, Word e afins.
- No modo **Seleção**, `Ctrl+C` de célula única copia o valor puro sem cabeçalho e múltiplas células copiam como tabela formatada sem cabeçalho.
- Preservação de foco e seleção nativa com `onMouseDown={(e) => e.preventDefault()}` no portal do menu de contexto e restauração de foco em `resultsPaneRef`.

## Resultado Final
Recurso homologado em 29-12-2026 e totalmente integrado ao sistema nos temas Clean e Dark, sem atributos `title` nativos e sem elementos `<select>` nativos.

## Arquivos Principais
- `src/renderer/utils/gridSelection.ts`
- `src/renderer/utils/gridCopy.ts`
- `src/renderer/components/ResultsGrid.tsx`
- `src/renderer/styles/tokens.css`
- `src/renderer/styles/global.css`
- `tests/gridSelection.test.ts`
- `tests/gridCopy.test.ts`

## Testes
- Validações automatizadas aprovadas (`npm run lint`, `npm test` com 49 arquivos / 450 testes e `npm run build`).
- Ajuste durante homologação registrado em `testes.md`: correção de perda de foco após menu de contexto e inclusão de cópia como tabela HTML (com e sem cabeçalho).
- Homologação explícita aprovada pelo usuário em **29-12-2026**.

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_046_modos_cursor_grade_resultados/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_046_modos_cursor_grade_resultados/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_046_modos_cursor_grade_resultados/testes.md)
- **Ideia de Origem:** [IDEIA-013: Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção)](../novas_ideias/arquivo/ideias_001_a_025.md#ideia-013)
- **Requisito Funcional:** [RF-051](../especificacao_geral_sistema.md#6-requisitos-funcionais)
