---
tipo: testes
rec: REC-055
titulo: Grupos de Conexões Colapsáveis no Menu Lateral
ideia:
  - IDEIA-074
rf:
  - RF-060
status_homologacao: homologado
inicio_testes: 2026-12-30
conclusao_testes: 2026-12-30
atualizado: 2026-12-30
---
# Plano e Registro de Testes: Grupos de Conexões Colapsáveis no Menu Lateral

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron` — 0 erros)
- [x] Compilação React Renderer (`npm run build:renderer` — 0 erros)
- [x] Análise Estática ESLint (`npm run lint` — 0 erros)
- [x] Suíte de Testes Unitários Vitest (`npm test` — 61 arquivos, 586/586 aprovados; `tests/sidebarGroups.test.ts` 9/9)
- [x] Auditoria de regras de UI e segurança (zero `title=` nativo em JSX, zero `<select>` nativo, animação CSS pura `grid-template-rows: 1fr` → `0fr`, uso de `Tooltip` oficial e tokens CSS semânticos)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Passos e Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Cabeçalhos de grupo colapsáveis e acessibilidade | Clicar no cabeçalho de um grupo na barra lateral expandida e também testar com `Enter` e `Espaço`. Confirmar alternância suave (chevron rotativo), atributo `aria-expanded` coerente e contagem discreta de conexões no grupo. | ✅ Aprovado |
| CT-02 | Persistência da preferência | Recolher um ou mais grupos, recarregar ou reabrir o aplicativo. Confirmar que os mesmos grupos permanecem recolhidos e os demais expandidos. | ✅ Aprovado |
| CT-03 | Indicador de sessões ativas em grupo recolhido | Conectar a pelo menos uma conexão de um grupo e depois recolher esse grupo. Confirmar badge verde discreto com o número de conexões ativas (`● N`) e `Tooltip` oficial listando os nomes das conexões conectadas naquele grupo. | ✅ Aprovado |
| CT-04 | Botão global "Recolher todos / Expandir todos" | Com 2 ou mais grupos visíveis, acionar o botão global ao lado do `+` no cabeçalho `Conexões (N)`. Confirmar recolhimento/expansão de todos os grupos em 1 clique e `Tooltip` dinâmica conforme o estado. | ✅ Aprovado |
| CT-05 | Auto-expansão temporária durante a busca | Com grupos recolhidos, digitar um termo no campo *Filtrar conexões...*. Confirmar que apenas os grupos com correspondências se expandem temporariamente; ao limpar a busca, confirmar restauração fiel do estado recolhido/expandido anterior. | ✅ Aprovado |
| CT-06 | Auto-expansão ao selecionar externamente (`REC-054`) | Recolher um grupo contendo uma conexão irmã e alternar para ela pela tela principal (`REC-054`). Confirmar que o grupo correspondente no menu lateral é expandido automaticamente. | ✅ Aprovado |
| CT-07 | Animação suave em CSS puro | Abrir e fechar grupos repetidamente. Confirmar transição fluida via CSS (`grid-template-rows`) sem saltos bruscos ou cortes de conteúdo. | ✅ Aprovado |
| CT-08 | Modo "Foco de Grupo" via `Alt+Clique` | Segurar `Alt` e clicar no cabeçalho de um grupo com outros grupos expandidos. Confirmar que apenas o grupo clicado permanece expandido e todos os demais são recolhidos, e que a `Tooltip` do cabeçalho menciona o atalho. | ✅ Aprovado |
| CT-09 | Modo Lista Compacta (`Normal \| Compacto`) | Alternar entre **Normal** e **Compacto** no topo da barra lateral. No modo Compacto, confirmar exibição em 1 linha (`● Nome [Ambiente]`), ações rápidas no *hover* e foco por teclado (`:focus-within`), `Tooltip` com metadados completos e persistência ao recarregar. | ✅ Aprovado |
| CT-10 | Preservação do modo rail recolhido e temas Clean/Dark | Recolher a barra lateral (`isCollapsed`) confirmando ausência de regressões no rail compacto. Alternar entre Clean e Dark verificando contraste AA, legibilidade e ausência de termos técnicos internos. | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 30-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 10 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_055_grupos_conexoes_colapsaveis_menu_lateral.md](../../recursos_implementados/rec_055_grupos_conexoes_colapsaveis_menu_lateral.md)
- **Ideia de Origem:** [IDEIA-074: Grupos de Conexões Colapsáveis no Menu Lateral](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-074)
- **Requisito Funcional:** [RF-060: Grupos de Conexões Colapsáveis no Menu Lateral](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
