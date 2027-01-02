---
tipo: especificacao
rec: REC-058
titulo: Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais (Inline ou Modal)
ideia:
  - IDEIA-065
rf:
  - RF-063
status: concluido
criado: 2027-01-02
atualizado: 2027-01-02
---
# Especificação: Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais (Inline ou Modal)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-065`  
> **Requisito Funcional:** `RF-063`

## Visão Geral
Evoluir o recurso de Destaque de Valores Iguais na Grade de Resultados (`REC-047`) tornando clicável a badge de contagem de ocorrências (`south-grid-match-badge`) em `src/renderer/components/ResultsGrid.tsx`. O clique principal aplica um filtro inline reversível diretamente em memória, derivando as linhas exibidas sem alterar o conjunto de dados original nem re-executar consultas no banco. O recurso oferece preservação do índice original da linha, barra de chips com contagem (`X de Y linhas`), alternância de escopo (`Mesma coluna` ou `Qualquer coluna`), inversão de critério (`=` / `≠`), empilhamento progressivo de múltiplos chips em funil, visualização alternativa em modal compacto somente leitura (mantendo a grade principal intacta ao fundo) e geração rápida da cláusula `WHERE` equivalente para a área de transferência.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-063 | Filtragem rápida em memória por clique na badge do Destaque de Valores Iguais (`south-grid-match-badge`), com modo inline reversível, preservação do índice original `#`, chips empilháveis em funil com contagem `X de Y linhas`, limpeza por botão `×` ou tecla `Esc`, alternador de escopo (`Mesma coluna` padrão vs `Qualquer coluna`), inversão (`=` / `≠`), visualização alternativa em modal somente leitura (`Shift+Clique` ou ação secundária), cópia da cláusula `WHERE` equivalente, limpeza em nova execução/troca de resultado no Modo Script (`REC-038`) e reaplicação transparente no Auto-Refresh (`REC-042`). | Média |

## Requisitos Técnicos
- **Utilitário puro de filtragem e geração de cláusula `WHERE` (`src/renderer/utils/gridMatchFilter.ts`):**
  - Definir contrato tipado para os filtros ativos (`activeMatchFilters`), contemplando identificador, coluna de origem, valor original e chave normalizada (reutilizando `normalizeMatchValue` de `src/renderer/utils/gridSelection.ts`), escopo (`'same-column'` como padrão ou `'any-column'`) e operador (`'equals'` ou `'not-equals'`).
  - Implementar função pura de filtragem em memória sobre `activeRows` (sem mutar o array original), retornando cada linha associada ao seu índice original (`originalRowIndex`) no resultado completo.
  - Suportar empilhamento de múltiplos filtros simultâneos em funil (conjunção lógica entre chips ativos), além de atualização individual de escopo, inversão (`=` / `≠`) e remoção.
  - Implementar gerador seguro da cláusula `WHERE` correspondente aos filtros ativos:
    - Tratar igualdade (`=`), diferença (`<>`), `IS NULL` e `IS NOT NULL`.
    - Escapar literais de texto com segurança (duplicando aspas simples) e formatar números, booleanos e datas adequadamente.
    - Tratar escopo `Qualquer coluna` expandindo a comparação entre as colunas disponíveis com agrupamento explícito por parênteses e escape seguro de identificadores.
- **Integração na Grade de Resultados (`src/renderer/components/ResultsGrid.tsx`):**
  - Transformar a badge `south-grid-match-badge` em botão interativo com `Tooltip` estilizada que aplica filtro inline reversível derivando `displayedRows` via `useMemo` sobre `activeRows`, sem alterar o resultado em memória nem re-executar consultas no banco.
  - Preservar compatibilidade integral com os modos de cursor e seleção (`REC-046`), Painel de Cálculo (`REC-048`), Painel de Valor (`REC-049`) e navegação por teclado/salto rápido/busca de valores iguais (`REC-056`).
  - Preservar na coluna de índice `#` o número original de cada linha no resultado completo.
  - Exibir na barra da grade os chips de filtros ativos (`activeMatchFilters`), cada um com critério, alternador de escopo (`Mesma coluna` padrão / `Qualquer coluna`), alternador de inversão (`=` / `≠` — "Excluir iguais") e remoção individual (`×`), acompanhados da contagem consolidada (`X de Y linhas`) e limpeza rápida pela tecla `Esc` (respeitando a ordem de prioridade sobre modal aberto, edição inline e salto rápido `Ctrl+G`).
  - Permitir empilhar novos filtros ao clicar na badge de outras células selecionadas, formando um funil progressivo em memória.
  - Disponibilizar ação secundária discreta junto à badge/chip e suporte a `Shift+Clique` na badge para abrir os registros correspondentes em modal compacto somente leitura com opção de cópia rápida, preservando a Grade de Resultados principal completamente intacta ao fundo.
  - Exibir botão "Copiar como `WHERE`" junto à barra de filtros ativos, copiando a cláusula SQL gerada para a área de transferência com toast de confirmação em linguagem clara.
  - **Higiene de ciclo de vida:** limpar automaticamente `activeMatchFilters` ao executar nova consulta ou alternar o conjunto de resultados no Modo Script (`REC-038`); reaplicar os filtros de forma transparente quando o Auto-Refresh (`REC-042`) atualizar os dados.
- **Testes unitários em `tests/`:**
  - Cobrir filtragem em memória (escopo `Mesma coluna` e `Qualquer coluna`, inversão `=` / `≠`, múltiplos filtros empilhados em funil, preservação de `originalRowIndex` e contagem `X de Y linhas`).
  - Cobrir geração da cláusula `WHERE` (igualdade, diferença, `IS NULL`, `IS NOT NULL`, escape de aspas simples, booleanos, números e múltiplos chips combinados).
  - Cobrir cenários de reaplicação de filtros após atualização de linhas (Auto-Refresh) e limpeza em troca de resultado.

## Interface / UX
- **Design System:** utilizar exclusivamente tokens CSS definidos em `src/renderer/styles/tokens.css` e `src/renderer/styles/global.css`, garantindo paridade visual entre os temas Clean e Dark (sem cores fixas nos componentes).
- **Componentes obrigatórios:** proibido utilizar atributo HTML nativo `title` para tooltips ou elemento nativo `<select>`. Utilizar exclusivamente `Tooltip` e `SearchableSelect` do Design System.
- **Blindagem de detalhes técnicos na UI:** rótulos, tooltips e mensagens voltados ao usuário devem usar linguagem corporativa clara e funcional (por exemplo: "Filtrar registros iguais", "Mesma coluna", "Qualquer coluna", "Excluir iguais", "Abrir em visualização separada", "Limpar filtros", "Copiar filtro SQL" / "Copiar como WHERE").
- **Estados visuais claros:** destacar discretamente a badge como interativa (`cursor: pointer`, estados de foco e hover acessíveis), diferenciar chips normais (`=`) de chips invertidos (`≠`) e exibir modal somente leitura com cabeçalho claro, contagem de linhas e botão de cópia rápida.

## Critérios de Aceite
- [ ] A badge `south-grid-match-badge` atua como botão interativo aplicando filtro inline reversível via `useMemo` sobre `activeRows`, sem alterar o resultado original nem re-executar consultas no banco.
- [ ] A coluna `#` preserva o índice original de cada linha no resultado completo enquanto houver filtros ativos.
- [ ] A barra da grade exibe chips de filtro com critério, contagem (`X de Y linhas`), limpeza em um clique (`×`) e limpeza via tecla `Esc` (sem interferir no fechamento prioritário de modal, edição inline ou salto `Ctrl+G`).
- [ ] Cada chip oferece alternância de escopo (`Mesma coluna` como padrão vs `Qualquer coluna`) e inversão (`=` / `≠` — "Excluir iguais").
- [ ] É possível empilhar múltiplos chips simultâneos em funil (`activeMatchFilters`) com remoção e inversão individuais.
- [ ] Ação secundária discreta junto à badge/chip (e `Shift+Clique` na badge) abre os registros correspondentes em modal compacto somente leitura com cópia rápida, preservando a grade principal intacta ao fundo.
- [ ] Botão "Copiar como `WHERE`" gera e copia a cláusula SQL equivalente (igualdade, diferença, `IS NULL` / `IS NOT NULL` e escape seguro de literais).
- [ ] Filtros são limpos automaticamente em nova execução ou troca de resultado no Modo Script (`REC-038`) e reaplicados transparentemente nas atualizações do Auto-Refresh (`REC-042`).
- [ ] Compatibilidade preservada com `REC-046`, `REC-048`, `REC-049` e `REC-056`, respeitando tokens CSS Clean/Dark, `Tooltip` e ausência de `<select>`/`title` nativos.
- [ ] Testes unitários em `tests/`, `npm run build` e `npm run lint` executados com sucesso (zero erros).
- [ ] Homologação aprovada explicitamente pelo usuário.

## Cenários de Teste Planejados
| # | Cenário de Teste | Resultado Esperado |
|---|---|---|
| CT-01 | Clique principal na badge `south-grid-match-badge` | Filtra inline em memória usando escopo `Mesma coluna` por padrão, exibe chip ativo e contagem `X de Y linhas` sem consultar o banco novamente. |
| CT-02 | Conferência da coluna `#` após filtragem | Exibe o índice original de cada linha referente ao resultado completo antes da filtragem. |
| CT-03 | Remoção pelo ícone `×` e pela tecla `Esc` | Restaura imediatamente o resultado completo mantendo dados originais intactos; `Esc` respeita edição inline/modal/salto rápido abertos antes de limpar filtros. |
| CT-04 | Alternância de escopo (`Mesma coluna` ↔ `Qualquer coluna`) e inversão (`=` ↔ `≠`) | Atualiza instantaneamente as linhas exibidas e a contagem, ocultando correspondências quando invertido ("Excluir iguais"). |
| CT-05 | Empilhamento de múltiplos chips em funil | Aplicar filtro em outra célula adiciona novo chip preservando os anteriores, permitindo inverter ou remover cada um individualmente. |
| CT-06 | `Shift+Clique` ou ação secundária para visualização em modal | Abre modal compacto somente leitura com os registros correspondentes e cópia rápida, mantendo a Grade de Resultados principal intacta ao fundo. |
| CT-07 | Botão "Copiar como `WHERE`" | Copia cláusula SQL válida cobrindo igualdade, diferença, `IS NULL`/`IS NOT NULL`, escape de aspas simples e múltiplos filtros combinados. |
| CT-08 | Ciclo de vida (nova consulta, Modo Script, Auto-Refresh) e recursos integrados | Limpa filtros em nova execução ou troca de resultado (`REC-038`); reaplica no Auto-Refresh (`REC-042`); mantém `REC-046`, `REC-048`, `REC-049` e `REC-056` operando corretamente. |

## Dependências
- `REC-047` (Destaque de Valores Iguais na Grade de Resultados)
- `REC-046` (Modos de Cursor na Grade de Resultados — Pan e Seleção)
- `REC-048` (Painel de Cálculo e Widget Destacável)
- `REC-049` (Painel de Valor da Célula)
- `REC-038` (Execução Sequencial de Instruções — Modo Script)
- `REC-042` (Atualização Automática de Consultas — Auto-Refresh)
- `REC-056` (Navegação nas Células da Grade de Resultados pelas Setas do Teclado)

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_058_filtragem_rapida_badge_destaque_valores_iguais.md](../../recursos_implementados/rec_058_filtragem_rapida_badge_destaque_valores_iguais.md)
- **Ideia de Origem:** [IDEIA-065: Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais (Inline ou Modal)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-065)
- **Requisito Funcional:** [RF-063](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
