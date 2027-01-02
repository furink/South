---
tipo: plano
rec: REC-055
titulo: Grupos de Conexões Colapsáveis no Menu Lateral
criado: 2026-12-30
atualizado: 2026-12-30
---
# Plano de Desenvolvimento: Grupos de Conexões Colapsáveis no Menu Lateral

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação funcional, requisitos e critérios de aceite | AGT-003 (Helena Spec) | ✅ | — |
| 2 | Criação do utilitário puro (`src/renderer/utils/sidebarGroups.ts`) para persistência, colapso/expansão, foco de grupo, auto-expansão por busca/seleção, contagem de sessões ativas e densidade, com testes unitários em `tests/` | AGT-001 (Alex Builder) | ⬜ | Baixa |
| 3 | Implementação em `src/renderer/components/ConnectionsSidebar.tsx` (cabeçalhos colapsáveis, badge de ativas, botão global, `Alt+Clique`, modo compacto) e estilos/animação `grid-template-rows` em `src/renderer/styles/global.css` | AGT-001 / AGT-005 | ⬜ | Baixa |
| 4 | Validação técnica (`npm run lint`, `npm test`, `npm run build`), auditoria de regras estritas (`Tooltip`, tokens CSS, blindagem de UI) e transição para `🧪 Em Testes` | AGT-002 (Sofia Auditore) | ⬜ | Baixa |
| 5 | Execução do roteiro de testes e homologação pelo usuário | Usuário / Agente | ⬜ | — |

## Dependências Técnicas
- `localStorage` do navegador/Electron com leitura e escrita defensivas.
- `buildConnectionTooltipData` (`src/renderer/utils/connectionRail.ts`) para reutilizar o conteúdo rico da tooltip no Modo Lista Compacta.
- `Tooltip` (`src/renderer/components/Tooltip.tsx`).
- Ícones `lucide-react` (`ChevronDown`/`ChevronRight`, `ChevronsDownUp`/`ChevronsUpDown`, `Rows3`/`AlignJustify` ou equivalentes já disponíveis).
- Tokens de transição e cores em `src/renderer/styles/global.css`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Conteúdo corrompido ou indisponível no `localStorage` | Baixo | Envolver leitura/escrita em `try/catch`, validar tipo (array de strings / enum de densidade) e usar fallback seguro (todos expandidos / modo `normal`) |
| Busca sobrescrevendo inadvertidamente os grupos recolhidos salvos | Médio | Derivar em memória quais grupos estão visivelmente expandidos durante a busca ativa, sem alterar o estado persistido |
| Ações rápidas inacessíveis por teclado no Modo Lista Compacta | Médio | Revelar a barra de ações tanto em `:hover` quanto em `:focus-within` e manter acessibilidade de foco por `Tab` |
| Conflito visual ou regressão no modo rail recolhido (`isCollapsed`) | Baixo | Renderizar cabeçalhos colapsáveis, botão global e alternador de densidade exclusivamente quando `!isCollapsed` |
| Chaves órfãs após renomeação ou exclusão de grupos | Baixo | Ignorar nomes de grupos inexistentes ao computar o estado efetivo e ao executar "Recolher todos / Expandir todos" |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-074` no **Lote 8** do pacote v3 ([2026-12-29_pacote_atualizacoes_v3.md](../../historico_harness/2026-12-29_pacote_atualizacoes_v3.md)).
- Possui sinergia direta com `IDEIA-073` (`REC-054`): a seleção externa de uma conexão irmã expande automaticamente o grupo recolhido no menu lateral.
- **Restrições obrigatórias para a etapa de implementação:** sem `title=` nativo, sem `<select>` nativo, sem cores hardcoded e sem alterações em `src/main/`, `src/preload/` ou contratos IPC.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_055_grupos_conexoes_colapsaveis_menu_lateral.md](../../recursos_implementados/rec_055_grupos_conexoes_colapsaveis_menu_lateral.md)
- **Ideia de Origem:** [IDEIA-074: Grupos de Conexões Colapsáveis no Menu Lateral](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-074)
- **Requisito Funcional:** [RF-060: Grupos de Conexões Colapsáveis no Menu Lateral](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
