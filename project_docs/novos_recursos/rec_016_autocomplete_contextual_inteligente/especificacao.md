---
tipo: especificacao
rec: REC-016
titulo: Autocomplete Contextual Inteligente no Editor SQL (Cláusula, Aliases e Blindagem de Cursor)
ideia:
  - IDEIA-020
rf:
  - RF-021
status: concluido
criado: 2026-12-17
atualizado: 2026-12-18
---
# Especificação: Autocomplete Contextual Inteligente no Editor SQL (Cláusula, Aliases e Blindagem de Cursor)

> **Esforço do Agente:** 🧠 High  
> **Ideia de Origem:** `IDEIA-020`  
> **Requisito Funcional:** `RF-021`

## Visão Geral
Evoluir o sistema de sugestões do Editor SQL (`SqlEditorPane.tsx` e `sqlTools.ts`) de uma filtragem plana por prefixo para um motor de **autocomplete contextual sensível à posição do cursor**, capaz de sugerir exclusivamente elementos pertinentes à cláusula atual, resolver tabelas e aliases com cache sob demanda de colunas/tipos e manter blindagem estrutural contra falhas comuns de cursor.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-021 | Autocomplete contextual sensível à posição do cursor no Editor SQL, resolução de aliases, carregamento sob demanda de colunas e blindagem estrutural | Alta |

## Requisitos Técnicos
- **Motor Contextual Tolerante a SQL Incompleto (`src/renderer/utils/`):**
  - Implementar analisador contextual baseado em tokenização e máquina de estados de cláusula (sem parser SQL rígido, para tolerar consultas incompletas durante a digitação).
  - Sugerir elementos conforme a cláusula no cursor: palavras-chave de abertura no início da instrução; funções/modificadores no `SELECT` sem `FROM`; tabelas/views em `FROM`, `JOIN`, `UPDATE` e `INTO`; colunas das tabelas em escopo em `SELECT` com `FROM`, `WHERE`, `ON`, `GROUP BY`, `HAVING`, `ORDER BY` e `SET`; e resolução qualificada após `<alias>.` ou `<tabela>.` exibindo o tipo de dado da coluna (`coluna : tipo`).
- **Blindagem Estrutural de Cursor:**
  1. *Múltiplas consultas sem `;`:* isolamento por `;` e por fronteira de instrução raiz (`SELECT`, `UPDATE`, `DELETE`, `INSERT`, `WITH` fora de parênteses e sem `UNION`, `AS` ou `(` imediatamente antes).
  2. *Table hints e palavras reservadas:* bloquear palavras-chave e *hints* (ex.: `NOLOCK`, `READUNCOMMITTED`, `WITH`, `WHERE`, `ON`, `INNER`, `LEFT`, `ORDER`, `GROUP`, `SET`) para nunca serem confundidos com alias de tabela (ex.: `FROM ZCB010 WITH (NOLOCK)` ou `FROM ZCB010 (NOLOCK)`), suportando identificadores delimitados (`[dbo].[tabela]`, `"tabela"`, `` `tabela` ``).
  3. *Comentários e strings:* descartar comentários (`--`, `/* */`) e literais antes de detectar cláusula e tabelas em escopo.
  4. *Escopo por pilha de parênteses:* resolver `FROM`/`JOIN`/aliases do bloco interno primeiro (subqueries) e recorrer ao escopo pai apenas em subqueries correlacionadas.
  5. *Fallback previsível:* em SQL severamente truncado ou ambíguo, aplicar fallback limpo e consistente.
- **Cache Sob Demanda de Metadados (IPC + Adaptadores):**
  - Manter índice leve com nomes de tabelas/views da base ativa e carregar colunas/tipos sob demanda via IPC apenas para as tabelas referenciadas na consulta atual.
  - Indexar cache pela chave segura `(connectionId, database, schema, table)` integrada ao seletor de base ativa da aba (`REC-013`), descartando respostas assíncronas obsoletas caso o cursor tenha mudado.
- **Fatiamento em 2 Fases:**
  - *Fase 1 (Núcleo):* contexto por cláusula, resolução de tabelas e aliases (`alias.`), carga sob demanda + cache de colunas com tipo, priorização por relevância e acoplamento ao posicionamento no cursor (`BUG-001`).
  - *Fase 2 (Refino avançado):* painel lateral de detalhes da coluna no popup (tipo, comprimento, nulabilidade, valor padrão), suporte a CTEs (`WITH`) / subqueries complexas e sugestão de condição `ON` com base em chaves estrangeiras (`FK`).
- **Testes (`tests/`):**
  - Construir suíte dedicada de testes de regressão orientados a marcador de cursor (`|`) no Vitest cobrindo `SELECT | FROM`, `alias.`, `NOLOCK`, múltiplas queries sem `;`, joins, delimitadores e subqueries.

## Interface / UX
- Posicionar o popup de sugestões junto ao cursor no editor (acoplado à correção de `BUG-001`), exibindo ícone por categoria, nome do objeto e tipo da coluna de forma discreta.
- Exibir indicador sutil de carregamento no popup enquanto metadados de colunas são buscados sob demanda.
- Estilização exclusiva com tokens CSS de `src/renderer/styles/` (Clean, Dark e Modo Dev) e uso do componente `<Tooltip>` do Design System (proibido `title=`).
- Blindagem estrita de UI: nunca vazar nomes internos de classes, cache ou canais na interface.

## Critérios de Aceite
- [x] Sugestões filtradas pelo contexto da cláusula na posição exata do cursor.
- [x] Resolução de tabelas e aliases (`<alias>.` e `<tabela>.`) com exibição de colunas e tipos de dados.
- [x] Carregamento sob demanda e cache seguro por `(connectionId, database, schema, table)` sem travar bancos extensos.
- [x] Blindagem validada para múltiplas queries sem `;`, table hints (`NOLOCK`), identificadores delimitados, comentários/strings e subqueries.
- [x] Popup posicionado junto ao cursor e integrado ao seletor de base ativa por aba (`REC-013`).
- [x] Paridade visual nos modos Clean, Dark e Modo Dev usando apenas tokens CSS e `<Tooltip>` oficial.
- [x] Validações de `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` com 0 erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `RF-002` (introspecção de colunas e chaves nos adaptadores), `RF-003` (Editor SQL), `BUG-001` (posicionamento do dropdown no cursor) e `REC-013` (seletor de base ativa por aba).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_016_autocomplete_contextual_inteligente.md](../../recursos_implementados/rec_016_autocomplete_contextual_inteligente.md)
- **Ideia de Origem:** [IDEIA-020: Autocomplete Contextual Inteligente no Editor SQL (Cláusula, Aliases e Blindagem de Cursor)](../../novas_ideias/registro_ideias.md#ideia-020)
- **Requisito Funcional:** [RF-021](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
