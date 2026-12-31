---
tipo: plano
rec: REC-057
titulo: Configuração do Estilo Padrão de Cópia na Grade de Resultados
criado: 2026-12-31
atualizado: 2026-12-31
---
# Plano de Desenvolvimento: Configuração do Estilo Padrão de Cópia na Grade de Resultados

## Etapas
| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Centralizar `GRID_COPY_FORMAT_OPTIONS`, type guard, helpers de rótulo e prévia 2×2 em `src/renderer/utils/gridCopy.ts` | AGT-001 | ⬜ | Baixa |
| 2 | Adicionar `defaultCopyFormat` e `copySingleCellPlainText` em `src/renderer/stores/useSettingsStore.ts` com validação em `sanitizeSettings` | AGT-001 | ⬜ | Baixa |
| 3 | Expor controles com `SearchableSelect`, `Tooltip` e mini-prévia em tempo real em `src/renderer/components/SettingsModal.tsx` e `src/renderer/utils/settingsSearch.ts` | AGT-005 / AGT-001 | ⬜ | Baixa |
| 4 | Integrar `Ctrl+C`, `Ctrl+Shift+C`, fallback `IN`, toast informativo, tag `Ctrl+C` e estrela de promoção no menu de contexto de `src/renderer/components/ResultsGrid.tsx` | AGT-001 | ⬜ | Baixa |
| 5 | Escrever testes unitários em `tests/`, validar `npm run build`, `npm test` e `npm run lint` e liberar para homologação (`testes.md`) | AGT-002 | ⬜ | Baixa |

## Dependências Técnicas
- `src/renderer/utils/gridCopy.ts`
- `src/renderer/stores/useSettingsStore.ts`
- `src/renderer/components/SettingsModal.tsx`
- `src/renderer/utils/settingsSearch.ts`
- `src/renderer/components/ResultsGrid.tsx`

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Perder cópia nativa de texto livre selecionado dentro de uma célula no modo Padrão | Médio | Verificar `!window.getSelection()?.toString()` antes de interceptar `Ctrl+C` no modo Padrão |
| Formato `IN` sobre múltiplas colunas surpreender o usuário | Baixo | Gerar cláusula válida com aviso discreto no toast de confirmação |

## Notas de Implementação
- Valor padrão inicial mantido como `'table'` para 100% de retrocompatibilidade.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_057_configuracao_estilo_padrao_copia_grade.md](../../recursos_implementados/rec_057_configuracao_estilo_padrao_copia_grade.md)
- **Ideia de Origem:** [IDEIA-067: Configuração do Estilo Padrão de Cópia (`Ctrl+C`) na Grade de Resultados](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-067)
- **Requisito Funcional:** [RF-062](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
