---
tipo: especificacao
rec: REC-017
titulo: Padrões de Formatação SQL (Clássico e South) com Integração às Configurações do Sistema
ideia:
  - IDEIA-025
rf:
  - RF-022
status: concluido
criado: 2026-12-17
atualizado: 2026-12-18
---
# Especificação: Padrões de Formatação SQL (Clássico e South) com Integração às Configurações do Sistema

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-025`  
> **Requisito Funcional:** `RF-022`

## Visão Geral
Evoluir o formatador SQL (`formatSql` em `src/renderer/utils/sqlTools.ts`) para suportar múltiplos estilos configuráveis, introduzindo o padrão **South** ao lado do padrão **Clássico** existente e integrando a seleção diretamente à página de **Configurações** (`REC-009`, seção Editor/Formatador) além de atalho rápido junto ao botão **Formatar** no Editor SQL.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-022 | Suporte aos padrões de formatação SQL **Clássico** e **South** no formatador do Editor SQL com preferência persistida e integrada à página de Configurações (`REC-009`) | Média |

## Requisitos Técnicos
- **Parametrização do Formatador (`src/renderer/utils/sqlTools.ts`):**
  - Parametrizar `formatSql(sql, options)` aceitando os estilos `classic` (padrão anterior preservado) e `south`.
- **Regras do Padrão `South`:**
  - Palavras-chave em minúsculas (`select`, `as`, `from`, `where`, `and`, `or`, `order by`, `desc`, etc.).
  - Cláusula principal isolada em sua própria linha (`select`, `from`, `where`, `group by`, `order by`, `having`, `join`, `set`), com itens/expressões indentados na linha seguinte.
  - Vírgula à esquerda (*leading comma*) nos itens subsequentes de listas de cláusulas (`select`, `group by`, `order by`, `set`), no formato `\t, campo`.
  - Operadores lógicos (`and`, `or`) quebrados e indentados em `where`, `having` e `on`.
  - Espaço interno entre parênteses e seu conteúdo: `( teste )`, `in ( 1, 2, 3 )`, `coalesce( a, b )`, preservando parênteses vazios `()`.
  - Ponto e vírgula `;` isolado em linha própria ao final da instrução.
- **Blindagens Técnicas Obrigatórias:**
  - Não aplicar vírgula à esquerda dentro de parênteses de funções ou listas (`coalesce( a, b )`, `in ( 1, 2, 3 )`).
  - Não quebrar o `and` pertencente a expressões `between ... and ...`.
  - Preservar integralmente literais de string (`'...'`) e comentários (`--`, `/* */`).
- **Integração com Configurações (`REC-009`) e Editor SQL:**
  - Conectar a preferência persistida do estilo de formatação à seção **Editor / Formatador** da página de Configurações (`REC-009`), mantendo o contrato preparado para futuros ajustes granulares (caixa das palavras-chave, posição da vírgula, espaçamento em parênteses e tipo de indentação).
  - Disponibilizar alternância rápida de estilo diretamente junto ao botão **Formatar** do Editor SQL (`SqlEditorPane.tsx`), sincronizada com a preferência salva.
- **Testes (`tests/`):**
  - Criar suíte abrangente no Vitest cobrindo os estilos `classic` e `south`, vírgula à esquerda vs funções/listas, espaçamento interno em parênteses e `()`, `between ... and ...`, funções aninhadas, strings e comentários.

## Interface / UX
- Manter seletor discreto e intuitivo junto ao botão **Formatar** no Editor SQL e sincronizado com a configuração na seção **Editor / Formatador** de `REC-009`.
- Estilização exclusiva com tokens CSS de `src/renderer/styles/` (Clean, Dark e Modo Dev) e uso do componente `<Tooltip>` do Design System (proibido `title=`).
- Blindagem estrita de UI: usar nomes claros em pt-BR (**Clássico** e **South**) sem jargões técnicos internos.

## Critérios de Aceite
- [ ] `formatSql(sql, options)` suporta os estilos `classic` e `south` com todas as regras e blindagens especificadas.
- [ ] Vírgula à esquerda não afeta argumentos de funções/listas, `between ... and ...` não é quebrado e strings/comentários são preservados integralmente.
- [ ] Preferência de estilo persistida e sincronizada entre a página de Configurações (`REC-009`) e o acesso rápido no Editor SQL.
- [ ] Paridade visual nos modos Clean, Dark e Modo Dev usando apenas tokens CSS e `<Tooltip>` oficial.
- [ ] Validações de `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` com 0 erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `RF-003` (Editor SQL e `formatSql` em `sqlTools.ts`), `REC-001` (`<Tooltip>`) e `REC-009` (Página de Configurações — seção Editor/Formatador).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_017_padroes_formatacao_sql_south.md](../../recursos_implementados/rec_017_padroes_formatacao_sql_south.md)
- **Ideia de Origem:** [IDEIA-025: Padrões de Formatação SQL (Clássico e South) com Integração às Configurações do Sistema](../../novas_ideias/registro_ideias.md#ideia-025)
- **Requisito Funcional:** [RF-022](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
