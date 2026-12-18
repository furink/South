---
tipo: plano
rec: REC-001
titulo: Sistema Unificado de Tooltips Estilizadas (Clean/Dark)
criado: 2026-12-17
atualizado: 2026-12-17
---
# Plano de Desenvolvimento: Sistema Unificado de Tooltips Estilizadas (Clean/Dark)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico de ocorrências de `title=` em `src/renderer/` | Agente | ✅ | — |
| 2 | Implementação do componente `Tooltip.tsx` (Portal, posicionamento, acessibilidade) e estilos via tokens CSS | Agente | ✅ | — |
| 3 | Substituição integral de todos os `title=` nativos em `src/renderer/` | Agente | ✅ | — |
| 4 | Criação de testes unitários do `Tooltip` e teste anti-regressão no Vitest + execução de lint, test e build | Agente | ✅ | — |
| 5 | Testes funcionais e homologação | Usuário / Agente | ✅ | — |

## Dependências Técnicas
- `react-dom` (`createPortal`) já disponível no projeto.
- Tokens CSS de tooltip definidos em `src/renderer/styles/tokens.css`.
- Vitest e ambiente de testes configurados em `tests/`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Corte de tooltip por `overflow: hidden` em painéis/modais | Médio | Renderização obrigatória via `createPortal` em `document.body` com cálculo de coordenadas em tela |
| Tooltip vazar fora da janela em botões próximos às bordas | Baixo | Recalcular posição e inverter/ajustar deslocamento conforme largura/altura da viewport |
| Reintrodução acidental de `title="..."` nativo em futuras entregas | Médio | Adicionar teste automatizado em `tests/` que falha caso encontre `title=` em componentes de `src/renderer/` |
| Quebra de layout em botões de ícone ou áreas com `flex` | Baixo | Preservar `display` inline/compatível no wrapper ou clonar/associar refs e handlers sem alterar o fluxo visual |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-007` em 17-12-2026.
- Mapear previamente todas as ocorrências de `title=` com busca em `src/renderer/` antes de iniciar a migração.
- Não utilizar cores hardcoded; usar estritamente os tokens de `tokens.css` para garantir paridade entre Clean e Dark.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_001_tooltips_estilizadas.md](../../recursos_implementados/rec_001_tooltips_estilizadas.md)
- **Ideia de Origem:** [IDEIA-007: Sistema Unificado de Tooltips Estilizadas (Clean/Dark)](../../novas_ideias/registro_ideias.md#ideia-007)
- **Requisito Funcional:** [RF-006](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
