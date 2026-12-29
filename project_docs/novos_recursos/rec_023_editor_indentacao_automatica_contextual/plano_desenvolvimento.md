---
tipo: plano
rec: REC-023
titulo: Indentação Automática Contextual no Editor SQL com Opção nas Configurações
criado: 2026-12-21
atualizado: 2026-12-21
---
# Plano de Desenvolvimento: Indentação Automática Contextual no Editor SQL com Opção nas Configurações

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Helena Spec (`AGT-003`) | ✅ | — |
| 2 | Implementação do código | Alex Builder (`AGT-001`) | ✅ | — |
| 3 | Testes e homologação | Sofia Auditore (`AGT-002`) / Usuário | 🧪 | — |

## Dependências Técnicas
- `RF-003` (Editor SQL), `REC-009` (Configurações do Sistema) e `REC-016` (Autocomplete).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Conflito com confirmação de sugestão do autocomplete | Alto | Interceptação de `Enter` posicionada após o bloco `if (isAutocompleteVisible)` |
| Perda do histórico de desfazer/refazer | Médio | Uso de `document.execCommand('insertText', ...)` quando disponível, com fallback controlado |
| Estados legados sem o campo `autoIndentContextual` | Baixo | Fallback seguro para `true` em `sanitizeSettings` |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-037` (decisões alinhadas em 21-12-2026).
- Alterações concentradas em `src/renderer/utils/sqlTools.ts`, `src/renderer/stores/useSettingsStore.ts`, `src/renderer/components/SqlEditorPane.tsx`, `src/renderer/components/SettingsModal.tsx`, `src/renderer/utils/settingsSearch.ts`, `tests/sqlTools.test.ts` e `tests/settingsStore.test.ts`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_023_editor_indentacao_automatica_contextual.md](../../recursos_implementados/rec_023_editor_indentacao_automatica_contextual.md)
- **Ideia de Origem:** [IDEIA-037: Indentação Automática Contextual no Editor SQL com Opção nas Configurações](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-037)
- **Requisito Funcional:** [RF-028](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
