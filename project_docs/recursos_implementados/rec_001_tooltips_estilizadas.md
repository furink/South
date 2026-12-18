---
tipo: implementado
rec: REC-001
titulo: Sistema Unificado de Tooltips Estilizadas (Clean/Dark)
ideia:
  - IDEIA-007
rf:
  - RF-006
inicio: 2026-12-17
conclusao: 2026-12-17
---
# Recurso Implementado: Sistema Unificado de Tooltips Estilizadas (Clean/Dark)

> **Especificação original:** `project_docs/novos_recursos/rec_001_tooltips_estilizadas/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_001_tooltips_estilizadas/testes.md`  

---

## O que foi desenvolvido
Implementação do sistema unificado de Tooltips estilizadas do South (derivado da `IDEIA-007`), substituindo integralmente todas as ocorrências do atributo HTML nativo `title="..."` em `src/renderer/` por um componente global reutilizável do Design System adaptado aos temas **Clean** e **Dark**.

## Decisões Técnicas
- **Renderização via Portal (`createPortal`):** evita recortes (`clipping`) em barras laterais, tabelas, modais e contêineres com `overflow: hidden`.
- **Posicionamento inteligente puro (`src/renderer/utils/tooltipPosition.ts`):** função `computeTooltipPosition` calcula coordenadas por `placement` (`top`, `bottom`, `left`, `right`), inverte automaticamente quando o balão ultrapassa a borda preferida da viewport e aplica *clamp* lateral/vertical.
- **Clonagem não intrusiva do elemento gatilho:** `Tooltip.tsx` utiliza `cloneElement` preservando os handlers originais (`onMouseEnter`, `onMouseLeave`, `onFocus`, `onBlur`, `onKeyDown`) e layout `flex` sem inserir wrappers adicionais no DOM.
- **Acessibilidade e Estilização:** suporte a `role="tooltip"`, `aria-describedby`, abertura por foco de teclado e fechamento por `Escape`, com visual definido exclusivamente via tokens semânticos em `tokens.css` (`--color-tooltip-bg`, `--color-tooltip-text`, `--color-tooltip-border`, `--shadow-md`, `--radius-lg`).
- **Blindagem anti-regressão:** teste automatizado em Vitest verifica todos os arquivos `.ts`/`.tsx` de `src/renderer/` e falha caso qualquer atributo JSX `title=` seja reintroduzido.

## Resultado Final
Todas as 21 ocorrências anteriores de `title=` em `src/renderer/` foram migradas para `<Tooltip>`, garantindo experiência visual consistente nos modos Clean e Dark e proteção automatizada contra regressão.

## Arquivos Principais
- `src/renderer/components/Tooltip.tsx`
- `src/renderer/utils/tooltipPosition.ts`
- `src/renderer/styles/global.css`
- `src/renderer/components/ConnectionsSidebar.tsx`
- `src/renderer/components/ObjectExplorer.tsx`
- `src/renderer/components/ObjectInspector.tsx`
- `src/renderer/components/ResultsGrid.tsx`
- `src/renderer/components/SqlEditorPane.tsx`
- `src/renderer/components/TitleBar.tsx`
- `tests/tooltip.test.ts`

## Testes
- Validação técnica (`npm run lint`, `npm run typecheck`, `npm test` e `npm run build`) aprovada sem erros.
- Homologação funcional (`CT-01` a `CT-04`) aprovada pelo usuário em 17-12-2026 ([testes.md](../novos_recursos/rec_001_tooltips_estilizadas/testes.md)).

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_001_tooltips_estilizadas/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_001_tooltips_estilizadas/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_001_tooltips_estilizadas/testes.md)
- **Ideia de Origem:** [IDEIA-007: Sistema Unificado de Tooltips Estilizadas (Clean/Dark)](../novas_ideias/registro_ideias.md#ideia-007)
- **Requisito Funcional:** [RF-006](../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
