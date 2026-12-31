---
tipo: especificacao
rec: REC-022
titulo: Busca Parcial e Difusa (Fuzzy Matching) nas Sugestões do Autocomplete SQL
ideia:
  - IDEIA-036
rf:
  - RF-027
status: concluido
criado: 2026-12-21
atualizado: 2026-12-21
---
# Especificação: Busca Parcial e Difusa (Fuzzy Matching) nas Sugestões do Autocomplete SQL

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-036`  
> **Requisito Funcional:** `RF-027`

## Visão Geral
Evolui o algoritmo de filtragem e ranqueamento do autocomplete contextual do Editor SQL (`REC-016`) para suportar correspondência parcial em qualquer posição (*contains*) e busca difusa por subsequência ordenada (*fuzzy matching*) em identificadores de banco de dados (colunas, tabelas, *views*, schemas e CTEs), mantendo correspondência estrita para palavras-chave e funções SQL nativas e destacando visualmente os caracteres casados na lista de sugestões.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-027 | Busca parcial e difusa com 5 níveis de pontuação, busca estrita para palavras-chave/funções SQL e destaque visual dos caracteres casados | Alta |

## Requisitos Técnicos
- **Decisão alinhada (21-12-2026):**
  - 5 níveis de relevância (`rank` 0 a 4): `0` exata, `1` prefixo, `2` início de segmento (após `_`, `.`, `-`, espaço ou mudança de caixa *camelCase*), `3` contígua (*contains*), `4` subsequência ordenada priorizando menor distância entre caracteres casados.
  - Busca estrita (`strictMatchScore`, apenas níveis 0–3) para palavras-chave e funções SQL nativas, evitando ruído em prefixos curtos.
  - Destaque visual dos caracteres casados com negrito e cor de acento do tema usando exclusivamente tokens CSS (`--color-brand` e `--color-active-text`).
  - Aprendizado de frequência local (MRU) fora do escopo desta entrega.
- **Arquivos alterados:**
  - `src/renderer/utils/sqlAutocomplete.ts`: exportação de `fuzzyScore`, função interna `strictMatchScore`, campo opcional `matchedIndices` em `AutocompleteItem` e ordenação refinada em `rankAndTrim`.
  - `src/renderer/utils/sqlTools.ts`: reexportação de `fuzzyScore` e `type FuzzyScoreResult`.
  - `src/renderer/components/SqlEditorPane.tsx`: helper `renderAutocompleteLabel()` destacando caracteres casados com `.south-ac-match`.
  - `src/renderer/styles/global.css`: regras `.south-ac-match` com tokens CSS Clean/Dark.
  - `tests/sqlAutocomplete.test.ts`: testes cobrindo os 5 níveis, transição *camelCase*, compactação de subsequência (`zc3_acomde`), `D_E_L_E_T_`, `zc3_filial`, `zc3_cd_*` e exclusão de palavras-chave via difusa.

## Interface / UX
- Os trechos correspondentes à digitação aparecem em **negrito** na cor de acento do tema ativo (Clean, Dark e Modo Dev), inclusive no item destacado/selecionado.

## Critérios de Aceite
- [x] 5 níveis de pontuação implementados e ordenados corretamente (`exata > prefixo > segmento > contains > difusa`).
- [x] Subsequência ordenada localiza `D_E_L_E_T_` (`dele`), `zc3_filial` (`filial`) e `zc3_cd_*` / `zc3_acomde` (`cd`).
- [x] Palavras-chave e funções SQL usam busca estrita (sem difusa).
- [x] Destaque visual aplicado exclusivamente com tokens CSS (Clean/Dark).
- [x] Validações de lint, tipagem, testes e build executadas com sucesso.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-016` (Autocomplete contextual inteligente no Editor SQL).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_022_autocomplete_fuzzy_matching.md](../../recursos_implementados/rec_022_autocomplete_fuzzy_matching.md)
- **Ideia de Origem:** [IDEIA-036: Busca Parcial e Difusa (Fuzzy Matching) nas Sugestões do Autocomplete SQL](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-036)
- **Requisito Funcional:** [RF-027](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
