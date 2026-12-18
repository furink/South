---
tipo: especificacao
rec: REC-001
titulo: Sistema Unificado de Tooltips Estilizadas (Clean/Dark)
ideia:
  - IDEIA-007
rf:
  - RF-006
status: concluido
criado: 2026-12-17
atualizado: 2026-12-17
---
# Especificação: Sistema Unificado de Tooltips Estilizadas (Clean/Dark)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-007`  
> **Requisito Funcional:** `RF-006`

## Visão Geral
Implementação do sistema unificado de Tooltips estilizadas do South (baseado na `IDEIA-007`), substituindo integralmente o uso de atributos HTML nativos `title="..."` em `src/renderer/` por um componente global reutilizável do Design System adaptado aos modos **Clean** e **Dark**.

O componente utiliza `createPortal` para evitar cortes por contêineres com `overflow: hidden`, calcula o posicionamento dinamicamente com ajuste automático às bordas da viewport e oferece suporte completo a acessibilidade por teclado e leitores de tela.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-006 | Sistema Unificado de Tooltips Estilizadas (Clean/Dark) | Alta |

## Requisitos Técnicos
- **Componente Global (`src/renderer/components/Tooltip.tsx`):**
  - Renderização via `createPortal` diretamente em `document.body`, evitando recorte (`clipping`) em barras laterais, modais, tabelas e áreas com `overflow: hidden`.
  - Suporte a posicionamento configurável (`top`, `bottom`, `left`, `right`) com detecção e ajuste automático caso a caixa ultrapasse os limites da janela (viewport).
  - Atraso suave configurável na exibição (hover/focus) e ocultação imediata ao sair com o cursor ou pressionar `Escape`.
  - Suporte a acessibilidade: `role="tooltip"`, associação via `aria-describedby`, abertura por foco (`onFocus`/`onBlur`) e fechamento por tecla `Escape`.
- **Estilização via Tokens CSS (`src/renderer/styles/global.css` / `tokens.css`):**
  - Uso exclusivo dos tokens semânticos do Design System (`--color-tooltip-bg`, `--color-tooltip-text`, `--color-tooltip-border`, `--color-surface`, `--color-border`, `--color-text-primary`, `--shadow-md`, `--radius-lg`), sem cores hardcoded.
  - Paridade visual total entre os modos Clean (claro) e Dark (escuro).
- **Migração Integral e Blindagem contra Regressão:**
  - Auditar e substituir 100% das ocorrências de atributo nativo `title="..."` em `src/renderer/` (ex.: `TitleBar.tsx`, `ConnectionsSidebar.tsx`, `ObjectExplorer.tsx`, `ResultsGrid.tsx`, `SqlEditorPane.tsx`, `ConnectionModal.tsx` e demais componentes).
  - Adicionar teste automatizado em `tests/` (Vitest) varrendo todos os arquivos `.tsx`/`.ts` de `src/renderer/` para garantir que nenhum atributo HTML nativo `title=` volte a ser introduzido no código da interface.

## Interface / UX
- Aparência compacta e alinhada ao Design System do South/GruppeDesktop, com tipografia legível, borda sutil e sombra suave.
- Em textos curtos ou botões de ícone (ex.: barra de título, botões de ação na grade e barra lateral), exibir a dica de forma clara e corporativa, sem vazar identificadores técnicos internos.
- Comportamento consistente tanto com mouse quanto com navegação por teclado (`Tab` / `Escape`).

## Critérios de Aceite
- [x] Componente `Tooltip` implementado em `src/renderer/components/Tooltip.tsx` com `createPortal`, ajuste automático de bordas, delay suave e acessibilidade (`role="tooltip"`, `onFocus`/`onBlur`, `Escape`).
- [x] Tokens CSS existentes (`--color-tooltip-*`, `--shadow-md`, `--radius-lg`) aplicados com paridade visual nos modos Clean e Dark, sem cores hardcoded.
- [x] 100% dos atributos HTML nativos `title=` em `src/renderer/` substituídos pelo componente `Tooltip` (ou `aria-label` quando apropriado apenas para acessibilidade sem dica visual).
- [x] Teste automatizado no Vitest cobrindo o componente `Tooltip` e garantindo ausência de regressão de `title=` em `src/renderer/`.
- [x] Validações de `npm run lint`, `npm test` e `npm run build` executadas com 0 erros.
- [x] Homologação aprovada pelo usuário.

## Dependências
- Nenhuma dependência externa impeditiva (recurso base de UI que precede e apoia os Lotes 2 e 3).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_001_tooltips_estilizadas.md](../../recursos_implementados/rec_001_tooltips_estilizadas.md)
- **Ideia de Origem:** [IDEIA-007: Sistema Unificado de Tooltips Estilizadas (Clean/Dark)](../../novas_ideias/registro_ideias.md#ideia-007)
- **Requisito Funcional:** [RF-006](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
