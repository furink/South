---
tipo: plano
rec: REC-058
titulo: Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais (Inline ou Modal)
criado: 2027-01-02
atualizado: 2027-01-02
---
# Plano de Desenvolvimento: Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais (Inline ou Modal)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Implementar utilitário puro `src/renderer/utils/gridMatchFilter.ts` com filtragem em memória (`activeMatchFilters`), preservação de `originalRowIndex`, escopo (`Mesma coluna` / `Qualquer coluna`), inversão (`=` / `≠`), empilhamento em funil e geração segura da cláusula `WHERE` (incluindo `IS NULL` / `IS NOT NULL` e escape de literais) | AGT-001 | ⬜ | Baixa |
| 2 | Integrar badge interativa `south-grid-match-badge`, derivação de `displayedRows` via `useMemo` sobre `activeRows`, preservação do índice `#`, barra de chips (contagem `X de Y linhas`, escopo, inversão, remoção `×`, limpeza via `Esc`, botão "Copiar como `WHERE`") e higiene de ciclo de vida (`REC-038` / `REC-042`) em `src/renderer/components/ResultsGrid.tsx` | AGT-001 | ⬜ | Média |
| 3 | Implementar modal compacto somente leitura de registros correspondentes com cópia rápida (acionado via ação secundária junto à badge/chip ou `Shift+Clique`), preservando a Grade de Resultados principal intacta ao fundo | AGT-001 | ⬜ | Baixa |
| 4 | Estilizar badge interativa, barra de chips (estados padrão e invertido), botão de cópia SQL e modal nos temas Clean e Dark exclusivamente via tokens CSS em `src/renderer/styles/tokens.css` e `src/renderer/styles/global.css` | AGT-005 / AGT-001 | ⬜ | Baixa |
| 5 | Escrever testes unitários em `tests/`, validar `npm run build`, `npm test` e `npm run lint`, e liberar recurso para `🧪 Em Testes` (`testes.md`) | AGT-002 / AGT-001 | ⬜ | Baixa |

## Dependências Técnicas
- `src/renderer/utils/gridMatchFilter.ts` (novo módulo puro)
- `src/renderer/utils/gridSelection.ts` (`normalizeMatchValue` e integração com seleção/navegação)
- `src/renderer/components/ResultsGrid.tsx`
- `src/renderer/styles/tokens.css`
- `src/renderer/styles/global.css`
- `tests/` (novos testes unitários para filtragem em memória e geração da cláusula `WHERE`)

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Desalinhamento entre índice visual filtrado e índice real nas operações de seleção, edição inline (`REC-050`) e navegação por setas (`REC-056`) | Alto | Mapear explicitamente `originalRowIndex` para exibição na coluna `#` e referências ao registro real, mantendo as coordenadas da grade coerentes com `displayedRows`. |
| Conflito da tecla `Esc` com edição inline, salto rápido (`Ctrl+G`) ou modal aberto | Médio | Respeitar ordem estrita de prioridade no `onKeyDown`: fechar modal somente leitura → cancelar edição inline → fechar campo `Ctrl+G` → limpar filtros ativos. |
| Escape incorreto de valores ou literais na cláusula `WHERE` gerada | Médio | Centralizar a serialização em função pura testada em `tests/`, duplicando aspas simples em strings, tratando `NULL` com `IS NULL` / `IS NOT NULL` e agrupando condições `Qualquer coluna` entre parênteses. |
| Perda de contexto ou permanência de filtros inválidos ao executar nova consulta ou trocar step do Modo Script (`REC-038`) | Baixo | Limpar `activeMatchFilters` na troca de identidade da consulta/step; preservar e reaplicar transparentemente quando apenas os dados forem renovados pelo Auto-Refresh (`REC-042`). |

## Notas de Implementação
- Reaproveitar integralmente `normalizeMatchValue` de `src/renderer/utils/gridSelection.ts` para garantir paridade exata entre a contagem exibida na badge do `REC-047` e os registros retidos pelo filtro.
- Manter zero idas adicionais ao banco de dados: toda filtragem opera exclusivamente sobre os dados já carregados em memória (`activeRows` / `effectiveDisplayRows`).
- Garantir ausência total de atributo nativo `title` e `<select>` nativo; utilizar apenas `Tooltip` e `SearchableSelect` do Design System.
- Coordenar a área da badge `south-grid-match-badge` com o `REC-059` (botão discreto de troca rápida de efeito visual) para evitar poluição visual na barra da grade.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_058_filtragem_rapida_badge_destaque_valores_iguais.md](../../recursos_implementados/rec_058_filtragem_rapida_badge_destaque_valores_iguais.md)
- **Ideia de Origem:** [IDEIA-065: Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais (Inline ou Modal)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-065)
- **Requisito Funcional:** [RF-063](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
