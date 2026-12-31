---
tipo: plano
rec: REC-029
titulo: Coloração de Níveis de Indentação no Editor SQL (Indent-Rainbow)
criado: 2026-12-23
atualizado: 2026-12-23
---
# Plano de Desenvolvimento: Coloração de Níveis de Indentação no Editor SQL (Indent-Rainbow)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Tokens CSS (Clean/Dark) e preferências em `useSettingsStore.ts` | Agente | ✅ | — |
| 2 | Helper puro `src/renderer/utils/sqlIndentRainbow.ts` e testes em `tests/sqlIndentRainbow.test.ts` | Agente | ✅ | — |
| 3 | Camada visual no `SqlEditorPane.tsx` harmonizada com destaque semântico (`REC-028`) | Agente | ✅ | — |
| 4 | Controles em `SettingsModal.tsx` (Tooltip oficial e `SearchableSelect`) e busca em `settingsSearch.ts` | Agente | ✅ | — |
| 5 | Validação técnica (`lint`, `test`, `build`) e registro do roteiro de homologação | Agente / Usuário | 🔄 | — |

## Dependências Técnicas
- Componentes oficiais existentes no Design System do **South**: `SearchableSelect` e Tooltip oficial.
- Tokens de tema em `src/renderer/styles/tokens.css` e estilos globais em `src/renderer/styles/global.css`.
- Infraestrutura de destaque e rolagem já presente em `src/renderer/components/SqlEditorPane.tsx` (`REC-028`).
- Vitest para testes unitários em `tests/sqlIndentRainbow.test.ts`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Desalinhamento entre as faixas coloridas e o texto durante rolagem ou redimensionamento | Médio | Reutilizar exatamente as mesmas métricas de fonte monoespaçada, `line-height`, `padding` e sincronização de `scrollTop`/`scrollLeft` da camada de destaque existente |
| Baixo contraste ou poluição visual em tema Clean ou Dark | Médio | Definir tokens CSS calibrados separadamente por tema para as intensidades `Suave` e `Normal`, garantindo opacidade discreta que preserve a leitura do SQL e da seleção |
| Conflito visual ou de empilhamento (`z-index`) com o destaque semântico (`REC-028`) | Médio | Renderizar as faixas de indentação no fundo dos espaços iniciais antes da camada de texto/destaque semântico, com `pointer-events: none` |
| Custo de renderização em scripts SQL muito grandes | Baixo | Manter o cálculo em função pura leve, processando apenas os prefixos de whitespace com memoização baseada no conteúdo e nas preferências |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-044` em 23-12-2026 (Lote 3 — branch `feature/pacote-atualizacoes-v8`).
- A implementação será executada na próxima etapa do fluxo (via `/goal`) em conjunto com o `REC-030`.
- Respeitar integralmente as regras estritas do **South**: zero cores hardcoded, zero `title="..."` nativo e zero `<select>` nativo em `src/renderer/`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_029_coloracao_niveis_indentacao_indent_rainbow.md](../../recursos_implementados/rec_029_coloracao_niveis_indentacao_indent_rainbow.md)
- **Ideia de Origem:** [IDEIA-044: Coloração de Níveis de Indentação no Editor SQL (Indent-Rainbow)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-044)
- **Requisito Funcional:** [RF-034](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
