---
tipo: especificacao
rec: REC-051
titulo: Comparador Visual de Resultados entre Duas Abas (Diff de Dados)
ideia:
  - IDEIA-018
rf:
  - RF-056
status: concluido
criado: 2026-12-30
atualizado: 2026-12-30
---
# Especificação: Comparador Visual de Resultados entre Duas Abas (Diff de Dados)

> **Esforço do Agente:** 🧠 High  
> **Ideia de Origem:** `IDEIA-018`  
> **Requisito Funcional:** `RF-056`

## Visão Geral
Permite comparar lado a lado os resultados tabulares de duas abas SQL abertas no South (inclusive de conexões ou bases de dados distintas), destacando linhas iguais, modificadas, adicionadas e removidas, além de divergências célula a célula e diferenças estruturais de colunas — tudo em memória, sem alterar ou interferir nas abas SQL originais.

## Decisão de Arquitetura / UX
- **Exibição em Modal amplo (overlay):** o comparador é aberto sobreposto ao workspace por meio do botão **Comparar resultados com outra aba** na barra da Grade de Resultados (`ResultsGrid.tsx`), preservando intacto o layout e o estado das abas SQL.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-056 | Comparador Visual de Resultados entre Duas Abas (Diff de Dados) com pareamento por índice ou chave única/composta, filtro *Somente diferenças*, exportação de resumo e inspeção detalhada de valores longos/estruturados | Média |

## Requisitos Técnicos
- **Motor puro em memória (`src/renderer/utils/resultsTabDiff.ts`):**
  - Pareamento por índice de linha (padrão) ou por uma ou mais colunas-chave comuns (`id`, `protocolo`, chaves compostas), com tratamento seguro de chaves duplicadas e separador sem colisão (`\u001f`).
  - Classificação de linhas (`same`, `modified`, `added`, `removed`) e células (`equal`, `modified`, `missing_left`, `missing_right`).
  - Tratamento de tipos variados (`null`/`undefined`, `number`, `bigint`, `boolean`, `string`, `Date`, `Uint8Array`, objetos e arrays com canonicalização de chaves) e opção *Ignorar tipo*.
  - Identificação de colunas exclusivas de cada lado (`onlyLeftColumns`, `onlyRightColumns`) e opção *Apenas colunas comuns*.
  - Limite de segurança em memória (`DEFAULT_TAB_DIFF_MAX_ROWS = 2000` linhas por lado) com indicador discreto de truncamento.
  - Exportação de resumo em Markdown e CSV (`buildDiffSummaryMarkdown`, `buildDiffSummaryCsv`).
  - Reaproveitamento dos formatadores do Painel de Valor (`src/renderer/utils/cellValueFormatter.ts` — `REC-049`) para inspeção detalhada de campos longos ou estruturados (`JSON`, `XML`, `HTML`, `Binário`).
- **Interface (`src/renderer/components/ResultsDiffModal.tsx`):**
  - Modal amplo (`createPortal`) com atalho `Esc` para fechar (primeiro a gaveta de inspeção, depois o modal).
  - Seleção de **Aba base (A)** e **Aba comparada (B)** via `SearchableSelect` (exibindo nome da aba, conexão, base e quantidade de linhas) e botão para inverter lados (`A ↔ B`).
  - Controle segmentado de pareamento (`Por índice` | `Por chave`) com chips interativos para seleção de colunas-chave comuns.
  - Filtros rápidos: *Somente diferenças*, *Ignorar tipo* e *Apenas colunas comuns* (exibido quando há diferença de colunas).
  - Tabela lado a lado com colunas fixas (*sticky*), badges semânticos e células divergentes divididas (`A` / `B`).
  - Gaveta inferior de inspeção lado a lado ao clicar em células modificadas ou valores longos/estruturados.
  - Todos os elementos interativos utilizam `Tooltip` e `SearchableSelect` oficiais do Design System (zero `title` ou `<select>` nativos) e tokens CSS exclusivos (Clean, Dark e Dev).

## Interface / UX
- Linguagem corporativa clara e sem vazamento de detalhes técnicos.
- Adaptado integralmente aos modos Clean, Dark e Dev via tokens CSS em `src/renderer/styles/global.css`.
- Estados vazios claros quando há menos de duas abas com resultados ou quando não há divergências.

## Critérios de Aceite
- [x] Motor puro `resultsTabDiff.ts` implementado e coberto por testes unitários (`tests/resultsTabDiff.test.ts`).
- [x] Componente `ResultsDiffModal.tsx` integrado à barra da Grade de Resultados e ao `App.tsx`.
- [x] Validações de build, testes e lint executadas com sucesso.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- Reutiliza `src/renderer/utils/cellValueFormatter.ts` (`REC-049` / `IDEIA-015`).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_051_comparador_resultados_abas.md](../../recursos_implementados/rec_051_comparador_resultados_abas.md)
- **Ideia de Origem:** [IDEIA-018: Comparador Visual de Resultados entre Duas Abas (Diff de Dados)](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-018)
- **Requisito Funcional:** [RF-056](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
