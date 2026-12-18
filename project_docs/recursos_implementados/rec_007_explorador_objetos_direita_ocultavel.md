---
tipo: implementado
rec: REC-007
titulo: Explorador de Objetos no Painel Lateral Direito Ocultável
ideia:
  - IDEIA-006
rf:
  - RF-012
inicio: 2026-12-17
conclusao: 2026-12-17
---
# Recurso Implementado: Explorador de Objetos no Painel Lateral Direito Ocultável

> **Especificação original:** `project_docs/novos_recursos/rec_007_explorador_objetos_direita_ocultavel/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_007_explorador_objetos_direita_ocultavel/testes.md`  

---

## O que foi desenvolvido
Reposicionamento do painel **Explorador de Objetos** (`ObjectExplorer.tsx`) para a coluna lateral direita do workspace conectado (layout equilibrado em 3 colunas: Conexões à esquerda, Editor SQL + Grade de Resultados ou Inspetor ao centro e Objetos à direita), com botão e atalho de teclado para ocultar/exibir e persistência de estado entre sessões (derivado da `IDEIA-006`).

## Decisões Técnicas
- **Tokens e layout em 3 colunas (`src/renderer/styles/tokens.css` e `src/renderer/styles/global.css`):** definido o token `--explorer-width: 280px` e ajustada a classe `.south-explorer-panel` com `border-left`, transição suave e estado `.is-collapsed`, permitindo que o painel central (`.south-sql-workspace` / `<ObjectInspector />`) expanda para 100% da largura disponível quando recolhido.
- **Persistência e atalho protegido (`src/renderer/utils/explorerLayout.ts`):** encapsulada a leitura/gravação da preferência em `localStorage` (`south.explorer.collapsed`) e a detecção segura do atalho global `Ctrl+Shift+O` / `Cmd+Shift+O`, ignorando eventos originados em elementos editáveis (`INPUT`, `TEXTAREA`, `SELECT` e `contentEditable`).
- **Controles e acessibilidade (`src/renderer/App.tsx` e `src/renderer/components/ObjectExplorer.tsx`):** adicionados botões de alternância com ícones `PanelRightClose` / `PanelRightOpen` na barra superior da sessão conectada e no cabeçalho de `Objetos`, ambos utilizando exclusivamente `<Tooltip>` estilizada do Design System (`REC-001`) e tokens CSS compatíveis com os modos Clean, Dark e Dev.

## Resultado Final
Workspace conectado organizado em 3 colunas com expansão automática da área de consultas e resultados ao ocultar o Explorador de Objetos, preservando a preferência entre sessões e a paridade visual nos modos Clean, Dark e Dev.

## Arquivos Principais
- `src/renderer/styles/tokens.css`
- `src/renderer/styles/global.css`
- `src/renderer/utils/explorerLayout.ts`
- `src/renderer/App.tsx`
- `src/renderer/components/ObjectExplorer.tsx`
- `tests/explorerLayout.test.ts`

## Testes
- Validação técnica (`npm run lint`, `npm run typecheck`, `npm test` — 19 arquivos, 80 testes incluindo `tests/explorerLayout.test.ts` — e `npm run build`) aprovada com 0 erros.
- Homologação funcional (`CT-01` a `CT-06`) aprovada pelo usuário via Prancheta QA em 17-12-2026 ([testes.md](../novos_recursos/rec_007_explorador_objetos_direita_ocultavel/testes.md)).

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_007_explorador_objetos_direita_ocultavel/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_007_explorador_objetos_direita_ocultavel/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_007_explorador_objetos_direita_ocultavel/testes.md)
- **Ideia de Origem:** [IDEIA-006: Explorador de Objetos no Painel Lateral Direito Ocultável](../novas_ideias/registro_ideias.md#ideia-006)
- **Requisito Funcional:** [RF-012](../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
