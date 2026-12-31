---
tipo: especificacao
rec: REC-021
titulo: Adaptação da Caixa de Palavras-Chave no Autocomplete ao Padrão de Formatação SQL (Modo South)
ideia:
  - IDEIA-034
rf:
  - RF-026
status: concluido
criado: 2026-12-21
atualizado: 2026-12-21
---
# Especificação: Adaptação da Caixa de Palavras-Chave no Autocomplete ao Padrão de Formatação SQL (Modo South)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-034`  
> **Requisito Funcional:** `RF-026`

## Visão Geral
Sincroniza a capitalização das palavras-chave e funções SQL nativas exibidas e inseridas pelo autocomplete contextual do Editor SQL (`REC-016`) com o padrão de formatação SQL ativo (`REC-017`). No modo **South**, palavras-chave e funções SQL nativas são sugeridas e inseridas em caixa baixa (`select`, `from`, `count`, `coalesce`); no modo **Clássico**, permanecem em caixa alta (`SELECT`, `FROM`, `COUNT`, `COALESCE`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-026 | Adaptar palavras-chave e funções SQL nativas no autocomplete ao padrão ativo (**South** = minúsculas; **Clássico** = maiúsculas) | Média |

## Requisitos Técnicos
- **Decisão alinhada (21-12-2026):**
  - Aplicar a adaptação **sempre** ao padrão ativo para **palavras-chave e funções SQL nativas** (ex.: `count`, `coalesce`, `cast`), sem exceção por digitação manual em caixa alta.
  - Preservar integralmente a grafia original de identificadores de banco de dados (`schema`, `table`, `view`, `column`, `cte` e aliases).
  - Manter busca/filtragem insensível a maiúsculas e minúsculas (*case-insensitive*).
  - Refletir imediatamente a troca do seletor rápido (`Clássico` / `South`) na barra do Editor SQL, sem reiniciar ou reabrir abas.
- **Arquivos alterados:**
  - `src/renderer/utils/sqlAutocomplete.ts`: novo campo opcional `keywordCase?: 'upper' | 'lower'` em `AutocompleteContextFilter` e helper `applyKeywordCase()` aplicado em `makeKeywords` e `makeFunctions`.
  - `src/renderer/components/SqlEditorPane.tsx`: leitura de `resolveSqlFormatterOptions(formatterStyle).keywordCase` e repasse reativo ao `getAutocompleteResult` no `useMemo`.
  - `tests/sqlAutocomplete.test.ts`: cobertura dos modos `lower` e `upper`, preservação de identificadores e ausência de exceção ao digitar em caixa alta.

## Interface / UX
- As sugestões de palavras-chave e funções no popup de autocomplete refletem instantaneamente o botão selecionado (`Clássico` ou `South`) na barra de ferramentas do Editor SQL.
- Nenhuma alteração visual adicional foi necessária; paridade garantida nos temas Clean e Dark.

## Critérios de Aceite
- [x] Palavras-chave e funções SQL nativas adaptadas para minúsculas no modo South e maiúsculas no modo Clássico.
- [x] Identificadores de banco preservam a grafia original.
- [x] Busca permanece *case-insensitive* e sem exceção para digitação manual em caixa alta.
- [x] Troca no seletor rápido reflete imediatamente nas sugestões abertas.
- [x] Validações de lint, tipagem, testes e build executadas com sucesso.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-016` (Autocomplete contextual inteligente no Editor SQL).
- `REC-017` (Padrões de formatação SQL Clássico e South).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_021_autocomplete_caixa_palavras_chave_south.md](../../recursos_implementados/rec_021_autocomplete_caixa_palavras_chave_south.md)
- **Ideia de Origem:** [IDEIA-034: Adaptação da Caixa de Palavras-Chave no Autocomplete ao Padrão de Formatação SQL (Modo South)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-034)
- **Requisito Funcional:** [RF-026](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
