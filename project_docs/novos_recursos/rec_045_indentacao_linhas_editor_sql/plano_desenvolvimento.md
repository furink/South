---
tipo: plano
rec: REC-045
titulo: Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL
criado: 2026-12-29
atualizado: 2026-12-29
---
# Plano de Desenvolvimento: Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Implementação em `sqlLineActions.ts`, `SqlEditorPane.tsx` e testes unitários | Agente | ✅ | — |
| 3 | Testes e homologação | Usuário / Agente | 🔄 | — |

## Dependências Técnicas
- `src/renderer/utils/sqlIndentRainbow.ts` (`normalizeIndentRainbowStep`).
- `src/renderer/utils/sqlLineActions.ts` (`getLineBlockRange`, `detectSqlLineActionShortcut`, `applySqlLineAction`).
- `src/renderer/components/SqlEditorPane.tsx` (histórico `REC-031`, autocomplete e `refreshCaretMetrics`).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Conflito de `Tab` com o popup de autocomplete | Médio | Interceptação de `Tab` e `Shift+Tab` posicionada após o bloco `isAutocompleteVisible` |
| Variação de layout de teclado ABNT2 para `Ctrl+]`/`Ctrl+[` | Médio | Priorizar `e.key === ']'` / `'['` com fallback para `e.code === 'BracketRight'` / `'BracketLeft'` |
| Trailing whitespace em linhas vazias de blocos multi-linha | Baixo | Ignorar linhas vazias ao avançar blocos multi-linha, preservando o avanço em linha única vazia |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-060` (Lote 6 do `2026-12-28_pacote_atualizacoes_v9.md`).
- Implementação manteve reutilização direta de `sqlLineActions.ts` sem criar novos arquivos de utilitário nem novas opções de configuração.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_045_indentacao_linhas_editor_sql.md](../../recursos_implementados/rec_045_indentacao_linhas_editor_sql.md)
- **Ideia de Origem:** [IDEIA-060: Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-060)
- **Requisito Funcional:** [RF-050](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
