---
tipo: plano
rec: REC-017
titulo: Padrões de Formatação SQL (Clássico e South) com Integração às Configurações do Sistema
criado: 2026-12-17
atualizado: 2026-12-18
---
# Plano de Desenvolvimento: Padrões de Formatação SQL (Clássico e South) com Integração às Configurações do Sistema

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Parametrizar `formatSql(sql, options)` em `src/renderer/utils/sqlTools.ts` implementando o padrão `south` com blindagens | Agente | ✅ | — |
| 3 | Integrar preferência persistida entre a seção Editor/Formatador de Configurações (`REC-009`) e acesso rápido no `SqlEditorPane` | Agente | ✅ | — |
| 4 | Criar suíte de testes unitários no Vitest + validar `lint`, `typecheck`, `test` e `build` | Agente | ✅ | — |
| 5 | Testes funcionais e homologação | Usuário / Agente | 🧪 | — |

## Dependências Técnicas
- `src/renderer/utils/sqlTools.ts` (`formatSql`).
- `SettingsModal` (`REC-009`, seção Editor/Formatador) e `SqlEditorPane.tsx`.
- Design System em `src/renderer/styles/tokens.css` (Clean, Dark e Modo Dev).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Vírgula à esquerda aplicada por engano em parâmetros de função ou lista `in (...)` | Médio | Controlar profundidade de parênteses no formatador e cobrir com testes dedicados |
| Quebra indevida de `between ... and ...` ou alteração dentro de strings/comentários | Médio | Rastrear contexto de `between` e preservar tokens de string e comentário sem transformação de caixa ou espaçamento |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-025` em 17-12-2026 e alocado na branch `feature/pacote-atualizacoes-v2`.
- Diferente da previsão inicial da ideia, a Página de Configurações (`REC-009`) já foi entregue no pacote v1, permitindo integração direta com a seção Editor/Formatador.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_017_padroes_formatacao_sql_south.md](../../recursos_implementados/rec_017_padroes_formatacao_sql_south.md)
- **Ideia de Origem:** [IDEIA-025: Padrões de Formatação SQL (Clássico e South) com Integração às Configurações do Sistema](../../novas_ideias/registro_ideias.md#ideia-025)
- **Requisito Funcional:** [RF-022](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
