---
tipo: implementado
rec: REC-004
titulo: Menu Lateral de Conexões Colapsável (Modo Compacto)
ideia:
  - IDEIA-002
rf:
  - RF-009
inicio: 2026-12-17
conclusao: 2026-12-17
---
# Recurso Implementado: Menu Lateral de Conexões Colapsável (Modo Compacto)

> **Especificação original:** `project_docs/novos_recursos/rec_004_menu_lateral_colapsavel/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_004_menu_lateral_colapsavel/testes.md`  

---

## O que foi desenvolvido
Implementação do modo compacto colapsável (rail de ícones de `64px`) para o menu lateral de conexões (`ConnectionsSidebar.tsx`), derivado da `IDEIA-002`, com alternância pelo botão do rodapé e pelo atalho de teclado `Ctrl+B` (`Cmd+B`), persistência em `localStorage` e dicas contextuais via `<Tooltip>` estilizada.

## Decisões Técnicas
- **Token dedicado de largura (`src/renderer/styles/tokens.css`):** definido `--sidebar-collapsed-width: 64px`, mantendo transição suave em `global.css` e paridade completa entre os modos Clean, Dark e Dev (`REC-003`).
- **Prevenção de recorte do dropdown:** aplicada rolagem vertical/horizontal restrita às listas internas (`.south-conn-list` e `.south-conn-rail`), mantendo `.south-sidebar` livre de `overflow: hidden` para o menu dropdown do rodapé (`REC-005`) abrir sem cortes.
- **Rail compacto acessível e informativo:** no modo recolhido, o campo de busca e textos dos cards são ocultados; cada conexão aparece como item de ícone com ponto indicador de status (`connected`, `connecting`, `error`, `disconnected`), seleção por clique único, abertura de conexão por duplo clique e `<Tooltip placement="right">` exibindo nome, ambiente por extenso, motor e `host:port`.
- **Atalho global seguro (`Ctrl+B` / `Cmd+B`):** listener de teclado ignora elementos editáveis (`INPUT`, `TEXTAREA`, `SELECT` e `isContentEditable`) para nunca interferir na digitação.
- **Persistência local:** estado salvo sob a chave `south.sidebar.collapsed` via helper `readInitialSidebarCollapsed`.

## Resultado Final
Barra lateral totalmente responsiva nos modos expandido (`280px`) e compacto (`64px`), liberando área horizontal para o Explorador de Objetos, Editor SQL e Grade de Resultados.

## Arquivos Principais
- `src/renderer/styles/tokens.css`
- `src/renderer/styles/global.css`
- `src/renderer/components/ConnectionsSidebar.tsx`
- `tests/sidebarLayout.test.ts`

## Testes
- Validação técnica (`npm run lint`, `npm run typecheck`, `npm test` — 17 arquivos, 69/69 testes — e `npm run build`) aprovada sem erros.
- Homologação funcional (`CT-01` a `CT-05`) aprovada pelo usuário via Escritório Virtual (QA) em 17-12-2026 ([testes.md](../novos_recursos/rec_004_menu_lateral_colapsavel/testes.md)).

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_004_menu_lateral_colapsavel/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_004_menu_lateral_colapsavel/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_004_menu_lateral_colapsavel/testes.md)
- **Ideia de Origem:** [IDEIA-002: Menu Lateral de Conexões Colapsável (Modo Compacto)](../novas_ideias/registro_ideias.md#ideia-002)
- **Requisito Funcional:** [RF-009](../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
