---
tipo: plano
rec: REC-004
titulo: Menu Lateral de Conexões Colapsável (Modo Compacto)
criado: 2026-12-17
atualizado: 2026-12-17
---
# Plano de Desenvolvimento: Menu Lateral de Conexões Colapsável (Modo Compacto)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Definição de tokens CSS e estilos do modo compacto (`--sidebar-collapsed-width`) | Agente | ✅ | — |
| 3 | Implementação do modo compacto, botão recolher/expandir, `<Tooltip>` e atalho `Ctrl+B` em `ConnectionsSidebar.tsx` | Agente | ✅ | — |
| 4 | Testes unitários no Vitest + validação de `lint`, `test` e `build` | Agente | ✅ | — |
| 5 | Testes funcionais e homologação | Usuário / Agente | ✅ | — |

## Dependências Técnicas
- Componente global `Tooltip` (`REC-001`) para dicas das conexões e botões no rail compacto.
- Alinhamento visual do rodapé com `REC-005` (`ConnectionsSidebar.tsx`).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Sobreposição ou quebra de layout no rodapé quando colapsado | Médio | Coordenar `REC-004` e `REC-005` no mesmo lote de CSS e estados responsivos |
| Conflito de atalho `Ctrl+B` durante digitação no editor | Baixo | Capturar atalho global de forma controlada sem impedir digitação normal |
| Overflow horizontal visível durante transição de largura | Baixo | Aplicar `overflow: hidden` no trilho colapsado e renderizar `<Tooltip>` via Portal |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-002` em 17-12-2026.
- Adicionado `--sidebar-collapsed-width: 64px` em `src/renderer/styles/tokens.css` e estilos do rail compacto em `src/renderer/styles/global.css`.
- Implementado estado recolhido persistido em `localStorage` (`south.sidebar.collapsed`), atalho `Ctrl+B`/`Cmd+B`, rail de ícones com indicador de status e `<Tooltip placement="right">` em `src/renderer/components/ConnectionsSidebar.tsx`.
- Validações automatizadas aprovadas (`lint`, `typecheck`, `test` com 69/69 testes e `build`) em 17-12-2026; homologado pelo usuário via Escritório Virtual (QA) em 17-12-2026.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_004_menu_lateral_colapsavel.md](../../recursos_implementados/rec_004_menu_lateral_colapsavel.md)
- **Ideia de Origem:** [IDEIA-002: Menu Lateral de Conexões Colapsável (Modo Compacto)](../../novas_ideias/registro_ideias.md#ideia-002)
- **Requisito Funcional:** [RF-009](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
