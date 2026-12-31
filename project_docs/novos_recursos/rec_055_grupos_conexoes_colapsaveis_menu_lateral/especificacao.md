---
tipo: especificacao
rec: REC-055
titulo: Grupos de Conexões Colapsáveis no Menu Lateral
ideia:
  - IDEIA-074
rf:
  - RF-060
status: concluido
criado: 2026-12-30
atualizado: 2026-12-30
---
# Especificação: Grupos de Conexões Colapsáveis no Menu Lateral

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-074`  
> **Requisito Funcional:** `RF-060`

## Visão Geral
Tornar os grupos de conexões no menu lateral expandido (`src/renderer/components/ConnectionsSidebar.tsx`, gerados por `groupConnections(filtered)`) recolhíveis e expansíveis individualmente, reduzindo poluição visual e rolagem quando há muitos clientes ou projetos cadastrados. O escopo completo incorpora todos os itens do refinamento de ROI aprovado para o Lote 8: persistência em `localStorage`, indicador de conexões ativas em grupos recolhidos, botão global "Recolher todos / Expandir todos", auto-expansão temporária durante a busca, auto-expansão ao selecionar externamente uma conexão, animação suave em CSS puro (`grid-template-rows`), Modo "Foco de Grupo" via `Alt+Clique` e Modo Lista Compacta (`Normal | Compacto`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-060 | Grupos de Conexões Colapsáveis e Modo Compacto no Menu Lateral | Média |

### Detalhamento Funcional
1. **Cabeçalhos de grupo colapsáveis e acessíveis:** transformar cada título de grupo gerado por `groupConnections(filtered)` em um controle `<button type="button">` acessível com `aria-expanded`, suporte completo a teclado (`Enter` e `Espaço`), ícone chevron rotativo e contagem discreta de conexões pertencentes ao grupo.
2. **Persistência da preferência em `localStorage`:** persistir os nomes dos grupos recolhidos em `localStorage` (no mesmo padrão de `SIDEBAR_COLLAPSED_STORAGE_KEY`, ex.: `south.sidebar.collapsedGroups`), com leitura defensiva para evitar falhas caso o valor armazenado esteja ausente ou inválido.
3. **Indicador de sessões ativas em grupos recolhidos:** reaproveitar o mapa `statuses` já recebido por `ConnectionsSidebar.tsx` para exibir um indicador verde discreto com contador (ex.: `● 1`) quando um grupo recolhido possuir uma ou mais conexões com status `connected`, envolvido por `Tooltip` oficial listando os nomes das conexões ativas naquele grupo.
4. **Botão global "Recolher todos / Expandir todos":** exibir um botão discreto ao lado do botão `+` no cabeçalho `Conexões (N)` quando houver 2 ou mais grupos visíveis, com `Tooltip` dinâmica refletindo a ação em 1 clique (**Recolher todos os grupos** ou **Expandir todos os grupos**).
5. **Auto-expansão temporária durante a busca:** ao digitar no campo *Filtrar conexões...*, expandir temporariamente os grupos que possuírem resultados correspondentes sem sobrescrever o conjunto salvo em `localStorage`; ao limpar a busca, restaurar fielmente o estado recolhido/expandido escolhido pelo usuário.
6. **Auto-expansão ao selecionar conexão externamente:** quando `selectedConnectionId` apontar para uma conexão pertencente a um grupo recolhido (ex.: via troca rápida de conexões irmãs da `IDEIA-073` / `REC-054` ou seleção programática), expandir automaticamente o grupo correspondente mantendo o menu lateral sincronizado com a tela principal.
7. **Animação em CSS puro (`grid-template-rows`):** animar abertura e fechamento da lista de conexões de cada grupo exclusivamente com CSS (`grid-template-rows: 1fr` → `0fr` e `overflow: hidden` no container interno), usando os tokens de transição já existentes em `src/renderer/styles/global.css`, sem medição de altura via JavaScript.
8. **Modo "Foco de Grupo" via `Alt+Clique`:** ao segurar `Alt` e clicar no cabeçalho de um grupo, recolher automaticamente todos os demais grupos visíveis e manter expandido apenas o grupo clicado, informando esse atalho de forma amigável na `Tooltip` oficial do cabeçalho.
9. **Modo Lista Compacta (`Normal | Compacto`):** oferecer um alternador de densidade discreto no topo da barra lateral (ex.: controle segmentado compacto `Normal | Compacto` ou botão alternador com `Tooltip`), reduzindo cada card de conexão de 3 linhas para 1 linha densa (`● Nome [Ambiente]`), exibindo ações rápidas no *hover* e no foco por teclado (`:focus-within`), apresentando os detalhes completos via `Tooltip` oficial reutilizando `buildConnectionTooltipData` (`src/renderer/utils/connectionRail.ts`) e persistindo a preferência de densidade em `localStorage` (ex.: `south.sidebar.density`).

## Requisitos Técnicos
- **Escopo estritamente no `renderer`:** alterações restritas a `src/renderer/components/ConnectionsSidebar.tsx`, `src/renderer/styles/global.css` e um utilitário puro dedicado (ex.: `src/renderer/utils/sidebarGroups.ts`) concentrando lógica de persistência, colapso/expansão, foco de grupo, contagem de conexões ativas e resolução do estado efetivo durante busca/seleção externa.
- **Zero alterações em `main`, `preload` ou IPC:** utiliza apenas `connections`, `statuses`, `selectedConnectionId`, `searchQuery` e utilitários existentes (`groupConnections`, `filterConnections`, `buildConnectionTooltipData`).
- **Preservação do modo rail recolhido (`isCollapsed`):** todos os novos controles de grupo e densidade aplicam-se somente à barra lateral expandida (`!isCollapsed`), mantendo o rail compacto (`REC` existente) inalterado.
- **Regras estritas do Design System:**
  - Utilizar exclusivamente tokens CSS semânticos de `src/renderer/styles/` com paridade visual e contraste AA nos modos Clean e Dark (zero cores hardcoded).
  - Proibido o uso do atributo HTML nativo `title="..."`; toda tooltip deve usar `Tooltip` (`src/renderer/components/Tooltip.tsx`).
  - Proibido o uso do elemento HTML nativo `<select>`; usar `SearchableSelect` caso haja necessidade de seleção suspensa.
- **Blindagem de detalhes técnicos na UI:** rótulos e tooltips em português claro e corporativo, sem expor chaves de armazenamento, nomes de propriedades ou jargões técnicos.
- **Testes automatizados:** cobrir regras puras (parse/serialização defensiva de `localStorage`, alternância individual, expandir/recolher todos, foco de grupo `Alt+Clique`, auto-expansão por busca sem mutar estado salvo, auto-expansão por seleção externa, contagem/listagem de conexões ativas por grupo e leitura/persistência da densidade) com testes unitários em `tests/`.

## Interface / UX
- **Cabeçalho da barra lateral (`Conexões (N)`):** manter o título e os ícones de ação (`Importar`, `+`), acrescentando o botão global **Recolher todos / Expandir todos** (visível somente com 2+ grupos) e o alternador discreto de densidade (`Normal | Compacto`) acessível por teclado e com `Tooltip` oficial.
- **Cabeçalho do grupo:** botão de largura total com chevron rotativo à esquerda, nome do grupo truncado com reticências quando longo, contador discreto de conexões e, quando recolhido com sessões abertas, badge verde compacto (`● N`) com `Tooltip` listando as conexões ativas. A `Tooltip` do cabeçalho indica a ação de clique e o atalho `Alt+Clique` para focar apenas no grupo.
- **Transição visual:** container de itens do grupo utilizando `display: grid; grid-template-rows: 1fr` (expandido) e `0fr` (recolhido) com wrapper interno `overflow: hidden` e `min-height: 0`, respeitando os tokens de duração e curva de `src/renderer/styles/global.css`.
- **Cards no modo Normal vs. Compacto:**
  - **Normal:** mantém integralmente o layout atual de 3 linhas (título/ambiente, motor/host e barra de ações).
  - **Compacto:** exibe 1 linha densa com ponto de status, nome truncado e selo de ambiente (`Dev`, `Homol`, `Prod`). As ações rápidas (conectar/desconectar, editar, duplicar, excluir) aparecem no *hover* e em `:focus-within`, enquanto a `Tooltip` oficial exibe os metadados completos (`buildConnectionTooltipData`).

## Critérios de Aceite
- [ ] Cabeçalhos de grupo colapsáveis implementados como `button` com `aria-expanded`, suporte a teclado, chevron rotativo e contagem de conexões.
- [ ] Estado dos grupos recolhidos persistido em `localStorage` com leitura defensiva.
- [ ] Indicador verde com contador e `Tooltip` listando conexões ativas exibido quando um grupo recolhido possuir conexões em status `connected`.
- [ ] Botão global **Recolher todos / Expandir todos** exibido ao lado do `+` no cabeçalho `Conexões (N)` quando houver 2 ou mais grupos, com `Tooltip` dinâmica.
- [ ] Auto-expansão temporária dos grupos com resultados durante a busca, sem sobrescrever o estado persistido.
- [ ] Auto-expansão automática do grupo quando `selectedConnectionId` mudar externamente para uma conexão de grupo recolhido (sinergia com `IDEIA-073` / `REC-054`).
- [ ] Animação de abertura/fechamento em CSS puro (`grid-template-rows: 1fr` → `0fr`) utilizando tokens de transição do Design System.
- [ ] Modo **Foco de Grupo** funcionando via `Alt+Clique` no cabeçalho do grupo, documentado na `Tooltip` oficial.
- [ ] Modo Lista Compacta (`Normal | Compacto`) com ações no *hover*/*focus-within*, `Tooltip` reutilizando `buildConnectionTooltipData` e persistência em `localStorage`.
- [ ] Modo rail recolhido (`isCollapsed`) preservado sem regressões.
- [ ] Paridade total entre modos Clean e Dark com tokens CSS semânticos, zero `<select>` nativo, zero `title=` nativo e zero vazamento de detalhes técnicos na UI.
- [ ] Testes unitários cobrindo utilitário de estado, persistência, foco de grupo, auto-expansão, sessões ativas e densidade em `tests/`.
- [ ] Validações `npm run lint`, `npm test` e `npm run build` concluídas com 0 erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `filterConnections` e `groupConnections` (`src/renderer/stores/useConnectionsStore.ts`).
- `buildConnectionTooltipData` (`src/renderer/utils/connectionRail.ts`).
- Componente oficial `Tooltip` (`src/renderer/components/Tooltip.tsx`).
- Sinergia direta com `IDEIA-073` (`REC-054` — seleção rápida de conexões irmãs).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_055_grupos_conexoes_colapsaveis_menu_lateral.md](../../recursos_implementados/rec_055_grupos_conexoes_colapsaveis_menu_lateral.md)
- **Ideia de Origem:** [IDEIA-074: Grupos de Conexões Colapsáveis no Menu Lateral](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-074)
- **Requisito Funcional:** [RF-060: Grupos de Conexões Colapsáveis no Menu Lateral](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
