---
tipo: plano
rec: REC-022
titulo: Busca Parcial e Difusa (Fuzzy Matching) nas Sugestões do Autocomplete SQL
criado: 2026-12-21
atualizado: 2026-12-21
---
# Plano de Desenvolvimento: Busca Parcial e Difusa (Fuzzy Matching) nas Sugestões do Autocomplete SQL

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Helena Spec (`AGT-003`) | ✅ | — |
| 2 | Implementação do código | Alex Builder (`AGT-001`) | ✅ | — |
| 3 | Testes e homologação | Sofia Auditore (`AGT-002`) / Usuário | 🧪 | — |

## Dependências Técnicas
- `REC-016` (motor de autocomplete contextual) e tokens CSS do Design System.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Ruído em sugestões com palavras-chave curtas | Médio | Aplicação de `strictMatchScore` (apenas níveis 0–3) para `keyword` e `function` |
| Subsequência difusa pouco intuitiva (ex.: `cd` em `zc3_acomde`) | Médio | Programação dinâmica minimizando distância entre caracteres casados |
| Contraste baixo no destaque visual | Baixo | Uso exclusivo de `--color-brand` e `--color-active-text` adaptados aos temas Clean e Dark |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-036` (decisões alinhadas em 21-12-2026).
- Alterações concentradas em `src/renderer/utils/sqlAutocomplete.ts`, `src/renderer/utils/sqlTools.ts`, `src/renderer/components/SqlEditorPane.tsx`, `src/renderer/styles/global.css` e `tests/sqlAutocomplete.test.ts`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_022_autocomplete_fuzzy_matching.md](../../recursos_implementados/rec_022_autocomplete_fuzzy_matching.md)
- **Ideia de Origem:** [IDEIA-036: Busca Parcial e Difusa (Fuzzy Matching) nas Sugestões do Autocomplete SQL](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-036)
- **Requisito Funcional:** [RF-027](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
