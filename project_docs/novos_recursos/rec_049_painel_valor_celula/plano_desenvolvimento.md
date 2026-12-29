---
tipo: plano
rec: REC-049
titulo: Painel de Visualização e Formatação de Valor de Célula
criado: 2026-12-29
atualizado: 2026-12-29
---
# Plano de Desenvolvimento: Painel de Visualização e Formatação de Valor de Célula

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Promoção da `IDEIA-015` para `REC-049`, especificação e plano técnico | Agente (`AGT-003` / `AGT-004`) | ✅ | — |
| 2 | Implementação dos utilitários puros em `src/renderer/utils/cellValueFormatter.ts` | Agente (`AGT-001`) | ✅ | — |
| 3 | Implementação do componente `src/renderer/components/CellValuePanel.tsx` e estilos CSS semânticos | Agente (`AGT-001` / `AGT-005`) | ✅ | — |
| 4 | Integração da aba **Valor** em `ResultsAuxPanel.tsx` / `ResultsGrid.tsx` | Agente (`AGT-001`) | ✅ | — |
| 5 | Cobertura de testes unitários em `tests/cellValueFormatter.test.ts` | Agente (`AGT-001`) | ✅ | — |
| 6 | Validações técnicas (`npm run build`, `npm test`, `npm run lint`) | Agente (`AGT-001`) | ✅ | — |
| 7 | Promoção para `🧪 Em Testes`, roteiro de homologação e sincronização Trello | Agente (`AGT-002`) | 🔄 | — |

## Dependências Técnicas
- `src/renderer/components/ResultsAuxPanel.tsx` (estrutura de abas `Cálculo | Valor`).
- `src/renderer/components/SearchableSelect.tsx` (seleção pesquisável de formato e máscara de data).
- `src/renderer/components/Tooltip.tsx` (tooltips estilizadas sem uso de `title` nativo).
- Tokens semânticos em `src/renderer/styles/tokens.css` (Clean, Dark e Dev).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Execução de scripts maliciosos na pré-visualização de HTML | Alto | Renderizar exclusivamente dentro de `<iframe sandbox="" srcDoc={...} />`, bloqueando scripts, formulários e acesso à origem |
| Travamento da UI com JSONs ou textos muito extensos | Médio | Limitar nós inicialmente expandidos na árvore JSON, evitar re-renderizações desnecessárias com `memo`/`useMemo` e limitar contagem máxima de destaques de busca |
| Falsos positivos na detecção de datas ou números curtos | Médio | Validar componentes de data (mês 1–12, dia válido no mês/ano) e exigir formatos reconhecíveis antes de classificar automaticamente como `date` |
| Vazamento de termos técnicos ou uso de controles nativos proibidos | Baixo | Revisar todas as strings de UI, tooltips e usar exclusivamente `Tooltip` e `SearchableSelect` |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-015` dentro do Lote 3 da branch `feature/pacote-atualizacoes-v3`.
- A arquitetura de `cellValueFormatter.ts` é pura para permitir reutilização direta pelo Comparador de Resultados (`IDEIA-018`, Lote 5) e pela Edição Inline (`IDEIA-021`, Lote 4).
- O arquivo `ResultsAuxPanel.tsx` já expõe a propriedade `valueTabContent?: ReactNode`, minimizando impacto no Painel de Cálculo (`REC-048`).

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_049_painel_valor_celula.md](../../recursos_implementados/rec_049_painel_valor_celula.md)
- **Ideia de Origem:** [IDEIA-015: Painel de Visualização e Formatação de Valor de Célula](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-015)
- **Requisito Funcional:** [RF-054: Painel de Visualização e Formatação de Valor de Célula](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
