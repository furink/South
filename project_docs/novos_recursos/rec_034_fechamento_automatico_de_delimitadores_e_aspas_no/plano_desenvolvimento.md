---
tipo: plano
rec: REC-034
titulo: Fechamento Automático de Delimitadores e Aspas no Editor SQL (Auto-Close)
criado: 2026-12-28
atualizado: 2026-12-28
---
# Plano de Desenvolvimento: Fechamento Automático de Delimitadores e Aspas no Editor SQL (Auto-Close)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | AGT-001 | ✅ | — |
| 2 | Implementar utilitário puro `sqlAutoClose.ts` | AGT-001 | ✅ | — |
| 3 | Adicionar preferência `autoCloseEnabled` em `useSettingsStore.ts`, `SettingsModal.tsx` e `settingsSearch.ts` | AGT-001 | ✅ | — |
| 4 | Integrar motor Auto-Close em `SqlEditorPane.tsx` com Undo/Redo atômico | AGT-001 | ✅ | — |
| 5 | Adicionar testes unitários em `tests/sqlAutoClose.test.ts` | AGT-001 | ✅ | — |
| 6 | Validar `lint`, `test` e `build` e mover para `🧪 Em Testes` | AGT-001 | ✅ | — |
| 7 | Homologação pelo usuário | Usuário | 🔄 | — |

## Dependências Técnicas
- `src/renderer/utils/sqlTools.ts` (`computeEnterIndent`, `SqlFormatterStyle`)
- `src/renderer/utils/sqlEditorHistory.ts` (`SqlHistoryEditKind`)
- `src/renderer/stores/useSettingsStore.ts` (`EditorSettings`)
- `src/renderer/components/SettingsModal.tsx` e `src/renderer/utils/settingsSearch.ts`
- `src/renderer/components/SqlEditorPane.tsx`

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Falso positivo de "dentro de string" impedir overtype/Backspace em `'|'` ou `"|"` | Alto | Avaliar overtype e remoção pareada antes da guarda de string/comentário quando o cursor está no par exato |
| Fechamento indevido de aspas ao editar apóstrofo em comentário ou texto já aberto | Médio | Scanner léxico leve detecta strings simples, aspas duplas, crases, `--` e `/* ... */` antes da posição do cursor |
| Interação com popup de autocomplete aberto | Baixo | Não interferir em `Enter` quando `isAutocompleteVisible` for verdadeiro |
| Conflito com composição de acentos (IME / morto) | Baixo | Ignorar eventos com `isComposing` ou `e.nativeEvent.isComposing` |

## Notas de Implementação
- Recurso promovido a partir da `IDEIA-050` no Lote 5 da branch `feature/pacote-atualizacoes-v8`.
- Reaproveita o estilo de formatação já existente na toolbar (`REC-017`) sem duplicar configurações.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_034_fechamento_automatico_de_delimitadores_e_aspas_no.md](../../recursos_implementados/rec_034_fechamento_automatico_de_delimitadores_e_aspas_no.md)
- **Ideia de Origem:** [IDEIA-050: Fechamento Automático de Delimitadores e Aspas no Editor SQL (Auto-Close)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-050)
- **Requisito Funcional:** [RF-039](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
