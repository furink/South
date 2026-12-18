---
tipo: especificacao
rec: REC-007
titulo: Explorador de Objetos no Painel Lateral Direito Ocultável
ideia:
  - IDEIA-006
rf:
  - RF-012
status: concluido
criado: 2026-12-17
atualizado: 2026-12-17
---
# Especificação: Explorador de Objetos no Painel Lateral Direito Ocultável

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-006`  
> **Requisito Funcional:** `RF-012`

## Visão Geral
Reposicionar o painel **Explorador de Objetos** (`ObjectExplorer.tsx`) do lado esquerdo do workspace conectado para o **lado direito**, consolidando um layout equilibrado de três colunas (**Esquerda:** Menu Lateral de Conexões | **Centro:** Editor SQL + Grade de Resultados ou Inspetor de Objetos | **Direita:** Explorador de Objetos), com botão de ocultar/exibir e persistência de estado entre sessões.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-012 | Explorador de Objetos no Painel Lateral Direito Ocultável | Média |

## Requisitos Técnicos
- **Layout em 3 Colunas (`src/renderer/App.tsx` e `src/renderer/styles/global.css`):**
  - Inverter a ordem visual dentro de `.south-explorer-body` para que o painel central (`.south-sql-workspace` / `<ObjectInspector />`) venha à esquerda de `<ObjectExplorer />`.
  - Ajustar bordas da barra lateral direita (`border-left: 1px solid var(--color-border)` em vez de `border-right`) e manter transição suave ao ocultar/exibir.
  - Quando oculto, a área central (Editor SQL, Grade de Resultados e Inspetor) deve expandir automaticamente para ocupar 100% da largura disponível.
- **Controle de Ocultar / Exibir e Persistência:**
  - Adicionar botão discreto com ícones `PanelRightClose` / `PanelRightOpen` na barra de sessão conectada (`App.tsx`) e/ou no cabeçalho do `ObjectExplorer.tsx`, usando `<Tooltip>` estilizada (`REC-001`) indicando o atalho de teclado (ex.: `Ctrl+Shift+O` / `Cmd+Shift+O`, ignorando campos editáveis).
  - Persistir estado `isExplorerCollapsed` (`boolean`) em `localStorage` (`south.explorer.collapsed`) com restauração segura na inicialização.
- **Redimensionamento Opcional (Splitter) e Tokens CSS:**
  - Definir `--explorer-width: 280px` (com suporte opcional a ajuste entre `220px` e `440px` se splitter for incluído) em `src/renderer/styles/tokens.css`, mantendo zero cores hardcoded em `global.css` e paridade nos modos Clean, Dark e Dev (`REC-003`).

## Interface / UX
- Nenhuma tooltip nativa (`title=`) pode ser utilizada; usar exclusivamente `<Tooltip>` do Design System.
- Manter blindagem estrita de detalhes técnicos na UI.

## Critérios de Aceite
- [x] Painel `Objetos` exibido no lado direito do workspace conectado (layout 3 colunas).
- [x] Botão e atalho de teclado alternam ocultar/exibir expandindo suavemente o Editor SQL e a Grade de Resultados.
- [x] Preferência de visibilidade persistida em `localStorage` entre sessões.
- [x] Paridade visual completa nos modos Clean, Dark e Dev usando exclusivamente tokens CSS.
- [x] Validações de `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` com 0 erros.
- [x] Homologação aprovada pelo usuário.

## Dependências
- `REC-001` (`Tooltip`), `REC-004` (Menu Lateral de Conexões Colapsável).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_007_explorador_objetos_direita_ocultavel.md](../../recursos_implementados/rec_007_explorador_objetos_direita_ocultavel.md)
- **Ideia de Origem:** [IDEIA-006: Explorador de Objetos no Painel Lateral Direito Ocultável](../../novas_ideias/registro_ideias.md#ideia-006)
- **Requisito Funcional:** [RF-012](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
