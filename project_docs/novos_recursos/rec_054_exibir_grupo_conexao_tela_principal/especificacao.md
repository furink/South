---
tipo: especificacao
rec: REC-054
titulo: Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão)
ideia:
  - IDEIA-073
rf:
  - RF-059
status: concluido
criado: 2026-12-30
atualizado: 2026-12-30
---
# Especificação: Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-073`  
> **Requisito Funcional:** `RF-059`

## Visão Geral
Exibir o grupo da conexão (`ConnectionConfig.group`) de forma clara e imediata na tela principal de resumo da conexão e no cabeçalho da sessão ativa (`src/renderer/App.tsx`), eliminando ambiguidades quando existem conexões com nomes genéricos (`Dev`, `Homol`, `Prod`) em diferentes clientes ou projetos — especialmente com o menu lateral recolhido. Além da exibição contextual do grupo, o recurso incorpora as melhorias do refinamento de ROI aprovado para o Lote 8: selo semântico de ambiente, truncamento seguro com `Tooltip` oficial, alternância rápida em 1 clique entre conexões irmãs do mesmo grupo, cópia em 1 clique dos metadados principais e botão discreto **Testar** antes de abrir a sessão.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-059 | Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão) e na Sessão Ativa, com alternância rápida entre conexões irmãs, cópia de metadados e teste rápido de conectividade | Alta |

### Detalhamento Funcional
1. **Selo do grupo no cabeçalho da tela principal:** exibir o grupo (`selectedConnection.group`) como selo discreto com ícone de pasta ao lado do título principal (`<h1>`) em `.south-detail-title` (`src/renderer/App.tsx`), preservando intacta a simetria do grid de 4 cards em `.south-detail-grid` (`Servidor`, `Banco de dados`, `Usuário`, `Segurança`) sem criar um 5º card órfão.
2. **Replicação do grupo no cabeçalho da sessão ativa:** exibir o grupo também no cabeçalho da sessão ativa após conectar (`.south-session-bar` / `.south-session-meta` em `src/renderer/App.tsx`), garantindo leitura imediata do contexto (`Grupo` / nome da conexão) durante o uso do Editor SQL e do Inspetor, mesmo com o menu lateral recolhido.
3. **Selo semântico de ambiente e omissão limpa quando sem grupo:** exibir o selo semântico de ambiente (`Dev`, `Homol`, `Prod` — reutilizando os tokens e classes de `REC-024`: `.south-env-tag`, `.south-env-development`, `.south-env-staging`, `.south-env-production`) ao lado do selo do grupo; quando o campo `group` estiver vazio ou contiver apenas espaços em branco, omitir completamente o selo do grupo, mantendo o cabeçalho limpo.
4. **Truncamento seguro com `Tooltip` oficial:** aplicar reticências (`overflow: hidden; text-overflow: ellipsis; white-space: nowrap`) em nomes extensos de grupo e envolver o selo com o componente oficial `Tooltip` (`src/renderer/components/Tooltip.tsx` — proibido usar atributo HTML nativo `title`) exibindo o nome completo do grupo.
5. **Alternância rápida em 1 clique entre conexões irmãs do mesmo grupo:** quando houver outras conexões pertencentes ao mesmo grupo em `useConnectionsStore`, permitir clicar no selo do grupo (ou em pílulas/menu compacto de conexões irmãs) para alternar em 1 clique entre ambientes do mesmo cliente ou projeto (`Dev` → `Homol` → `Prod`) via `selectConnection`, sem IPC adicional. Esta seleção integra-se diretamente à auto-expansão de grupos da `IDEIA-074` (`REC-055`).
6. **Cópia em 1 clique dos metadados em `.south-detail-grid`:** permitir clicar nos valores dos cards `Servidor`, `Banco de dados` e `Usuário` para copiar rapidamente o conteúdo para a área de transferência, acompanhado de `Tooltip` estilizada indicando a ação de cópia e feedback visual discreto de confirmação (`Copiado`).
7. **Botão discreto "Testar" na tela principal:** adicionar botão discreto **Testar** ao lado de **Editar** em `.south-detail-actions`, reutilizando `testConnection` de `useConnectionsStore` para validar conectividade e VPN antes de abrir a sessão. Exibir estado de carregamento e resultado inline em linguagem corporativa amigável (sucesso com latência em ms ou mensagem clara de erro).

## Requisitos Técnicos
- **Escopo estritamente no `renderer`:** alterações restritas a `src/renderer/App.tsx`, `src/renderer/styles/global.css` e um utilitário puro dedicado (ex.: `src/renderer/utils/connectionDetails.ts`) para resolução de conexões irmãs, normalização do nome do grupo e formatação de valores copiáveis.
- **Zero alterações em `main`, `preload` ou IPC:** os dados (`ConnectionConfig.group`, `environment`, `host`, `port`, `database`, `username`) e as ações (`selectConnection`, `testConnection`) já estão disponíveis no *renderer* via `useConnectionsStore`.
- **Regras estritas do Design System:**
  - Utilizar exclusivamente tokens CSS semânticos de `src/renderer/styles/` garantindo paridade visual e contraste AA nos temas Clean e Dark (nenhuma cor hardcoded).
  - Proibido o uso do atributo HTML nativo `title="..."`; toda tooltip deve utilizar `Tooltip` (`src/renderer/components/Tooltip.tsx`).
  - Proibido o uso do elemento HTML nativo `<select>`; qualquer seleção deve utilizar `SearchableSelect` quando aplicável.
- **Blindagem de detalhes técnicos na UI:** rótulos, tooltips, feedbacks de cópia e mensagens de teste de conexão devem utilizar exclusivamente linguagem corporativa, clara e amigável em pt-BR, sem expor propriedades internas, stack traces ou jargões de programação.
- **Testes automatizados:** cobrir as funções puras do utilitário (resolução e ordenação de conexões irmãs, omissão de grupo vazio, valores copiáveis de metadados) com testes unitários em `tests/`.

## Interface / UX
- **Cabeçalho desconectado (`.south-detail-header` / `.south-detail-title`):** exibir o ícone da conexão, o título principal (`<h1>`), o selo discreto do grupo (ícone de pasta + nome truncado com `Tooltip`) quando preenchido e o selo semântico de ambiente (`Dev`, `Homol`, `Prod`). Se existirem conexões irmãs no mesmo grupo, o selo do grupo atua como acionador visual discreto (acessível por teclado) para alternância rápida entre as conexões irmãs com destaque da conexão atual.
- **Barra da sessão ativa (`.south-session-bar` / `.south-session-meta`):** replicar o selo do grupo (com truncamento e `Tooltip` oficial) e o selo semântico de ambiente junto ao indicador de status conectado e ao nome da conexão.
- **Grade de metadados (`.south-detail-grid`):** manter exatamente os 4 cards (`Servidor`, `Banco de dados`, `Usuário`, `Segurança`). Os cards `Servidor`, `Banco de dados` e `Usuário` apresentam indicação visual sutil no *hover*/*focus* e confirmação temporária ao copiar (`Copiado`), com `Tooltip` informativa.
- **Ações da tela principal (`.south-detail-actions`):** incluir o botão discreto **Testar** ao lado de **Editar** e **Conectar**. Durante o teste, o botão exibe estado de carregamento e desabilita cliques duplicados; ao concluir, apresenta feedback visual inline (sucesso com latência ou erro amigável).
- **Acessibilidade e teclado:** elementos interativos implementados como `<button type="button">` com estados de foco visíveis via tokens CSS e fechamento com `Escape` caso seja usado popover/menu de conexões irmãs.

## Critérios de Aceite
- [ ] Selo do grupo com ícone de pasta exibido ao lado do título em `.south-detail-title`, preservando o grid de 4 cards em `.south-detail-grid`.
- [ ] Grupo replicado no cabeçalho da sessão ativa (`.south-session-bar`) após conectar.
- [ ] Selo semântico de ambiente (`Dev`, `Homol`, `Prod`) exibido ao lado do grupo e omissão limpa do selo do grupo quando vazio.
- [ ] Truncamento com reticências e `Tooltip` oficial (sem atributo nativo `title`) para nomes extensos de grupo.
- [ ] Alternância rápida em 1 clique entre conexões irmãs do mesmo grupo via `selectConnection`, sem IPC adicional.
- [ ] Cópia em 1 clique dos metadados (`Servidor`, `Banco de dados`, `Usuário`) em `.south-detail-grid` com `Tooltip` e feedback visual (`Copiado`).
- [ ] Botão discreto **Testar** ao lado de **Editar** reutilizando `testConnection` com feedback visual de sucesso/erro amigável antes da conexão.
- [ ] Paridade total entre modos Clean e Dark com tokens CSS semânticos, zero `<select>` nativo, zero `title=` nativo e zero vazamento de detalhes técnicos na UI.
- [ ] Testes unitários cobrindo utilitário de conexões irmãs, normalização de grupo e valores copiáveis em `tests/`.
- [ ] Validações `npm run lint`, `npm test` e `npm run build` concluídas com 0 erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `ConnectionConfig.group` e metadados de conexão (`src/shared/database.ts`).
- `useConnectionsStore` (`selectConnection`, `testConnection` em `src/renderer/stores/useConnectionsStore.ts`).
- Componente oficial `Tooltip` (`src/renderer/components/Tooltip.tsx`).
- Tokens visuais de ambiente (`REC-024`: `.south-env-tag`, `--env-dev`, `--env-staging`, `--env-prod`).
- Sinergia com `IDEIA-074` (`REC-055` — auto-expansão de grupo recolhido ao selecionar externamente uma conexão irmã).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_054_exibir_grupo_conexao_tela_principal.md](../../recursos_implementados/rec_054_exibir_grupo_conexao_tela_principal.md)
- **Ideia de Origem:** [IDEIA-073: Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-073)
- **Requisito Funcional:** [RF-059](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
