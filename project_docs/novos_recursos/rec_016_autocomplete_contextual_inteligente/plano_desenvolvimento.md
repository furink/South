---
tipo: plano
rec: REC-016
titulo: Autocomplete Contextual Inteligente no Editor SQL (Cláusula, Aliases e Blindagem de Cursor)
criado: 2026-12-17
atualizado: 2026-12-18
---
# Plano de Desenvolvimento: Autocomplete Contextual Inteligente no Editor SQL (Cláusula, Aliases e Blindagem de Cursor)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Implementar tokenizador, detector de fronteira/cláusula e resolvedor de escopo/aliases tolerante a SQL incompleto | Agente | ✅ | — |
| 3 | Implementar cache sob demanda de colunas/tipos por `(connectionId, database, schema, table)` integrado ao `REC-013` e IPC | Agente | ✅ | — |
| 4 | Integrar motor contextual no `SqlEditorPane.tsx` (Fase 1 núcleo + posicionamento no cursor e indicador de carregamento) | Agente | ✅ | — |
| 5 | Implementar refinos avançados da Fase 2 (painel de detalhes da coluna, CTEs e sugestão `ON` por `FK`) | Agente | ✅ | — |
| 6 | Suíte de testes de regressão com marcador de cursor (`|`) no Vitest + validação de `lint`, `typecheck`, `test` e `build` | Agente | ✅ | — |
| 7 | Testes funcionais e homologação | Usuário / Agente | 🔄 | — |

## Dependências Técnicas
- `src/renderer/utils/sqlTools.ts` e `src/renderer/components/` (`SqlEditorPane.tsx`).
- `src/main/adapters/` e IPC de metadados de colunas/chaves estrangeiras.
- `REC-013` (seletor de base ativa por aba) e `BUG-001` (posicionamento do popup no cursor).
- Design System em `src/renderer/styles/tokens.css` (Clean, Dark e Modo Dev).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Lentidão em bancos corporativos com milhares de tabelas | Alto | Carregar colunas sob demanda apenas das tabelas referenciadas na consulta e cachear por `(connectionId, database, schema, table)` |
| Falsos aliases com `NOLOCK`, hints ou múltiplas queries sem `;` | Médio | Bloquear palavras reservadas/hints na detecção de aliases, isolar instruções por fronteira raiz e validar com testes por marcador de cursor (`|`) |
| Respostas assíncronas de metadados desatualizadas após movimentação rápida do cursor | Médio | Validar versão/posição da requisição antes de atualizar a lista exibida no popup |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-020` em 17-12-2026 e alocado na branch `feature/pacote-atualizacoes-v2`.
- Implementação completa das Fases 1 e 2 e correção de `BUG-001` concluídas em 18-12-2026; recurso movido para `🧪 Em Testes` aguardando homologação do usuário.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_016_autocomplete_contextual_inteligente.md](../../recursos_implementados/rec_016_autocomplete_contextual_inteligente.md)
- **Ideia de Origem:** [IDEIA-020: Autocomplete Contextual Inteligente no Editor SQL (Cláusula, Aliases e Blindagem de Cursor)](../../novas_ideias/registro_ideias.md#ideia-020)
- **Requisito Funcional:** [RF-021](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
