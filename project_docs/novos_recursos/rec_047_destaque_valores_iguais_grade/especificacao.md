---
tipo: especificacao
rec: REC-047
titulo: Destaque de Valores Iguais na Grade de Resultados
ideia:
  - IDEIA-014
rf:
  - RF-052
status: concluido
criado: 2026-12-29
atualizado: 2026-12-29
---
# Especificação: Destaque de Valores Iguais na Grade de Resultados

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-014`  
> **Requisito Funcional:** `RF-052`

## Visão Geral
Ao selecionar ou clicar em uma célula na Grade de Resultados (`ResultsGrid`), todas as demais células visíveis que possuam exatamente o mesmo valor são destacadas automaticamente — independentemente da coluna — utilizando tokens CSS semânticos com contraste acessível (AA) nos modos Clean e Dark, e exibindo um indicador discreto da quantidade de ocorrências na barra da grade.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-052 | Destacar automaticamente todas as células visíveis com valor exatamente igual à célula ativa selecionada | Alta |
| RF-052.1 | Comparação independente de coluna, cobrindo valores repetidos entre diferentes colunas e linhas | Alta |
| RF-052.2 | Ignorar valores `NULL`, `undefined` e strings vazias por padrão para evitar ruído visual | Alta |
| RF-052.3 | Exibir indicador discreto na barra da grade informando a quantidade de ocorrências encontradas | Média |

## Requisitos Técnicos
- Comparação `O(1)` por célula renderizada contra o valor normalizado da célula ativa (helper puro `normalizeMatchValue` e `countMatchingCells` em `src/renderer/utils/gridSelection.ts`).
- Tokens CSS dedicados em `src/renderer/styles/tokens.css`:
  - `--grid-match-cell-bg`
  - `--grid-match-cell-border`
  - `--grid-active-cell-bg`
  - `--grid-active-cell-border`
- Atuação quando há uma única célula ativa selecionada, diferenciando visualmente a célula ativa das demais ocorrências correspondentes.
- Compatibilidade total com Live Diff (`is-diff-changed` e `is-diff-added`).

## Interface / UX
- Destaque visual suave em tom âmbar/dourado para ocorrências iguais (Clean e Dark), distinto da cor azul/destaque da célula ativa.
- Indicador discreto na barra da grade com tooltip estilizada explicando o comportamento.
- Sem atributo `title` nativo e sem vazamento de termos técnicos.

## Critérios de Aceite
- [ ] Ao clicar/selecionar uma célula com valor não vazio, todas as demais células iguais ficam destacadas independentemente da coluna.
- [ ] Valores `NULL`, `undefined` e vazios não geram destaque automático.
- [ ] O indicador na barra exibe a contagem correta de ocorrências (quando houver valor ativo válido).
- [ ] Tokens CSS garantem leitura e contraste adequados nos modos Clean e Dark.
- [ ] Testes unitários cobrindo comparação, normalização e contagem de ocorrências.
- [ ] Validações de `npm run build`, `npm test` e `npm run lint` com zero erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- Compartilha base de célula ativa e seleção com `REC-046` (`IDEIA-013`).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_047_destaque_valores_iguais_grade.md](../../recursos_implementados/rec_047_destaque_valores_iguais_grade.md)
- **Ideia de Origem:** [IDEIA-014: Destaque (Highlight) de Valores Iguais na Grade de Resultados](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-014)
- **Requisito Funcional:** [RF-052: Destaque de Valores Iguais na Grade de Resultados](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
