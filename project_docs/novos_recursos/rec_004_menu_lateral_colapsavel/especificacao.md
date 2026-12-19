---
tipo: especificacao
rec: REC-004
titulo: Menu Lateral de Conexões Colapsável (Modo Compacto)
ideia:
  - IDEIA-002
rf:
  - RF-009
status: concluido
criado: 2026-12-17
atualizado: 2026-12-17
---
# Especificação: Menu Lateral de Conexões Colapsável (Modo Compacto)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-002`  
> **Requisito Funcional:** `RF-009`

## Visão Geral
Permitir alternar o menu lateral de conexões (`ConnectionsSidebar.tsx`) entre a visualização completa atual (`--sidebar-width: 280px`) e um **modo compacto (rail de ícones)** com largura reduzida (~`64px`), ampliando a área horizontal disponível para o Explorador de Objetos, Editor SQL e Grade de Resultados.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-009 | Menu Lateral de Conexões Colapsável (Modo Compacto) | Média |

## Requisitos Técnicos
- **Estado e Persistência (`ConnectionsSidebar.tsx` / `App.tsx`):**
  - Persistir a preferência `collapsed` (`boolean`) em `localStorage` sob chave dedicada (ex.: `south.sidebar.collapsed`), restaurando o estado entre sessões.
  - Suportar atalho de teclado `Ctrl+B` (ou `Cmd+B` no macOS) para alternar rapidamente entre expandido e recolhido sem interferir em campos de entrada quando apropriado.
- **Modo Compacto (Rail de Ícones):**
  - Exibir botão compacto para **Nova conexão** com `<Tooltip>` estilizada (`REC-001`).
  - Exibir cada conexão cadastrada como item compacto de ícone com indicador visual de status (`connected`, `connecting`, `error`, `disconnected`) e destaque da conexão selecionada.
  - Ao passar o mouse ou focar uma conexão no modo compacto, exibir `<Tooltip>` estilizada (`placement="right"`) contendo nome da conexão, ambiente (`Desenvolvimento`, `Homologação`, `Produção`), motor (`PostgreSQL`, `MySQL / MariaDB`, `MSSQL`) e `host:port`, além de permitir selecionar a conexão com clique (e conectar por duplo clique ou seleção).
- **Controle de Recolher / Expandir:**
  - Botão discreto (`<` / `>`) posicionado no rodapé da barra lateral (abaixo do bloco de tema e dropdown do sistema definido no `REC-005`), com `<Tooltip>` *"Recolher menu lateral (Ctrl+B)"* / *"Expandir menu lateral (Ctrl+B)"*.
- **Estilização via Tokens CSS (`src/renderer/styles/tokens.css` e `global.css`):**
  - Definir `--sidebar-collapsed-width: 64px` em `tokens.css`, mantendo transição suave de largura e paridade total nos modos Clean, Dark e Dev (`REC-003`).

## Interface / UX
- Manter o layout limpo inspirado no GruppeDesktop, garantindo que o texto dos rótulos e o campo de filtro sejam ocultados de forma limpa no modo compacto sem barras de rolagem horizontais indesejadas.
- Nenhuma tooltip nativa (`title=`) deve ser utilizada; usar exclusivamente `<Tooltip>` do Design System.

## Critérios de Aceite
- [x] Botão recolher/expandir funcional no rodapé da barra lateral e atalho `Ctrl+B` operacional.
- [x] Modo compacto exibindo atalho de nova conexão, ícones de conexões com indicador de status e `<Tooltip>` informativa à direita.
- [x] Preferência de recolhimento persistida em `localStorage` entre sessões.
- [x] Paridade visual completa nos modos Clean, Dark e Dev usando exclusivamente tokens CSS.
- [x] Validações de `npm run lint`, `npm test` e `npm run build` com 0 erros.
- [x] Homologação aprovada pelo usuário.

## Dependências
- `REC-001` (`Tooltip` estilizada, já implementado).
- Coordenado com `REC-005` no rodapé da `ConnectionsSidebar.tsx`.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_004_menu_lateral_colapsavel.md](../../recursos_implementados/rec_004_menu_lateral_colapsavel.md)
- **Ideia de Origem:** [IDEIA-002: Menu Lateral de Conexões Colapsável (Modo Compacto)](../../novas_ideias/registro_ideias.md#ideia-002)
- **Requisito Funcional:** [RF-009](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
