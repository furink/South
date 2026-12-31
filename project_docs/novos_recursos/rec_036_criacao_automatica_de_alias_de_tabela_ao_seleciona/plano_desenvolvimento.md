---
tipo: plano
rec: REC-036
titulo: Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL
criado: 2026-12-28
atualizado: 2026-12-28
---
# Plano de Desenvolvimento: Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Implementação das configurações em `useSettingsStore.ts`, `settingsSearch.ts` e `SettingsModal.tsx` | Agente | ✅ | — |
| 3 | Implementação de `generateTableAlias` e extensão de `computeAutocompleteInsertion` em `sqlAutocomplete.ts` | Agente | ✅ | — |
| 4 | Integração da seleção de alias em `SqlEditorPane.tsx` | Agente | ✅ | — |
| 5 | Testes unitários (`tests/pacoteV9Lote1.test.ts`), build, lint e liberação para testes | Agente | ✅ | — |
| 6 | Homologação pelo usuário | Usuário | 🧪 | — |

## Dependências Técnicas
- Reaproveitamento de `NON_ALIAS_KEYWORDS`, `analyzeSqlAtCursor` e `computeAutocompleteInsertion` em `src/renderer/utils/sqlAutocomplete.ts`.
- Reaproveitamento de `onSqlChange` com `kind: 'autocomplete'` (`sqlEditorHistory.ts`).
- Componentes do Design System (`ToggleSwitch`, `Tooltip`, `.south-settings-segmented`).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Alias sobrescrever identificador ou palavra reservada existente após o cursor | Médio | Verificar o próximo token após o cursor; pular geração se houver alias existente ou palavra `'AS'` |
| Alias gerado colidir com palavra reservada SQL (`on`, `as`, `in`, `or`, `is`) | Baixo | Validar contra `NON_ALIAS_KEYWORDS` e aplicar sufixo numérico (`on1`, `on2`, ...) |
| Quebra de testes existentes de `computeAutocompleteInsertion` | Baixo | Tornar os novos parâmetros opcionais e preservar comportamento legado quando omitidos |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-052` no Lote 1 da branch `feature/pacote-atualizacoes-v9`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_036_criacao_automatica_de_alias_de_tabela_ao_seleciona.md](../../recursos_implementados/rec_036_criacao_automatica_de_alias_de_tabela_ao_seleciona.md)
- **Ideia de Origem:** [IDEIA-052: Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-052)
- **Requisito Funcional:** [RF-041](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
