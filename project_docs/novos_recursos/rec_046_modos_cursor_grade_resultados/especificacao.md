---
tipo: especificacao
rec: REC-046
titulo: Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção)
ideia:
  - IDEIA-013
rf:
  - RF-051
status: concluido
criado: 2026-12-29
atualizado: 2026-12-29
---
# Especificação: Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-013`  
> **Requisito Funcional:** `RF-051`

## Visão Geral
Adiciona um controle segmentado compacto `[Padrão | Pan | Seleção]` na barra superior da Grade de Resultados (`ResultsGrid`), permitindo alternar em um clique o comportamento do cursor sobre a tabela, além de suporte a **Pan temporário** (`Espaço` ou botão do meio do mouse) e **cópia inteligente** da seleção em múltiplos formatos (`IN (...)`, `CSV`, `JSON`, tabela Markdown e `INSERT`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-051 | Alternar entre os modos Padrão, Pan e Seleção na Grade de Resultados por controle segmentado compacto | Alta |
| RF-051.1 | Modo Padrão: preservar seleção livre de texto dentro das células e cópia nativa | Alta |
| RF-051.2 | Modo Pan (`grab` / `grabbing`): rolagem fluida horizontal e vertical por arraste direto sobre a grade | Alta |
| RF-051.3 | Pan temporário: segurar `Espaço` + arraste ou arrastar com o botão do meio do mouse nos modos Padrão ou Seleção | Média |
| RF-051.4 | Modo Seleção (`crosshair`): seleção de célula única, faixa contígua (`Shift+Clique` ou arraste), seleção alternada (`Ctrl+Clique`) e seleção de coluna inteira ao clicar no cabeçalho | Alta |
| RF-051.5 | Menu de contexto e atalhos de cópia inteligente dos valores selecionados: `IN (...)`, `CSV`, `JSON`, tabela Markdown e `INSERT` | Alta |

## Requisitos Técnicos
- Utilitário puro `src/renderer/utils/gridSelection.ts` para cálculo de faixa retangular, seleção alternada, seleção de coluna inteira, contagem de células e extração ordenada dos dados selecionados.
- Utilitário puro `src/renderer/utils/gridCopy.ts` para formatação dos valores selecionados nos formatos `IN (...)` (formatando números sem aspas, textos com aspas simples escapadas e ignorando/tratando nulos), `CSV`, `JSON`, tabela Markdown e comandos `INSERT`.
- Integração limpa em `src/renderer/components/ResultsGrid.tsx`, mantendo compatibilidade tanto com execução simples quanto com visualização de resultados de script.
- Persistência do último modo selecionado via `localStorage` com fallback seguro para `default`.
- Tokens CSS dedicados para estados ativos, seleção de célula/faixa e cursores nos modos Clean e Dark.

## Interface / UX
- Controle segmentado compacto com três botões de ícone lado a lado (`Padrão`, `Pan`, `Seleção`), todos com tooltip estilizada (`Tooltip.tsx`) exibindo nome, função e atalho.
- Menu de contexto estilizado com tokens CSS (sem menus nativos invasivos e sem vazar termos técnicos de implementação).
- Nenhum atributo `title` nativo e nenhum `<select>` nativo.
- Feedback discreto da quantidade de células selecionadas na barra da grade e notificação/confirmação visual ao copiar.

## Critérios de Aceite
- [x] Controle segmentado `[Padrão | Pan | Seleção]` visível na barra da grade com tooltips estilizadas.
- [ ] Modo Pan e Pan temporário (`Espaço` ou botão do meio) rolam a tabela horizontal e verticalmente com fluidez.
- [ ] Modo Seleção permite célula única, arraste/faixa (`Shift+Clique`), alternância (`Ctrl+Clique`) e coluna inteira.
- [ ] Menu de contexto e atalhos copiam corretamente como `IN (...)`, `CSV`, `JSON`, Markdown e `INSERT`.
- [ ] Testes unitários de `gridSelection.ts` e `gridCopy.ts` cobrindo cenários principais.
- [ ] Validações de `npm run build`, `npm test` e `npm run lint` com zero erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- Nenhuma dependência externa adicional. Prepara a base ergonômica para o Painel de Cálculo (`IDEIA-012`).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_046_modos_cursor_grade_resultados.md](../../recursos_implementados/rec_046_modos_cursor_grade_resultados.md)
- **Ideia de Origem:** [IDEIA-013: Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção)](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-013)
- **Requisito Funcional:** [RF-051](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
