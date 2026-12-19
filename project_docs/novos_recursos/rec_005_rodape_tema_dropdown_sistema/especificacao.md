---
tipo: especificacao
rec: REC-005
titulo: Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema
ideia:
  - IDEIA-003
rf:
  - RF-010
status: concluido
criado: 2026-12-17
atualizado: 2026-12-17
---
# Especificação: Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-003`  
> **Requisito Funcional:** `RF-010`

## Visão Geral
Reposicionar o controle de tema do cabeçalho superior (`TitleBar.tsx`) para o rodapé do menu lateral de conexões (`ConnectionsSidebar.tsx`), adotando um seletor segmentado (`Clean | Dark | Auto`), e adicionar logo abaixo o botão com marca do South + versão (`South vX.Y.Z`) que abre um menu dropdown para cima com as entradas **Configurações** e **Novidades da Versão**.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-010 | Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema | Média |

## Requisitos Técnicos
- **Limpeza da `TitleBar.tsx`:**
  - Remover o botão isolado de alternância de tema da barra superior, deixando nela apenas o botão **Nova Conexão** e os controles da janela.
- **Seletor Segmentado de Tema no Rodapé (`ConnectionsSidebar.tsx`):**
  - Exibir controle segmentado de 3 opções (`Clean`, `Dark`, `Auto`) com ícones (`Sun`, `Moon`, `Clock`/`Monitor`) no rodapé da barra lateral, conectado ao `useThemeStore` (`REC-006`).
  - No modo colapsado (`REC-004`), adaptar o controle de tema para um botão compacto que cicla ou indica o modo atual com `<Tooltip>` estilizada, sem quebrar a largura de `64px`.
- **Botão de Marca + Menu Dropdown do Sistema:**
  - Abaixo do seletor de tema (e acima do botão de recolher/expandir do `REC-004`), exibir botão compacto com `<SouthLogo size={18} />` (`REC-002`) e texto `South v{version}` (vindo de `AppInfo.version`), recolhendo para apenas o ícone quando a barra estiver colapsada.
  - Ao clicar, abrir menu dropdown posicionado para cima contendo:
    - **Configurações** (ícone `Settings` do `lucide-react`)
    - **Novidades da Versão** (ícone `Megaphone` do `lucide-react`)
  - Enquanto a tela dedicada de Configurações (`IDEIA-026`) e o Modal de Novidades não estiverem implementados, clicar nas entradas deve fechar o dropdown e exibir feedback amigável não intrusivo (ex.: aviso discreto em linguagem funcional *"Em breve: Configurações do sistema"* / *"Em breve: Novidades da versão"*), sem jargões técnicos.
  - Fechar o dropdown automaticamente ao clicar fora ou pressionar `Escape`.
- **Tokens CSS:**
  - Estilizar o dropdown exclusivamente com `--color-dropdown-bg`, `--color-dropdown-border`, `--color-dropdown-shadow`, `--color-surface-hover` e demais tokens de `tokens.css` (Clean, Dark e Dev).

## Interface / UX
- Manter coerência visual com o rodapé do GruppeDesktop e blindagem estrita contra detalhes técnicos na UI.
- Toda dica visual de botões compactos deve usar `<Tooltip>` (`REC-001`).

## Critérios de Aceite
- [x] Botão de alternância de tema removido da `TitleBar.tsx`.
- [x] Seletor segmentado `Clean | Dark | Auto` funcional no rodapé da barra lateral (expandida e compacta).
- [x] Botão `South vX.Y.Z` com `<SouthLogo />` abrindo menu dropdown para cima com **Configurações** e **Novidades da Versão**.
- [x] Fechamento do dropdown por clique externo e tecla `Escape`, e feedback amigável temporário ao acionar itens em construção.
- [x] Validações de `npm run lint`, `npm test` e `npm run build` com 0 erros.
- [x] Homologação aprovada pelo usuário.

## Dependências
- `REC-001` (`Tooltip`), `REC-002` (`SouthLogo`), `REC-004` (modo colapsável da barra lateral) e `REC-006` (modo `auto` no `useThemeStore`).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_005_rodape_tema_dropdown_sistema.md](../../recursos_implementados/rec_005_rodape_tema_dropdown_sistema.md)
- **Ideia de Origem:** [IDEIA-003: Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema](../../novas_ideias/registro_ideias.md#ideia-003)
- **Requisito Funcional:** [RF-010](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
