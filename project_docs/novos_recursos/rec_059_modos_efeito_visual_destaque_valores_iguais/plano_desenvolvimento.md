---
tipo: plano
rec: REC-059
titulo: Modos de Efeito Visual no Destaque de Valores Iguais (Paridade com o Auto-Refresh)
criado: 2027-01-02
atualizado: 2027-01-02
---
# Plano de Desenvolvimento: Modos de Efeito Visual no Destaque de Valores Iguais (Paridade com o Auto-Refresh)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Estender `src/renderer/utils/liveDiffEffect.ts` com `MatchHighlightEffectPreference` (`LiveDiffEffectMode \| 'inherit'`), opções com rótulos amigáveis, type guard e função pura `resolveMatchHighlightEffectMode` | AGT-001 | ⬜ | Baixa |
| 2 | Persistir `matchHighlightEffectMode` (padrão `'solid'`) em `src/renderer/stores/useSettingsStore.ts` com validação em `sanitizeSettings` e cobertura automática no backup/restauração (`REC-009`) | AGT-001 | ⬜ | Baixa |
| 3 | Adicionar controle `SearchableSelect`, `Tooltip` e mini-prévia ao vivo (célula âncora + ocorrência igual) em `src/renderer/components/SettingsModal.tsx` e registrar busca em `src/renderer/utils/settingsSearch.ts` | AGT-005 / AGT-001 | ⬜ | Baixa |
| 4 | Aplicar tokens CSS e animações (incluindo distinção âncora vs ocorrências iguais e `@media (prefers-reduced-motion: reduce)`) em `src/renderer/styles/tokens.css` e `src/renderer/styles/global.css`, e integrar `data-match-highlight-effect`, re-disparo de `flash` e botão de troca rápida junto à `south-grid-match-badge` em `src/renderer/components/ResultsGrid.tsx` | AGT-001 / AGT-005 | ⬜ | Média |
| 5 | Escrever testes unitários em `tests/`, validar `npm run build`, `npm test` e `npm run lint`, e liberar recurso para `🧪 Em Testes` (`testes.md`) | AGT-002 / AGT-001 | ⬜ | Baixa |

## Dependências Técnicas
- `src/renderer/utils/liveDiffEffect.ts`
- `src/renderer/stores/useSettingsStore.ts`
- `src/renderer/components/SettingsModal.tsx`
- `src/renderer/utils/settingsSearch.ts`
- `src/renderer/components/ResultsGrid.tsx`
- `src/renderer/styles/tokens.css`
- `src/renderer/styles/global.css`
- `tests/` (testes unitários de resolução `'inherit'`, persistência e alternância)

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Dessincronização entre opção `'inherit'` e troca rápida junto à badge na grade | Baixo | Usar resolução reativa via `resolveMatchHighlightEffectMode`; ao acionar a troca rápida estando em `'inherit'`, avançar via `getNextLiveDiffEffectMode` a partir do modo efetivo atual e persistir o novo modo explícito. |
| Conflito visual entre contorno da célula ativa/âncora e animação das demais ocorrências iguais | Médio | Separar explicitamente os seletores e tokens CSS de célula âncora (`is-active-cell` / contorno fixo) versus ocorrências correspondentes (`is-match-cell`). |
| Re-disparo desnecessário da animação `Flash gradual` ao navegar entre células com o mesmo valor | Baixo | Incrementar a geração de disparo da animação apenas quando `activeMatchKey` mudar de valor normalizado. |
| Ocultar a badge de contagem no modo `off` quebrando o fluxo de filtragem do `REC-058` | Médio | Aplicar `data-match-highlight-effect="off"` exclusivamente sobre o realce das células, mantendo a badge `south-grid-match-badge` renderizada e clicável. |

## Notas de Implementação
- Reutilizar as curvas e keyframes já criados no `REC-044` sempre que possível, adaptando a paleta semântica de valores iguais via tokens CSS nos modos Clean e Dark.
- Garantir ausência total de `<select>` nativo e atributo nativo `title`, utilizando exclusivamente `SearchableSelect` e `Tooltip`.
- Manter paridade visual e ergonômica com o card "Efeito Visual do Live Diff (Auto-Refresh)" em `SettingsModal.tsx`.
- Coordenar o posicionamento do botão discreto de troca rápida de efeito junto à badge `south-grid-match-badge` com o botão de filtragem/modal do `REC-058`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_059_modos_efeito_visual_destaque_valores_iguais.md](../../recursos_implementados/rec_059_modos_efeito_visual_destaque_valores_iguais.md)
- **Ideia de Origem:** [IDEIA-066: Modos de Efeito Visual no Destaque de Valores Iguais (Paridade com o Auto-Refresh)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-066)
- **Requisito Funcional:** [RF-064](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
