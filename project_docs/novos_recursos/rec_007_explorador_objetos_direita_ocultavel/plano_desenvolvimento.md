---
tipo: plano
rec: REC-007
titulo: Explorador de Objetos no Painel Lateral Direito Ocultável
criado: 2026-12-17
atualizado: 2026-12-17
---
# Plano de Desenvolvimento: Explorador de Objetos no Painel Lateral Direito Ocultável

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Tokens CSS e ajuste de layout 3 colunas em `tokens.css` e `global.css` | Agente | ✅ | — |
| 3 | Reposicionamento de `ObjectExplorer.tsx` para a direita, controle ocultar/exibir, atalho e persistência em `App.tsx` | Agente | ✅ | — |
| 4 | Testes unitários no Vitest + validação de `lint`, `typecheck`, `test` e `build` | Agente | ✅ | — |
| 5 | Testes funcionais e homologação | Usuário / Agente | ✅ | — |

## Dependências Técnicas
- `ObjectExplorer.tsx` e `App.tsx` existentes em `src/renderer/`.
- `<Tooltip>` global (`REC-001`) e design tokens em `tokens.css`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Borda ou scrollbar invertida ao mover o painel para a direita | Baixo | Atualizar `.south-explorer` para `border-left` e revisar `.south-explorer-body` |
| Conflito de atalho ao digitar no Editor SQL ou inputs | Baixo | Ignorar `keydown` quando o foco estiver em `INPUT`, `TEXTAREA` ou editor |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-006` em 17-12-2026.
- Adicionado o token `--explorer-width: 280px` em `src/renderer/styles/tokens.css` e atualizada a classe `.south-explorer-panel` em `src/renderer/styles/global.css` com `border-left`, transição suave e estado `.is-collapsed`.
- Criado o utilitário `src/renderer/utils/explorerLayout.ts` com persistência em `localStorage` (`south.explorer.collapsed`) e detecção segura do atalho `Ctrl+Shift+O` / `Cmd+Shift+O` ignorando alvos editáveis (`INPUT`, `TEXTAREA`, `SELECT` e `contentEditable`).
- Reposicionado `<ObjectExplorer />` para a coluna direita em `src/renderer/App.tsx`, com botão de alternância na barra de sessão (`PanelRightClose` / `PanelRightOpen`) e botão de ocultar no cabeçalho do `ObjectExplorer.tsx`, ambos com `<Tooltip>`.
- Validado com testes unitários em `tests/explorerLayout.test.ts` e suíte completa (`lint`, `typecheck`, `test` e `build`).

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_007_explorador_objetos_direita_ocultavel.md](../../recursos_implementados/rec_007_explorador_objetos_direita_ocultavel.md)
- **Ideia de Origem:** [IDEIA-006: Explorador de Objetos no Painel Lateral Direito Ocultável](../../novas_ideias/registro_ideias.md#ideia-006)
- **Requisito Funcional:** [RF-012](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
