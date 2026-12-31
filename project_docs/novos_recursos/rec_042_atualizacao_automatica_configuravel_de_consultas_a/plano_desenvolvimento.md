---
tipo: plano
rec: REC-042
titulo: Atualização Automática Configurável de Consultas (Auto-Refresh) com Trava Somente Leitura
criado: 2026-12-28
atualizado: 2026-12-28
---
# Plano de Desenvolvimento: Atualização Automática Configurável de Consultas (Auto-Refresh) com Trava Somente Leitura

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Implementação de `validateSqlForAutoRefresh`, `resultsDiff.ts`, store, `SqlEditorPane.tsx`, `ResultsGrid.tsx` e tokens CSS | Agente | ✅ | — |
| 3 | Testes unitários, build e lint | Agente | ✅ | — |
| 4 | Homologação pelo usuário | Usuário / Agente | 🧪 | — |

## Dependências Técnicas
- Reaproveitamento de `classifySqlForTransaction()` em `src/renderer/utils/sqlTools.ts`.
- Integração com `clearTabResults` (`REC-041`) e bypass de `autoFormatOnExecute` (`REC-040`).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Execução em loop de comandos de escrita ou `SELECT ... INTO` | Crítico | Allowlist estrita (`category === 'read'`) + bloqueio explícito de `INTO` raiz e verbos procedurais na ativação e a cada tick |
| Sobreposição de consultas lentas | Alto | Mecanismo de backpressure impede novo disparo enquanto `tab.isRunning` for verdadeiro |
| Queda de fluidez ao comparar grades grandes | Médio | Limite de comparação em memória de 500 linhas por ciclo em `computeResultsDiff()` |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-056`.
- Live Diff Flash utiliza tokens CSS `--grid-diff-cell-*` e `--grid-diff-row-*` definidos em `tokens.css` para paridade Clean e Dark.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_042_atualizacao_automatica_configuravel_de_consultas_a.md](../../recursos_implementados/rec_042_atualizacao_automatica_configuravel_de_consultas_a.md)
- **Ideia de Origem:** [IDEIA-056: Atualização Automática Configurável de Consultas (Auto-Refresh) com Trava Somente Leitura](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-056)
- **Requisito Funcional:** [RF-047](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
