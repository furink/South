---
tipo: plano
rec: REC-021
titulo: Adaptação da Caixa de Palavras-Chave no Autocomplete ao Padrão de Formatação SQL (Modo South)
criado: 2026-12-21
atualizado: 2026-12-21
---
# Plano de Desenvolvimento: Adaptação da Caixa de Palavras-Chave no Autocomplete ao Padrão de Formatação SQL (Modo South)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Helena Spec (`AGT-003`) | ✅ | — |
| 2 | Implementação do código | Alex Builder (`AGT-001`) | ✅ | — |
| 3 | Testes e homologação | Sofia Auditore (`AGT-002`) / Usuário | 🧪 | — |

## Dependências Técnicas
- `REC-016` e `REC-017` (motor de autocomplete e presets do formatador SQL).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Dessincronização ao trocar o seletor rápido de formatação | Médio | Derivação reativa de `keywordCase` via `resolveSqlFormatterOptions(formatterStyle)` no `useMemo` |
| Alteração indevida de caixa em nomes de tabelas/colunas | Alto | Regra aplicada exclusivamente em `makeKeywords` e `makeFunctions` |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-034` (decisões alinhadas em 21-12-2026).
- Alterações concentradas em `src/renderer/utils/sqlAutocomplete.ts`, `src/renderer/components/SqlEditorPane.tsx` e `tests/sqlAutocomplete.test.ts`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_021_autocomplete_caixa_palavras_chave_south.md](../../recursos_implementados/rec_021_autocomplete_caixa_palavras_chave_south.md)
- **Ideia de Origem:** [IDEIA-034: Adaptação da Caixa de Palavras-Chave no Autocomplete ao Padrão de Formatação SQL (Modo South)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-034)
- **Requisito Funcional:** [RF-026](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
