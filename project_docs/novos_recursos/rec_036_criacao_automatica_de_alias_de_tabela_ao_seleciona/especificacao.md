---
tipo: especificacao
rec: REC-036
titulo: Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL
ideia:
  - IDEIA-052
rf:
  - RF-041
status: concluido
criado: 2026-12-28
atualizado: 2026-12-28
---
# Especificação: Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-052`  
> **Requisito Funcional:** `RF-041`

## Visão Geral
Ao selecionar uma tabela, view ou CTE no pop-up de autocomplete do Editor SQL dentro das cláusulas `FROM` ou `JOIN`, o South passa a gerar e inserir automaticamente um alias curto (ex.: `ordens_de_servico` → `ordens_de_servico ods`), deixando o alias selecionado para substituição instantânea ou confirmação rápida. Em colisões com aliases já declarados na instrução ou palavras reservadas SQL, o gerador desambigua automaticamente com sufixo numérico (`ods2`, `ods3`, `on1`, etc.).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-041 | Gerar alias automático ao selecionar tabela/view/CTE no autocomplete em `FROM`/`JOIN`, com desambiguação numérica, seleção imediata do alias, integração atômica ao Undo/Redo e preferências nas Configurações do Editor | Média |

## Requisitos Técnicos
- Função pura `generateTableAlias(tableName, existingAliases, options)` em `src/renderer/utils/sqlAutocomplete.ts` com suporte a dois estilos (`initials` e `prefix`), remoção de delimitadores/qualificadores, segmentação por `_`, `-`, espaço e camelCase, e proteção contra palavras reservadas (`NON_ALIAS_KEYWORDS`).
- Reaproveitar `analysis.aliasesInScope` e `analysis.tablesInScope` (`REC-027`) para evitar colisão de aliases na mesma instrução SQL.
- Estender `AutocompleteInsertionResult` (`nextSelectionStart`, `nextSelectionEnd`) e `computeAutocompleteInsertion` em `src/renderer/utils/sqlAutocomplete.ts` para gerar o alias somente em cláusulas `from` ou `join`, sem sobrescrever alias já escrito após o cursor e sem duplicar espaços.
- Integrar com `SqlEditorPane.tsx` aplicando a seleção do alias (`setSelectionRange`) e registrando a operação de forma atômica no histórico de Desfazer/Refazer (`REC-031`, `sqlEditorHistory.ts`).
- Adicionar preferências persistentes em `useSettingsStore.ts` (`autoTableAliasEnabled` com padrão `true` e `autoTableAliasStyle` com padrão `'initials'`), busca em `settingsSearch.ts` e controles no card `editor-formatter` em `SettingsModal.tsx`.

## Interface / UX
- Nas Configurações (**Editor SQL & Formatador**), adicionar toggle **Gerar alias automático ao selecionar tabela** e controle segmentado condicional **Formato do alias automático** (**Iniciais** | **Prefixo curto**), ambos com `<Tooltip>` oficial e sem exposição de termos técnicos internos.
- Ao aceitar uma sugestão de tabela em `FROM`/`JOIN`, o cursor deixa o alias recém-inserido selecionado, permitindo que o usuário digite imediatamente outro alias para substituir ou pressione `→`/`Espaço`/`Enter` para confirmar.

## Critérios de Aceite
- [x] Função pura `generateTableAlias` trata iniciais, prefixo curto, camelCase, delimitadores, palavras reservadas e desambiguação numérica (`ods2`, `ods3`).
- [x] `computeAutocompleteInsertion` gera alias apenas em `FROM`/`JOIN` e não interfere em `SELECT`, `WHERE`, `ON`, `UPDATE` ou quando já existe alias após o cursor.
- [x] O alias inserido fica selecionado no Editor SQL e é desfeito em um único `Ctrl+Z` (operação atômica).
- [x] Configurações de ativação e formato persistidas e pesquisáveis em `SettingsModal.tsx`.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-027` (análise de aliases declarados em `sqlAutocomplete.ts`)
- `REC-031` (histórico atômico de Desfazer/Refazer em `sqlEditorHistory.ts`)
- `REC-009` (página de Configurações do Sistema)

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_036_criacao_automatica_de_alias_de_tabela_ao_seleciona.md](../../recursos_implementados/rec_036_criacao_automatica_de_alias_de_tabela_ao_seleciona.md)
- **Ideia de Origem:** [IDEIA-052: Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-052)
- **Requisito Funcional:** [RF-041](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
