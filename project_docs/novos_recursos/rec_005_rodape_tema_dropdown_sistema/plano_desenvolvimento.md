---
tipo: plano
rec: REC-005
titulo: Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema
criado: 2026-12-17
atualizado: 2026-12-17
---
# Plano de Desenvolvimento: Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Remoção do seletor de tema da `TitleBar.tsx` e repasse de `appVersion` via `App.tsx` | Agente | ✅ | — |
| 3 | Implementação do rodapé com seletor `Clean \| Dark \| Auto`, botão `<SouthLogo />` + versão e menu dropdown em `ConnectionsSidebar.tsx` | Agente | ✅ | — |
| 4 | Estilização com tokens CSS e testes (`lint`, `test`, `build`) | Agente | ✅ | — |
| 5 | Testes funcionais e homologação | Usuário / Agente | ✅ | — |

## Dependências Técnicas
- `useThemeStore.ts` estendido para `'clean' | 'dark' | 'auto'` (`REC-006`).
- `SouthLogo.tsx` (`REC-002`) e `Tooltip.tsx` (`REC-001`).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Dropdown cortado por `overflow` da barra lateral | Médio | Garantir posicionamento com `z-index` adequado e sem recorte no container do rodapé |
| Menu aberto após seleção ou clique fora | Baixo | Listeners de `mousedown` externo e `keydown` (`Escape`) com limpeza no unmount |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-003` em 17-12-2026.
- Removido o alternador de tema da `src/renderer/components/TitleBar.tsx` e conectado `appVersion` em `src/renderer/App.tsx`.
- Implementado no rodapé da `ConnectionsSidebar.tsx` o seletor segmentado `Clean | Dark | Auto` (com variação compacta no modo recolhido), o botão `<SouthLogo />` + `South v{version}` e o menu dropdown para cima com **Configurações** e **Novidades da Versão**, fechamento por clique fora/`Escape` e aviso amigável temporário.
- Validações automatizadas aprovadas (`lint`, `typecheck`, `test` com 69/69 testes e `build`) em 17-12-2026; homologado pelo usuário via Escritório Virtual (QA) em 17-12-2026.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_005_rodape_tema_dropdown_sistema.md](../../recursos_implementados/rec_005_rodape_tema_dropdown_sistema.md)
- **Ideia de Origem:** [IDEIA-003: Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema](../../novas_ideias/registro_ideias.md#ideia-003)
- **Requisito Funcional:** [RF-010](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
