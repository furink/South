---
tipo: especificacao
rec: REC-044
titulo: Modos de Efeito Visual do Live Diff no Auto-Refresh (Realce Fixo, Piscar Suave e Variantes)
ideia:
  - IDEIA-059
rf:
  - RF-049
status: concluido
criado: 2026-12-28
atualizado: 2026-12-28
---
# Especificação: Modos de Efeito Visual do Live Diff no Auto-Refresh (Realce Fixo, Piscar Suave e Variantes)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-059`  
> **Requisito Funcional:** `RF-049`

## Visão Geral
O recurso **Modos de Efeito Visual do Live Diff no Auto-Refresh** (`REC-044` / `RF-049`) permite escolher como células alteradas e linhas novas são realçadas na grade durante a atualização automática de consultas, além de exibir o comparativo **Antes → Depois** (com delta numérico quando aplicável) na tooltip da célula alterada.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-049 | Modos de Efeito Visual do Live Diff no Auto-Refresh (Realce Fixo, Piscar Suave e Variantes) | Alta |

## Requisitos Técnicos
- **Utilitário puro:** `src/renderer/utils/liveDiffEffect.ts` definindo `LiveDiffEffectMode` (`'solid' | 'smooth' | 'flash' | 'border' | 'off'`), rótulos, descrições e alternância cíclica.
- **Renderização guiada 100% por CSS:** atributo `data-live-diff-effect` em `.south-results-table-wrap` (`ResultsGrid.tsx`) e `@keyframes` puros em `src/renderer/styles/global.css` reaproveitando `td.is-diff-changed`, `tr.is-diff-added > td` e os tokens `--grid-diff-cell-bg`, `--grid-diff-cell-border` e `--grid-diff-row-bg`.
- **Acessibilidade:** `@media (prefers-reduced-motion: reduce)` degrada `smooth` e `flash` para `solid`.
- **Tooltip "Antes → Depois":** `resultsDiff.ts` armazena `previousValues` apenas para células alteradas e `formatDiffCellTooltip()` formata o comparativo com delta numérico (`+N` / `-N`), exibido via `data-cell-prev` na tooltip delegada já existente em `ResultsGrid.tsx`.
- **Configurações e pré-visualização:** campo `liveDiffEffectMode` em `EditorSettings` (`useSettingsStore.ts`), busca em `settingsSearch.ts`, card `editor-live-diff` em `SettingsModal.tsx` com `SearchableSelect` e mini-prévia animada 2×2 usando as classes reais no tema ativo (Clean/Dark).

## Interface / UX
- Alternância rápida em 1 clique no micro-indicador do Live Diff na barra da grade (`ResultsGrid.tsx`), sincronizada com `useSettingsStore.ts`.
- Total compatibilidade com os temas Clean e Dark, sem uso de `<select>` ou `title` nativos.

## Critérios de Aceite
- [x] Implementação de código finalizada e validada.
- [x] Validações de build, testes unitários e lint executadas com sucesso.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- Nenhuma dependência externa impeditiva.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_044_modos_de_efeito_visual_do_live_diff_no_auto_refres.md](../../recursos_implementados/rec_044_modos_de_efeito_visual_do_live_diff_no_auto_refres.md)
- **Ideia de Origem:** [IDEIA-059: Modos de Efeito Visual do Live Diff no Auto-Refresh (Realce Fixo, Piscar Suave e Variantes)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-059)
- **Requisito Funcional:** [RF-049](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
