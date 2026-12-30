---
tipo: plano
rec: REC-051
titulo: Comparador Visual de Resultados entre Duas Abas (Diff de Dados)
criado: 2026-12-30
atualizado: 2026-12-30
---
# Plano de Desenvolvimento: Comparador Visual de Resultados entre Duas Abas (Diff de Dados)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e decisão de UX (modal amplo / overlay) | Agente | ✅ | — |
| 2 | Implementação do motor puro `resultsTabDiff.ts` e testes unitários | Agente | ✅ | — |
| 3 | Implementação de `ResultsDiffModal.tsx`, estilos e integração em `ResultsGrid.tsx` / `App.tsx` | Agente | ✅ | — |
| 4 | Validação de build, testes e lint | Agente | ✅ | — |
| 5 | Testes e homologação | Usuário / Agente | 🧪 | — |

## Arquivos Criados / Alterados
- `src/renderer/utils/resultsTabDiff.ts` (novo): motor puro de comparação, normalização, exportação CSV/Markdown e integração com formatadores de valor.
- `tests/resultsTabDiff.test.ts` (novo): testes unitários cobrindo índice, chave única, chave composta, duplicatas, tipos mistos, nulos, colunas ausentes, formatadores e exportação.
- `src/renderer/components/ResultsDiffModal.tsx` (novo): modal amplo (overlay) com seleção de abas via `SearchableSelect`, filtros rápidos, tabela lado a lado e gaveta de inspeção de campos longos/estruturados.
- `src/renderer/components/ResultsGrid.tsx`: botão de acionamento do comparador na barra de resultados.
- `src/renderer/App.tsx`: estado `isResultsDiffOpen`, lista `diffTabOptions` entre todas as abas/conexões e renderização de `<ResultsDiffModal />`.
- `src/renderer/styles/global.css`: estilos semânticos baseados exclusivamente em tokens CSS (Clean, Dark e Dev).

## Dependências Técnicas
- Reutilização de `src/renderer/utils/cellValueFormatter.ts` (`REC-049` / `IDEIA-015`).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Comparações muito grandes degradarem a responsividade da UI | Médio | Limite de segurança em memória (`2.000` linhas por aba) com indicador discreto |
| Colisão de chaves compostas com separadores literais | Baixo | Serialização JSON por segmento com separador `\u001f` |
| Divergência visual entre temas Clean/Dark/Dev | Baixo | Uso exclusivo de tokens CSS do Design System |

## Notas de Implementação
- Exibição definida como **modal amplo (overlay)**, mantendo as abas SQL e seus resultados originais intactos.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_051_comparador_resultados_abas.md](../../recursos_implementados/rec_051_comparador_resultados_abas.md)
- **Ideia de Origem:** [IDEIA-018: Comparador Visual de Resultados entre Duas Abas (Diff de Dados)](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-018)
- **Requisito Funcional:** [RF-056](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
