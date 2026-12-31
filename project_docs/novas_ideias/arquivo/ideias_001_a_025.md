# Arquivo de Ideias — GruppeDesktop (Faixa 001 a 025)

> **Criado em:** 09-11-2026  
> **Última atualização:** 2026-12-31  
> **Versão:** 1.0  
> **Status das Ideias:** Ideias concluídas ou descartadas (histórico consolidado)

---

### IDEIA-001: Atualização Automática Multiplataforma (Auto-Update via GitHub Releases)

- **Status:** 🚀 Promovida (branch: `feature/pacote-atualizacoes-v1`, concluída como `REC-010`)
- **Prioridade:** Média
- **Complexidade:** Média
- **Esforço:** 🧠 High
- **Data de Registro:** 16-12-2026

**Descrição:**
Implementar verificação, download e instalação de novas versões do South diretamente das GitHub Releases públicas usando `electron-updater` (`provider: "github"`). No Windows (NSIS) e Linux (AppImage), o download e a reinicialização ocorrem automaticamente via `quitAndInstall()`. No macOS sem conta Apple Developer paga, adotar o fluxo híbrido: descoberta via `latest-mac.yml`, download direto em stream do instalador `.dmg` para `~/Downloads` com progresso em tempo real, remoção de quarentena (`xattr -cr`) e abertura guiada via `shell.openPath()` + `shell.showItemInFolder()`.

**Motivação:**
Manter os usuários sempre na versão mais recente do South com correções e melhorias sem exigir acompanhamento manual da página de releases, aproveitando a infraestrutura de repositório público e os artefatos (`latest*.yml`, instaladores e `.blockmap`) já preparados no workflow `.github/workflows/release.yml`.

**Impacto Esperado:**
Redução de atrito na adoção de novas versões em Windows, Linux e macOS, experiência nativa e segura (sem exigir backend próprio nem autenticação de token) e base pronta para eventual evolução com assinatura Apple Developer e notarização.

**Notas da Discussão:**
- Repositório público no GitHub permite usar `provider: "github"` (`owner: "furink"`, `repo: "South"`) no bloco `build.publish` do `package.json`, eliminando backend próprio e autenticação por token.
- No macOS, usar `fetch` nativo do Node 22 + streams para baixar o `.dmg` diretamente da release pública (evitando dependência extra como `axios`), com guarda para impedir atualização quando executado de `/Volumes/`.
- Configurar `build/entitlements.mac.plist` e `build/entitlements.mac.inherit.plist` e manter assinatura condicional via `CSC_LINK` e `CSC_KEY_PASSWORD` no `.github/workflows/release.yml`.
- Proteções recomendadas: ativação apenas com `app.isPackaged`, comparação SemVer explícita, checagem inicial após o boot e periódica a cada 4 horas, timeout de download e desativação de `allowDowngrade`/`allowPrerelease`.
- Integração visual direta com a página de Configurações (`IDEIA-026`, seção **Geral**) por meio do card dedicado **Atualizações do Aplicativo**, exibindo badges de *Versão Atual* e *Última verificação*, banner de status/progresso e botão **Verificar Atualizações** (além do atalho no rodapé do menu de configurações).

**Próximos Passos:**
- Promover para recurso (`REC-001`) quando priorizado no roadmap.
- Definir contratos IPC e componente visual de notificação/progresso seguindo o Design System (modos Clean e Dark) sem exposição de detalhes técnicos na UI.

---

### IDEIA-002: Menu Lateral de Conexões Colapsável (Modo Compacto)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v1`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 16-12-2026

**Descrição:**
Adicionar botão de recolher/expandir (`<` / `>`) no rodapé do menu lateral de conexões do South, permitindo alternar entre a visualização completa atual e uma barra lateral compacta (rail de ícones), inspirada no comportamento do GruppeDesktop. No modo compacto, cada conexão é exibida por seu ícone com indicador visual de status (conectada/desconectada) e tooltip informativo ao passar o mouse (nome, ambiente, motor e host), além de atalho compacto para criar nova conexão.

**Motivação:**
Ampliar a área útil horizontal para o Navegador de Objetos, Editor SQL e Grade de Resultados quando o usuário já estiver conectado e trabalhando em consultas, sem perder acesso rápido para alternar entre conexões.

**Impacto Esperado:**
Melhor aproveitamento de tela (especialmente em notebooks e monitores menores), transição fluida entre modos e persistência da preferência do usuário entre sessões.

**Notas da Discussão:**
- Referência visual baseada no menu lateral colapsável do GruppeDesktop (botão discreto `<` para recolher e `>` com tooltip "Expandir menu lateral" no rodapé).
- Deve manter paridade total com os modos Clean e Dark usando exclusivamente tokens CSS do Design System.
- Preparar o rodapé do menu lateral para acomodar futuramente o seletor de tema e o menu dropdown de opções (ideia subsequente).

**Próximos Passos:**
- Definir largura do modo compacto, comportamento do tooltip das conexões e atalho de teclado opcional (ex.: `Ctrl+B`) na fase de especificação.

---

### IDEIA-003: Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v1`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 16-12-2026

**Descrição:**
Reposicionar o seletor de tema (`Clean`, `Dark` e `Auto`) para o canto inferior esquerdo (rodapé do menu lateral de conexões), seguindo o padrão visual do GruppeDesktop, e adicionar logo abaixo um botão com o ícone do South e a versão atual do aplicativo (ex.: `South v1.0.0`, recolhendo para apenas o ícone quando o menu lateral estiver colapsado). Ao clicar nesse botão, abrir um menu dropdown para cima contendo inicialmente as entradas **Configurações** (ícone de engrenagem `Settings`) e **Novidades da Versão** (ícone de megafone `Megaphone`), inicialmente como entradas estruturais preparadas para as funcionalidades futuras.

**Motivação:**
Limpar a barra superior do aplicativo, centralizar preferências globais e informações da versão em um ponto previsível da interface e manter consistência visual com o padrão consolidado no GruppeDesktop.

**Impacto Esperado:**
Interface mais limpa e organizada, acesso rápido ao modo de tema (`Clean`, `Dark` e `Auto`) e base pronta para acoplar as telas de Configurações e Modal de Novidades da Versão sem retrabalho de layout.

**Notas da Discussão:**
- Posicionamento confirmado no **canto inferior esquerdo** (rodapé do menu lateral), acima do controle de recolher/expandir (`IDEIA-002`).
- Gatilho do dropdown adaptado ao contexto do South (sem perfil de usuário autenticado): botão compacto com ícone do South + versão (`South vX.Y.Z`) e indicador de abertura.
- Entradas iniciais no dropdown sem implementação funcional imediata: **Configurações** (mesmo ícone de engrenagem do GruppeDesktop) e **Novidades da Versão** (mesmo ícone de megafone do GruppeDesktop).
- No modo colapsado da barra lateral (`IDEIA-002`), o seletor segmentado de tema pode ser ocultado ou acessível pelo menu/ícone, mantendo o botão do ícone do South visível no rodapé.
- Garantir aderência integral aos tokens CSS (Clean e Dark) e blindagem de termos técnicos na UI.

**Próximos Passos:**
- Definir comportamento das entradas placeholder até que Configurações e Novidades da Versão sejam implementadas (ex.: aviso amigável de recurso em breve ou desabilitação visual clara).
- Alinhar a promoção em conjunto com `IDEIA-002` pela sinergia direta no rodapé do menu lateral.

---

### IDEIA-004: Identidade Visual e Conjunto Completo de Ícones do South

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v1`)
- **Prioridade:** Alta
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 16-12-2026

**Descrição:**
Criar e aplicar a identidade visual oficial do South baseada no **Conceito A** aprovado (losango direcional combinando anéis curvos de banco de dados em gradiente azul royal `#0047BB` → `#4D8EFF` com ponta Sul iluminada em ciano `#38BDF8`, conforme referência em [ideia_004_conceito_a.jpg](../referencias/ideia_004_conceito_a.jpg)). Produzir o vetor mestre e o conjunto completo de ícones multiplataforma cobrindo todas as superfícies do sistema operacional e da interface: Janela (`BrowserWindow`), Barra de Tarefas, System Tray, Menu Iniciar, instaladores (`electron-builder`), TitleBar e botão do rodapé do menu lateral (`IDEIA-003`).

**Motivação:**
Dar identidade própria e acabamento profissional ao South desde as primeiras versões públicas, replicando o nível de integração visual alcançado no GruppeDesktop em todos os pontos de contato do sistema operacional.

**Impacto Esperado:**
Reconhecimento imediato do aplicativo na Barra de Tarefas, Menu Iniciar e System Tray (mesmo lado a lado com o GruppeDesktop), coerência visual entre modos Clean e Dark e pacotes de release (Windows, Linux e macOS) já distribuídos com ícone oficial.

**Notas da Discussão:**
- Conceito aprovado pelo usuário: **Conceito A (Bússola Sul + Camadas de Banco)** — protótipo salvo em `project_docs/novas_ideias/referencias/ideia_004_conceito_a.jpg`.
- Estratégia de legibilidade em duas variantes ópticas a partir do mesmo vetor: versão completa (`32px` a `512px`) para Barra de Tarefas, Menu Iniciar, Janela e instaladores, e versão simplificada (`16px`) com espaçamento levemente mais aberto nos anéis para nitidez na System Tray e micro-ícones.
- Artefatos previstos no diretório `build/` e `src/renderer/`: vetor mestre, `.ico` multi-resolução (`16px` a `256px` para Windows/NSIS), `.icns` (macOS), `.png` (`256px`/`512px` para Linux), ícone dedicado para System Tray (`16px`/`32px`) e componente de marca na interface.
- Integrar a configuração de ícones no `electron-builder` (`package.json`) e no `BrowserWindow` / `Tray` (`src/main/index.ts`).

**Próximos Passos:**
- Promover para recurso no pacote inicial de identidade/UI junto com `IDEIA-002` e `IDEIA-003`.
- Vetorizar o Conceito A em `build/` e validar visualmente em fundos claros e escuros nas resoluções `16px`, `32px`, `48px` e `256px`.

---

### IDEIA-005: Modo de Tema Automático por Horário do Dia (Clean/Dark)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v1`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 16-12-2026

**Descrição:**
Estender o gerenciamento de tema do South (`useThemeStore`) para suportar o modo **Auto** além de **Clean** e **Dark**, alternando automaticamente a aparência do aplicativo com base na hora local do dispositivo: **modo Clean das 08:00 às 17:59** (`08:00` a `18:00`) e **modo Dark das 18:00 às 07:59**. A alternância deve ocorrer em tempo real mesmo com o aplicativo aberto durante a virada de horário (incluindo retorno de suspensão/hibernação do sistema operacional).

**Motivação:**
Replicar o comportamento já consolidado no GruppeDesktop e oferecer maior conforto visual ao longo da jornada de trabalho, mantendo alta legibilidade diurna no modo Clean e reduzindo fadiga ocular no período noturno com o modo Dark, sem exigir troca manual diária.

**Impacto Esperado:**
Experiência mais ergonômica para uso prolongado do cliente de banco de dados e integração natural com o seletor segmentado `Clean | Dark | Auto` planejado na `IDEIA-003`.

**Notas da Discussão:**
- Hoje `src/renderer/stores/useThemeStore.ts` suporta apenas `'clean' | 'dark'`; será estendido para separar a preferência escolhida (`'clean' | 'dark' | 'auto'`) do tema efetivamente resolvido (`'clean' | 'dark'`).
- Regra de horário inicial: `08:00 <= horaAtual < 18:00` → `Clean`; caso contrário → `Dark`.
- Usar verificação periódica leve (ex.: a cada 60 segundos ou evento de visibilidade da janela) para garantir transição pontual mesmo após o computador voltar de suspensão.
- Sinergia direta com `IDEIA-003` (seletor `Clean | Dark | Auto` no rodapé do menu lateral) e possibilidade futura de tornar os horários (`08:00` / `18:00`) personalizáveis na tela de Configurações.

**Próximos Passos:**
- Promover preferencialmente junto com `IDEIA-003` para entregar o seletor `Clean | Dark | Auto` já funcional.
- Cobrir a lógica de resolução por horário e transições de borda (`07:59`, `08:00`, `17:59`, `18:00`) com testes unitários no Vitest.

---

### IDEIA-006: Explorador de Objetos no Painel Lateral Direito Ocultável

- **Status:** 🚀 Promovida (branch: `feature/pacote-atualizacoes-v1`, concluída como `REC-007`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 16-12-2026

**Descrição:**
Reposicionar o painel **Explorador de Objetos** (`Objetos`) da esquerda para o **lado direito** da área de trabalho da conexão ativa e adicionar controle dedicado para **ocultar e exibir** o painel (em estilo semelhante ao painel lateral direito recolhível de ambientes de desenvolvimento modernos). Quando oculto, o Editor SQL e a Grade de Resultados expandem automaticamente para ocupar toda a largura disponível; o estado (aberto/oculto) deve ser persistido localmente entre sessões.

**Motivação:**
Eliminar o empilhamento de duas barras laterais na esquerda (Menu de Conexões + Explorador de Objetos), que comprime a área de edição SQL e visualização de resultados, proporcionando um layout em três colunas mais equilibrado (Conexões à esquerda, Editor/Resultados ao centro e Objetos à direita).

**Impacto Esperado:**
Ganho imediato de ergonomia e área útil para consultas e grades largas, transição fluida ao recolher o explorador durante análise de dados e melhor organização visual do workspace.

**Notas da Discussão:**
- Layout resultante da área de trabalho: **Esquerda** = Menu Lateral de Conexões (colapsável via `IDEIA-002`) | **Centro** = Editor SQL + Grade de Resultados | **Direita** = Explorador de Objetos (ocultável/exibível).
- Incluir botão discreto de alternância (ex.: ícone `PanelRightClose` / `PanelRightOpen`) na barra superior do workspace da conexão e/ou no próprio cabeçalho do painel `Objetos`, além de atalho de teclado opcional.
- Considerar também borda redimensionável (splitter) para o painel direito caso seja desejado ajustar a largura conforme nomes extensos de tabelas/esquemas.
- Manter aderência integral aos tokens CSS (modos Clean e Dark).

**Próximos Passos:**
- Promover junto com o pacote de melhorias de layout/navegação (`IDEIA-002`, `IDEIA-003`).
- Definir largura padrão, largura mínima/máxima e atalho de teclado na fase de especificação.

---

### IDEIA-007: Sistema Unificado de Tooltips Estilizadas (Clean/Dark)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v1`)
- **Prioridade:** Alta
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 17-12-2026

**Descrição:**
Criar um componente global reutilizável de Tooltip alinhado à identidade visual do South (inspirado no GruppeDesktop), com renderização via Portal (`createPortal`) para evitar cortes por `overflow: hidden`, posicionamento inteligente com ajuste automático às bordas da janela, atraso suave de exibição e suporte completo aos modos Clean e Dark exclusivamente via tokens CSS (`--color-surface`, `--color-border`, `--color-text-primary`, `--shadow-md`, `--radius-lg`). Substituir 100% das ocorrências atuais do atributo HTML nativo `title` em `src/renderer/` pelo novo componente.

**Motivação:**
Eliminar as tooltips nativas do navegador/sistema operacional, que quebram a identidade visual do South (especialmente no modo Dark) e não seguem o padrão de acabamento do GruppeDesktop.

**Impacto Esperado:**
Coesão visual total em toda a interface (barra lateral colapsada, explorador de objetos, botões de ação, abas e grade de resultados), melhor legibilidade nos modos Clean e Dark e base reutilizável para `IDEIA-002`, `IDEIA-003` e `IDEIA-006`.

**Notas da Discussão:**
- Regra estrita já incorporada às diretrizes específicas do projeto e ao Design System: é proibido utilizar o atributo HTML nativo `title="..."` para dicas visuais em componentes de `src/renderer/`; toda tooltip da interface deve usar o componente oficial do Design System.
- Avaliar na fase de implementação a adição de verificação automatizada (ou regra de lint/teste) impedindo regressão de atributos `title` nativos em `src/renderer/`.
- Garantir acessibilidade (`role="tooltip"`, exibição também por foco de teclado `onFocus`/`onBlur` e fechamento com `Escape`).

**Próximos Passos:**
- Promover com prioridade no pacote inicial de UI, pois beneficia diretamente o menu lateral colapsável (`IDEIA-002`), o rodapé/dropdown (`IDEIA-003`) e o explorador no painel direito (`IDEIA-006`).
- Auditar e migrar todos os usos existentes de `title=` em `src/renderer/`.

---

### IDEIA-008: Seletor de Base de Dados Ativa por Aba do Editor SQL

- **Status:** 🚀 Promovida (branch: `feature/pacote-atualizacoes-v2`, promovida em 17-12-2026 como `REC-013`)
- **Prioridade:** Alta
- **Complexidade:** Média
- **Esforço:** 🧠 High
- **Data de Registro:** 17-12-2026

**Descrição:**
Adicionar um botão estilizado com menu dropdown na barra de ferramentas do Editor SQL, posicionado ao lado do botão **Sugestões**, permitindo selecionar e visualizar claramente qual base de dados (ou esquema) está ativa **individualmente em cada aba de consulta**. Cada aba mantém seu próprio contexto de base selecionada (inicializado com a base padrão da conexão), garantindo que a execução das consultas ocorra na base escolhida mesmo quando houver tabelas homônimas em bancos diferentes da mesma conexão.

**Motivação:**
Em conexões que expõem múltiplas bases de dados (ex.: `gruppe10_portal`, `gruppe10_portal_dev`, `escola`, `gruppe10_site`), existem tabelas com nomes idênticos entre bases distintas. Sem um seletor explícito por aba, não fica claro em qual base a consulta está rodando e torna-se difícil consultar outras bases na mesma conexão sem qualificar manualmente cada tabela.

**Impacto Esperado:**
Maior segurança e previsibilidade ao consultar múltiplas bases na mesma conexão, produtividade ao manter abas paralelas apontando para bancos diferentes (ex.: comparando dados entre bases) e sugestões de autocomplete mais precisas e contextualizadas.

**Notas da Discussão:**
- Posicionamento solicitado: botão estilizado com dropdown ao lado de **Sugestões** na barra de ações da aba do editor (`Executar | Formatar | Sugestões | [Base Ativa]`).
- Comportamento por motor de banco (`DatabaseAdapter`):
  - **MySQL / MariaDB:** aplicar a base selecionada na sessão/conexão obtida do pool antes de executar a consulta da aba (sem vazar a troca para outras abas concorrentes).
  - **MSSQL:** aplicar o contexto da base selecionada na sessão/requisição da aba antes da execução.
  - **PostgreSQL:** suportar seleção de esquema ativo (`search_path`) na base conectada e avaliar suporte à troca de base via pool dedicado por `(connectionId, database)`.
- O contexto da base selecionada na aba também deve priorizar os objetos correspondentes no autocomplete SQL (`RF-003`) e exibir feedback claro na interface (sempre usando tokens CSS nos modos Clean e Dark).

**Próximos Passos:**
- Estender `QueryTab` e `QueryExecutionRequest` (`src/shared/database.ts`) com o campo opcional de base/esquema alvo na fase de especificação.
- Garantir testes unitários nos adaptadores (PostgreSQL, MySQL/MariaDB e MSSQL) e na store de abas (`useQueryTabsStore`).

---

### IDEIA-009: Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v1`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 17-12-2026

**Descrição:**
Implementar diferenciação visual completa quando o South estiver executando em ambiente de desenvolvimento (`app.isPackaged === false` ou modo de desenvolvimento local), replicando o padrão visual do GruppeDesktop: exibir um badge discreto **Dev** em tom âmbar/dourado ao lado do nome **South** na barra superior (TitleBar), aplicar um acento visual âmbar/dourado sobrescrevendo o token primário (`--color-brand`) via atributo de ambiente (`data-env="dev"`) nos modos Clean e Dark, e adicionar o sufixo `[Dev]` no título da janela e no tooltip da System Tray.

**Motivação:**
Evitar confusão quando o desenvolvedor mantém abertas simultaneamente a versão instalada de produção do South e uma instância local de desenvolvimento (`npm run dev`), reduzindo o risco de executar consultas ou alterar conexões na instância errada.

**Impacto Esperado:**
Identificação instantânea do ambiente em execução em todas as superfícies (TitleBar, barra de tarefas, System Tray e destaques da interface), com impacto mínimo no código por operar centralizadamente via tokens CSS.

**Notas da Discussão:**
- Referência visual baseada no modo de desenvolvimento do GruppeDesktop: badge âmbar ao lado do logotipo na TitleBar, acento âmbar nos elementos ativos/primários e identificação `[Dev]` no título/tooltip da janela e da bandeja do sistema.
- Expor flag `isDev` no contrato `AppInfo` do canal IPC de informações da aplicação, evitando vazamento de variáveis de ambiente no `renderer`.
- Cuidado visual: garantir que o acento âmbar do modo de desenvolvimento continue distinguível dos badges de ambiente de conexão (Desenvolvimento/Homologação/Produção) e dos alertas destrutivos em conexões de Produção.
- Avaliar na especificação se vale também isolar opcionalmente o diretório `userData` em desenvolvimento ou mantê-lo compartilhado conforme preferência do fluxo de testes.

**Próximos Passos:**
- Promover junto com o pacote de identidade visual e barra lateral (`IDEIA-003`, `IDEIA-004`).
- Definir os tokens CSS de acento para `[data-env="dev"]` nos modos Clean e Dark respeitando contraste mínimo AA.

---

### IDEIA-010: Controle de Transações por Aba do Editor SQL (Commit, Rollback, Modos e Log)

- **Status:** 🚀 Promovida (branch: `feature/pacote-atualizacoes-v2`, promovida em 17-12-2026 como `REC-014`)
- **Prioridade:** Alta
- **Complexidade:** Alta
- **Esforço:** 🧠 High
- **Data de Registro:** 17-12-2026

**Descrição:**
Implementar controle transacional completo e isolado por aba do Editor SQL, inspirado no fluxo do DBeaver:
- **Botões dedicados na barra da aba:** **Commit** e **Rollback** (habilitados quando houver transação aberta com alterações pendentes, com atalhos de teclado dedicados).
- **Modos de operação selecionáveis por aba:**
  1. **Auto-commit:** cada instrução é confirmada imediatamente.
  2. **Commit manual:** mantém transação explícita ativa na sessão dedicada da aba até o usuário executar Commit ou Rollback.
  3. **Modo de commit inteligente:** mantém leituras (`SELECT`) fora de transação pendente e inicia automaticamente uma transação manual ao detectar comandos de alteração de dados ou estrutura (`INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, `DROP`, `TRUNCATE`), exigindo confirmação via Commit ou Rollback.
- **Nível de isolamento configurável:** suporte aos níveis padrão (`Read Uncommitted`, `Read Committed`, `Repeatable Read` e `Serializable`), respeitando as particularidades de PostgreSQL, MySQL/MariaDB e MSSQL.
- **Contador de operações pendentes e Log de Transações:** indicador numérico destacado na barra da aba mostrando quantas instruções estão pendentes na transação atual; ao clicar, abre o painel/modal de **Log de Transações** exibindo Hora, Tipo, Texto da consulta, Duração, Linhas afetadas e Resultado, com filtros opcionais para *Mostrar todas as consultas* e *Mostrar transações anteriores*.

**Motivação:**
Recurso essencial para qualquer cliente de banco de dados profissional, permitindo testar e validar alterações (`UPDATE`/`DELETE`/`INSERT`) antes de efetivá-las permanentemente e revertê-las com segurança em caso de erro — especialmente crítico em ambientes de Homologação e Produção.

**Impacto Esperado:**
Elevação drástica da segurança operacional do South, paridade com ferramentas consolidadas como o DBeaver sem abrir mão da leveza e prevenção contra alterações irreversíveis acidentais.

**Notas da Discussão:**
- Arquitetura de sessões no `DatabaseAdapter` (`src/main/adapters/`): abas com transação ativa exigem uma conexão dedicada/fixada do pool (`tabId → sessão`) durante o ciclo de vida da transação, garantindo isolamento total entre abas da mesma conexão em PostgreSQL (`pg`), MySQL/MariaDB (`mysql2`) e MSSQL (`mssql`).
- Segurança de ciclo de vida: ao tentar fechar uma aba, desconectar do banco ou encerrar o aplicativo com transação pendente, exibir confirmação explícita (**Confirmar (Commit)**, **Reverter (Rollback)** ou **Cancelar**), garantindo `Rollback` automático e devolução da conexão ao pool em encerramentos forçados para evitar bloqueios (*locks*) órfãos no servidor.
- Avaliar na especificação definir um modo padrão por ambiente da conexão (ex.: Auto-commit em Desenvolvimento e Commit manual ou Inteligente em Produção).
- Interface integralmente construída com tokens CSS (modos Clean e Dark) e tooltips estilizadas (`IDEIA-007`).

**Próximos Passos:**
- Projetar a camada de sessões transacionais por aba no contrato `DatabaseAdapter` e nos três adaptadores (`PostgresAdapter`, `MysqlAdapter`, `MssqlAdapter`).
- Planejar sinergia com `IDEIA-008` (seletor de base ativa por aba), pois ambas operam sobre o contexto de sessão da aba do Editor SQL.

---

### IDEIA-011: Proteção Avançada contra Comandos Destrutivos e Alterações em Massa

- **Status:** 🚀 Promovida (branch: `feature/pacote-atualizacoes-v2`, promovida em 17-12-2026 como `REC-015`)
- **Prioridade:** Alta
- **Complexidade:** Média
- **Esforço:** ⚡ Low
- **Data de Registro:** 17-12-2026

**Descrição:**
Evoluir o mecanismo atual de detecção de SQL destrutivo (`detectDestructiveSql` em `src/renderer/utils/sqlTools.ts`) para oferecer proteção abrangente e configurável contra operações em massa acidentais em qualquer ambiente:
- **Cobertura configurável por ambiente e por conexão:** permitir ativar a proteção não apenas em Produção, mas também em Homologação e Desenvolvimento (com políticas diferenciadas: *Desativado*, *Confirmar execução*, *Confirmação reforçada* ou *Bloquear execução*).
- **Detecção ampliada de riscos:** além de `UPDATE`/`DELETE` sem `WHERE`, `DROP` e `TRUNCATE`, detectar cláusulas `WHERE` trivialmente verdadeiras (ex.: `WHERE 1 = 1`, `WHERE true`, `WHERE 1`), comandos precedidos por expressões `WITH` (subconsultas nomeadas) e múltiplas instruções no mesmo bloco.
- **Confirmação reforçada em Produção:** opção de exigir confirmação explícita diferenciada (ex.: destaque visual de perigo e resumo das instruções afetadas) antes de liberar a execução.
- **Prévia de impacto antes da confirmação (*Dry-Run*):** ao detectar um comando `UPDATE` ou `DELETE` arriscado (ou sob demanda antes de executar), oferecer a ação **"Estimar linhas afetadas"**, convertendo com segurança a tabela e a cláusula `WHERE` em uma consulta somente leitura de contagem (`SELECT COUNT(*)`) para informar exatamente quantos registros serão impactados antes de confirmar.

**Motivação:**
Atualmente a trava de segurança só é acionada em conexões marcadas como Produção e não cobre casos comuns de acidente como `UPDATE`/`DELETE` sem `WHERE` em bases compartilhadas de Homologação/Desenvolvimento ou filtros sempre verdadeiros (`WHERE 1 = 1`).

**Impacto Esperado:**
Redução expressiva do risco de corrupção ou perda de dados em bases compartilhadas, maior controle para o usuário ajustar o nível de rigidez por ambiente e complementaridade direta com o controle transacional (`IDEIA-010`).

**Notas da Discussão:**
- Hoje `detectDestructiveSql` (`src/renderer/utils/sqlTools.ts`) já analisa tokens ignorando comentários e strings, mas `useQueryTabsStore.ts` restringe o acionamento a `options?.isProduction`.
- A estimativa de linhas afetadas roda em modo estritamente somente leitura sem alterar dados, complementando diretamente o fluxo de transações manuais (`IDEIA-010`).
- Integrar as preferências globais de política de segurança à futura tela de Configurações (`IDEIA-003`), mantendo possibilidade de sobrescrita individual no cadastro da conexão.
- Garantir que mensagens de alerta e bloqueio sejam claras, amigáveis e livres de jargões técnicos internos, utilizando exclusivamente tokens CSS nos modos Clean e Dark.

**Próximos Passos:**
- Expandir a suíte de testes unitários em `tests/sqlTools.test.ts` cobrindo `WHERE` sempre verdadeiro, comandos precedidos por `WITH`, comentários intercalados e múltiplas instruções.
- Alinhar a interface de alerta/bloqueio com o fluxo de transações manuais (`IDEIA-010`).

---

### IDEIA-012: Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v3`)
- **Prioridade:** Média
- **Complexidade:** Média
- **Esforço:** 🧠 High
- **Data de Registro:** 17-12-2026

**Descrição:**
Adicionar seleção interativa de células na Grade de Resultados (célula única, faixa contígua por arraste/`Shift+Clique`, seleção alternada com `Ctrl+Clique` e seleção de coluna inteira) integrada a um **Painel de Cálculo** em tempo real inspirado no DBeaver, porém evoluído com suporte a **destaque como widget flutuante independente**:
- **Métricas suportadas dinamicamente conforme o tipo de dado:**
  - **Numéricos:** Contagem (*Count*), Distintos (*Count Distinct*), Soma (*Sum*), Mínimo (*Minimum*), Máximo (*Maximum*), Média (*Average*), Nulos (*Count Nulls*), Mediana (*Median*) e Moda (*Mode*).
  - **Datas e Horários:** Contagem, Distintos, Mínimo, Máximo, Nulos, Mediana e Moda.
  - **Textos:** Contagem, Distintos, Mínimo/Máximo lexicográfico, Nulos, Mediana e Moda (com alternância opcional de interpretação numérica vs. texto).
- **Ações rápidas no painel:** copiar valor calculado com um clique, adicionar/remover funções visíveis e ocultar/exibir o painel acoplado.
- **Modo Widget Destacável:** botão dedicado para destacar o painel da janela principal em uma mini-janela flutuante leve (com opção de manter sempre no topo e mover livremente entre monitores), sincronizada em tempo real com a seleção da Grade de Resultados e com retorno instantâneo ao modo acoplado.

**Motivação:**
Agilizar conferências rápidas de totais, médias, extremos, valores distintos e nulos diretamente sobre resultados de consultas sem precisar reescrever queries de agregação nem exportar dados para planilhas. O modo widget destacável evita que o painel roube espaço horizontal da grade de dados.

**Impacto Esperado:**
Grande ganho de produtividade na análise exploratória de dados, ergonomia superior em setups com um ou múltiplos monitores e diferencial visual moderno frente a clientes tradicionais.

**Notas da Discussão:**
- Arquitetura do widget destacável no Electron: `BrowserWindow` secundária leve e sem moldura (`frame: false`, `resizable: true`, opção `alwaysOnTop`), sincronizando o resumo calculado e o tema ativo (Clean/Dark/Dev) via canais IPC dedicados a partir do processo principal (`src/main/`).
- Motor de cálculo puro e testável em `src/renderer/utils/` (coberto por testes unitários no Vitest para números, decimais, datas e horários, strings, valores nulos e conjuntos mistos).
- Requer evolução prévia ou conjunta na Grade de Resultados (`RF-004`) para suportar seleção de múltiplas células de forma fluida e sem perda de performance em grandes volumes.
- Interface 100% aderente aos tokens CSS (modos Clean e Dark) e tooltips estilizadas (`IDEIA-007`), exibindo rótulos amigáveis em português.

**Próximos Passos:**
- Especificar o modelo de seleção de células na Grade de Resultados e o contrato IPC de sincronização do widget destacável.
- Definir atalho rápido para abrir/destacar o painel de cálculo e persistência de posição/tamanho do widget entre sessões.

---

### IDEIA-013: Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v3`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 17-12-2026

**Descrição:**
Adicionar um controle segmentado compacto com três botões de ícone lado a lado na barra superior da Grade de Resultados (ao lado do resumo de registros e tempo de execução), permitindo alternar em um clique o comportamento do cursor do mouse sobre a tabela:
1. **Padrão (cursor seta/texto):** comportamento atual, permitindo selecionar trechos de texto dentro das células e copiar valores rapidamente.
2. **Pan (cursor de mão — `grab` / `grabbing`):** permite clicar e arrastar diretamente sobre a tabela para rolar horizontal e verticalmente com fluidez, facilitando a navegação em resultados com muitas colunas e linhas.
3. **Seleção (cursor `+` / `crosshair`):** permite selecionar células individuais, faixas contíguas por arraste (`Shift+Clique`), múltiplas células (`Ctrl+Clique`) ou colunas inteiras, alimentando em tempo real o Painel de Cálculo (`IDEIA-012`) e habilitando **cópia inteligente** em múltiplos formatos (`IN (...)`, `CSV`, `JSON`, Markdown e `INSERT`).

**Motivação:**
Em consultas com dezenas de colunas e centenas de linhas, depender apenas da barra de rolagem ou misturar seleção de texto com seleção de células gera atrito. Separar explicitamente os três modos torna a navegação e a análise na Grade de Resultados muito mais rápidas e previsíveis.

**Impacto Esperado:**
Experiência de navegação e seleção superior na Grade de Resultados, troca em 1 clique com feedback visual permanente do modo ativo e base ergonômica compartilhada com o Painel de Cálculo (`IDEIA-012`).

**Notas da Discussão:**
- Formato definido: **controle segmentado compacto com 3 ícones lado a lado** (preferido ao dropdown por exigir apenas 1 clique e manter o estado ativo sempre visível sem ocupar espaço relevante na barra).
- Cada botão do controle deve usar tooltip estilizada (`IDEIA-007`) indicando o nome do modo, sua ação e eventual atalho de teclado.
- Bônus ergonômico aprovado: suporte a **Pan temporário** ao arrastar segurando `Espaço` ou o botão do meio do mouse mesmo quando o usuário estiver nos modos *Padrão* ou *Seleção*.
- **Cópia Inteligente da Seleção:** a partir do modo **Seleção (`+`)**, disponibilizar menu de contexto e atalhos para copiar os valores selecionados diretamente como cláusula `IN (...)` (formatando automaticamente números e textos com aspas simples), além de `CSV`, `JSON`, tabela Markdown ou comandos `INSERT` prontos para uso.
- Sinergia direta com `IDEIA-012`: o modo **Seleção** fornece a matriz de células selecionadas para o cálculo em tempo real (acoplado ou em widget destacável).

**Próximos Passos:**
- Promover em conjunto ou imediatamente antes de `IDEIA-012` pela dependência direta da seleção de células.
- Definir na especificação os atalhos de teclado opcionais quando o foco estiver na grade e a persistência do último modo selecionado.

---

### IDEIA-014: Destaque (Highlight) de Valores Iguais na Grade de Resultados

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v3`)
- **Prioridade:** Baixa
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 17-12-2026

**Descrição:**
Ao selecionar uma célula na Grade de Resultados, destacar visualmente de forma automática todas as demais células visíveis que possuam exatamente o mesmo valor, **independentemente da coluna** (comportamento inspirado no DBeaver). O destaque utiliza tokens CSS semânticos dedicados (ex.: fundo âmbar/destaque suave nos modos Clean e Dark), diferenciando-se claramente da cor da célula ativa selecionada.

**Motivação:**
Facilitar a identificação visual imediata de valores repetidos, chaves estrangeiras, horários, protocolos ou códigos correlacionados entre diferentes colunas e linhas durante a inspeção de dados.

**Impacto Esperado:**
Leitura e conferência muito mais rápidas na Grade de Resultados, com custo computacional mínimo e alta sinergia com as melhorias de seleção e cálculo (`IDEIA-012` e `IDEIA-013`).

**Notas da Discussão:**
- Por padrão, ignorar células vazias ou nulas ao destacar para evitar ruído visual excessivo em tabelas esparsas (podendo ser ajustável futuramente na tela de Configurações da `IDEIA-003`).
- Comparação leve feita apenas contra o valor da célula ativa (`O(1)` por célula renderizada), mantendo fluidez mesmo em grades extensas.
- Opcionalmente exibir um indicador discreto de quantidade de ocorrências encontradas na barra da grade ou via tooltip estilizada (`IDEIA-007`).
- Garantir contraste acessível (AA) nos modos Clean e Dark com tokens dedicados em `src/renderer/styles/`.

**Próximos Passos:**
- Promover em conjunto com o pacote da Grade de Resultados (`IDEIA-012` e `IDEIA-013`).
- Definir na especificação se o destaque atua apenas com célula única selecionada e como se comporta com valores numéricos/datas formatados.

---

### IDEIA-015: Painel de Visualização e Formatação de Valor de Célula

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v3`)
- **Prioridade:** Média
- **Complexidade:** Média
- **Esforço:** 🧠 High
- **Data de Registro:** 17-12-2026

**Descrição:**
Criar um painel lateral **Valor** acoplado à Grade de Resultados (ao lado da aba **Cálculo** da `IDEIA-012`) para inspecionar em detalhe o conteúdo da célula selecionada com detecção automática ou seleção manual do formato de exibição, incluindo evoluções específicas sobre o modelo do DBeaver:
- **JSON:** formatação automática (indentação e destaque de sintaxe), alternância entre **Código Formatado**, **Compactado (minificado)** e **Árvore Colapsável Interativa** (para expandir e recolher objetos e listas extensas), cópia rápida tanto do valor quanto do caminho do nó (ex.: `$.items[0].valor`) e **campo de busca interna dentro do JSON** (localizando chaves e valores com destaque e navegação entre ocorrências).
- **Texto:** visualização completa com alternância de quebra de linha (*word wrap*), cópia rápida e **campo de busca interna dentro do texto** (com contagem e navegação entre ocorrências).
- **Data (evolução dedicada):** suporte a campos de data e hora (`date`, `datetime`, `timestamp` e textos de data válidos) com seletor rápido de máscaras de exibição — priorizando formatos amplamente utilizados no Brasil e em sistemas legados, como `DD-MM-YYYY`, `DD/MM/YYYY`, `DD/MM/YY`, `DD-MM-YYYY HH:mm:ss`, `DD/MM/YYYY HH:mm:ss`, `YYYYMMDD` (`Ymd`) e `YYYY-MM-DD`, permitindo copiar o valor já no formato escolhido.
- **Outros formatos suportados:** `XML` (formatado com indentação), `HTML` (visualização de código e pré-visualização sanitizada/segura sem execução de scripts) e `Binário` (visualização hexadecimal com coluna de caracteres legíveis).

**Motivação:**
Células contendo cargas JSON extensas, textos longos, datas em formatos variados ou dados estruturados ficam truncadas na Grade de Resultados. Ter um inspetor de valor dedicado com busca interna e conversor de formatos de data elimina a necessidade de copiar o conteúdo para editores externos.

**Impacto Esperado:**
Muito mais agilidade na depuração de colunas JSON e textos extensos, conversão imediata de datas para o padrão desejado e experiência coesa ao lado do Painel de Cálculo (`IDEIA-012`).

**Notas da Discussão:**
- Posicionamento natural: aba irmã (`Cálculo | Valor`) no painel auxiliar da Grade de Resultados, podendo opcionalmente reutilizar o mecanismo de destaque em widget flutuante da `IDEIA-012`.
- Segurança no modo `HTML`: nunca renderizar HTML bruto diretamente na interface principal sem sanitização rigorosa ou `iframe` isolado por `sandbox` restritivo, prevenindo injeção de scripts.
- Manter aderência total aos tokens CSS (modos Clean e Dark) e tooltips estilizadas (`IDEIA-007`), além de cobrir os formatadores de data/JSON/busca com testes unitários no Vitest.

**Próximos Passos:**
- Definir a lista inicial de modelos de formato de data (incluindo `DD-MM-YYYY`, `DD/MM/YY` e `Ymd`) e opção de formato customizado na fase de especificação.
- Alinhar arquitetura de abas do painel auxiliar da Grade de Resultados com `IDEIA-012`, `IDEIA-013` e `IDEIA-014`.

---

### IDEIA-018: Comparador Visual de Resultados entre Duas Abas (Diff de Dados)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v3`)
- **Prioridade:** Média
- **Complexidade:** Alta
- **Esforço:** 🧠 High
- **Data de Registro:** 17-12-2026

**Descrição:**
Permitir comparar visualmente os resultados de duas abas de consulta (inclusive de bases diferentes na mesma conexão via `IDEIA-008`, como ambiente principal versus desenvolvimento, ou de conexões distintas) em uma visão lado a lado que destaca automaticamente linhas adicionadas, linhas removidas e células com valores divergentes, com suporte a seleção de coluna-chave de pareamento (ex.: `id`) e filtro rápido para exibir *Somente diferenças*.

**Motivação:**
Em fluxos de trabalho com múltiplas bases de estrutura idêntica na mesma conexão, conferir diferenças entre registros após ajustes, migrações ou correções de dados exige hoje exportações manuais ou scripts externos.

**Impacto Esperado:**
Diferencial de alto valor para validação rápida entre ambientes (Desenvolvimento, Homologação e Produção), economizando tempo na auditoria de dados e aproveitando diretamente o isolamento por aba da `IDEIA-008`.

**Notas da Discussão:**
- Pareamento flexível: por índice de linha (padrão imediato) ou por uma ou mais colunas-chave escolhidas pelo usuário (ex.: `id`, `protocolo`).
- Cálculo em memória sobre os resultados já carregados na Grade de Resultados, usando cores semânticas exclusivas via tokens CSS (Clean e Dark) para adições, remoções e alterações.
- Exportação opcional do resumo de divergências e integração com o Painel de Valor (`IDEIA-015`) para inspecionar campos divergentes longos (como textos e JSON).
- **Alinhamento (29-12-2026):** exibição aprovada em **Modal amplo (overlay)** acionado por botão na barra da grade ou da aba, mantendo as abas SQL intactas.

**Próximos Passos:**
- Projetar algoritmo puro de comparação em `src/renderer/utils/` com testes unitários para tipos variados e colunas ausentes.
- Alinhar gatilho de abertura da comparação após a entrega da seleção de base por aba (`IDEIA-008`).

---

### IDEIA-019: Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão

- **Status:** 🚀 Promovida (branch: `feature/pacote-atualizacoes-v1`, concluída como `REC-008`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 17-12-2026

**Descrição:**
Substituir o campo de texto simples de **Banco de dados** no modal de cadastro/edição de conexão (`ConnectionModal.tsx`) por um componente híbrido de **Combobox pesquisável** (inspirado no padrão visual do GruppeDesktop), permitindo tanto a digitação livre quanto a busca e seleção a partir das bases disponíveis no servidor configurado, com suporte a PostgreSQL, MySQL/MariaDB e SQL Server (MSSQL).

**Motivação:**
Evitar erros de digitação e tentativas de conexão em bases inexistentes sem engessar o cadastro em cenários onde a listagem prévia não é possível (servidores offline, credenciais ainda não preenchidas ou contas com permissão restrita).

**Impacto Esperado:**
Redução de falhas na configuração inicial de conexões, ganho de produtividade ao configurar servidores com muitas bases e criação de um componente de Combobox pesquisável reutilizável no Design System (modos Clean e Dark).

**Notas da Discussão:**
- **Comportamento por SGBD:**
  - MySQL / MariaDB: conectar sem especificar `database` e listar bases via `SHOW DATABASES` (ou `information_schema.SCHEMATA`).
  - SQL Server (MSSQL): conectar sem especificar `database` (base padrão do login/`master`) e listar bases via `sys.databases` (`state = 0`).
  - PostgreSQL: como o protocolo exige um banco na conexão, conectar na base de manutenção padrão (`postgres`, com fallback para o próprio `username` ou `template1`) e consultar `pg_database` (`datistemplate = false AND datallowconn = true`).
- **Híbrido obrigatório (sempre digitável):** manter digitação livre para cobrir usuários PostgreSQL restritos (sem acesso à base `postgres` ou a `pg_database`), pré-cadastro offline e preenchimento antes de informar host/credenciais.
- **Carregamento sob demanda (evitar auto-fetch a cada tecla):** não abrir conexões ou túneis SSH durante a digitação; popular a lista via botão discreto de carregar/atualizar no campo (ou ao abrir o dropdown com host e usuário preenchidos e lista vazia) e, complementarmente, aproveitar o botão **Testar Conexão** para popular a lista de bases disponíveis.
- **Invalidação e fallback:** limpar a lista em cache ao alterar motor, host, porta, usuário ou configuração de SSH; em caso de falha na listagem (rede ou permissão), exibir aviso discreto no dropdown mantendo a digitação livre.
- **Referência visual e Design System:** dropdown pesquisável estilizado exclusivamente com tokens CSS (Clean e Dark), respeitando a regra de tooltips estilizadas (sem `title` nativo) e blindagem de detalhes técnicos na UI.

**Próximos Passos:**
- Adicionar método `listDatabases` ao contrato `DatabaseAdapter` em `src/shared/database.ts`, implementá-lo em `PostgresAdapter`, `MysqlAdapter` e `MssqlAdapter` (reutilizando resolução de endpoint e túnel SSH temporário) e expor o canal IPC `connections:listDatabases`.
- Criar componente reutilizável de Combobox pesquisável em `src/renderer/components/` e integrá-lo ao `ConnectionModal.tsx` com cobertura de testes unitários no Vitest.

---

### IDEIA-020: Autocomplete Contextual Inteligente no Editor SQL (Cláusula, Aliases e Blindagem de Cursor)

- **Status:** 🚀 Promovida (branch: `feature/pacote-atualizacoes-v2`, promovida em 17-12-2026 como `REC-016`)
- **Prioridade:** Alta
- **Complexidade:** Alta
- **Esforço:** 🧠 High
- **Data de Registro:** 17-12-2026

**Descrição:**
Evoluir o sistema atual de sugestões do Editor SQL (`SqlEditorPane.tsx` e `sqlTools.ts`) de uma filtragem plana por prefixo para um motor de **autocomplete contextual sensível à posição do cursor**, capaz de sugerir apenas os elementos pertinentes à cláusula atual (palavras-chave de abertura no início da instrução, funções/modificadores no `SELECT` sem `FROM`, tabelas/views em `FROM`/`JOIN`/`UPDATE`/`INTO`, colunas das tabelas em escopo em `SELECT` com `FROM`, `WHERE`, `ON`, `GROUP BY`, `HAVING`, `ORDER BY` e `SET`, além de resolução qualificada após `<alias>.` ou `<tabela>.` exibindo o tipo de dado da coluna).

**Motivação:**
Acelerar a escrita de consultas complexas em bancos com muitas tabelas e colunas (incluindo bases corporativas com centenas ou milhares de tabelas), eliminando ruído nas sugestões e corrigindo falhas recorrentes encontradas em clientes tradicionais (como o DBeaver) dependendo da posição do cursor.

**Impacto Esperado:**
Experiência de edição SQL em nível profissional com alto ganho de produtividade, respostas rápidas mesmo em bancos extensos (via carregamento sob demanda) e alta previsibilidade do cursor com proteção contínua contra regressões.

**Notas da Discussão:**
- **Arquitetura leve tolerante a SQL incompleto:** usar analisador contextual baseado em tokenização e máquina de estados de cláusula em vez de parser SQL rígido (que falha enquanto a instrução ainda está sendo digitada).
- **Cache sob demanda de metadados:** manter índice leve com nomes de tabelas/views da base ativa e carregar colunas e tipos sob demanda via IPC apenas para as tabelas referenciadas na consulta atual, evitando travar a conexão em bancos com milhares de tabelas.
- **Blindagem estrutural contra falhas de cursor:**
  1. *Múltiplas consultas sem `;`:* isolamento por `;` e também por fronteira de instrução raiz (`SELECT`, `UPDATE`, `DELETE`, `INSERT`, `WITH` fora de parênteses e sem `UNION`/`AS`/`(` imediatamente antes).
  2. *Table hints e palavras reservadas:* bloquear palavras-chave e *hints* (ex.: `NOLOCK`, `READUNCOMMITTED`, `WITH`, `WHERE`, `ON`, `INNER`, `LEFT`, `ORDER`, `GROUP`, `SET`) para que nunca sejam confundidos com alias de tabela (ex.: `FROM ZCB010 WITH (NOLOCK)` ou `FROM ZCB010 (NOLOCK)`), suportando identificadores delimitados (`[dbo].[tabela]`, `"tabela"`, `` `tabela` ``).
  3. *Comentários e strings:* toda análise passa pelo tokenizador descartando comentários (`--`, `/* */`) e literais antes de detectar cláusula e tabelas.
  4. *Escopo por pilha de parênteses:* resolver `FROM`/`JOIN`/aliases do bloco interno primeiro (subqueries) e recorrer ao escopo pai apenas em subqueries correlacionadas.
  5. *Reatividade e chave de cache segura:* chave de cache `(connectionId, database, schema, table)` integrada à `IDEIA-008`, com indicador discreto de carregamento no popup e atualização automática ao receber metadados (descartando respostas obsoletas se o cursor mudou).
  6. *Fallback previsível:* em SQL severamente truncado ou ambíguo, aplicar fallback limpo e consistente em vez de sugestões aleatórias.
- **Fatiamento sugerido em 2 fases:**
  - *Fase 1 (Núcleo):* contexto por cláusula, resolução de tabelas e aliases (`alias.`), carga sob demanda + cache de colunas com tipo (`coluna : tipo`), priorização por relevância e acoplamento ao posicionamento no cursor (`BUG-001`).
  - *Fase 2 (Refino avançado):* painel lateral de detalhes da coluna no popup (tipo, comprimento, nulabilidade, valor padrão), suporte a CTEs (`WITH`) / subqueries complexas e sugestão automática de condição `ON` com base em chaves estrangeiras (`FK`).
- **Sinergias:** depende/acopla-se diretamente ao `BUG-001` (posicionamento do dropdown no cursor) e integra-se à `IDEIA-008` (seletor de base ativa por aba).

**Próximos Passos:**
- Especificar o motor contextual e o contrato de cache sob demanda de colunas (IPC + adaptadores PostgreSQL, MySQL/MariaDB e MSSQL).
- Construir suíte dedicada de testes de regressão orientados a marcador de cursor (`|`) no Vitest cobrindo cenários reais (`SELECT | FROM`, `alias.`, `NOLOCK`, múltiplas queries sem `;`, joins e subqueries).

---

### IDEIA-021: Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v3`)
- **Prioridade:** Alta
- **Complexidade:** Alta
- **Esforço:** 🧠 High
- **Data de Registro:** 17-12-2026

**Descrição:**
Permitir a edição direta de valores nas células da Grade de Resultados (`ResultsGrid.tsx`), acompanhada de indicador visual claro de estado da tabela (**Editável** ou **Somente Leitura**), marcação visual de alterações pendentes em lote (*staging* local) e barra de ações com botões para **Salvar**, **Cancelar** e **Visualizar SQL** antes da persistência no banco de dados.

**Motivação:**
Eliminar a necessidade de escrever comandos `UPDATE` manuais para ajustes pontuais durante análises, homologações e correções de dados, oferecendo a mesma agilidade de clientes tradicionais (como o DBeaver) com camada extra de segurança, rastreabilidade e integração nativa às transações da aba.

**Impacto Esperado:**
Ganho expressivo de produtividade na manutenção diária de registros, redução de erros humanos em atualizações manuais (especialmente em ambientes sensíveis) e integração coesa entre Grade de Resultados, Painel de Valor (`IDEIA-015`), Controle de Transações (`IDEIA-010`) e Proteção Destrutiva (`IDEIA-011`).

**Notas da Discussão:**
- **Critério técnico e indicador visual (Editável vs. Somente Leitura):**
  - *Editável (badge verde / ícone de lápis):* consulta originada de uma única tabela base (sem `JOIN`, `UNION`, `GROUP BY`, `DISTINCT` ou agregações no nível raiz) **e** o conjunto retornado inclui a Chave Primária (`PK`) ou um índice único (`UNIQUE`) da tabela (cobrindo inclusive chaves únicas de sistemas corporativos como `R_E_C_N_O_`).
  - *Somente Leitura (badge cadeado):* consultas com múltiplas tabelas, `VIEW` não atualizável ou sem `PK`/`UNIQUE` selecionada; tooltip estilizado (sem `title` nativo) informa o motivo em linguagem funcional clara (ex.: *"Somente leitura: inclua a chave primária no resultado para editar"*).
- **Fluxo seguro de persistência:**
  - Edições ficam em *staging* local com destaque visual via tokens CSS na célula e na linha modificada, exibindo contador de pendências no botão **Salvar**.
  - Execução 100% parametrizada (`$1`, `?`, `@p1`) com validação de integridade (`affectedRows === 1` por registro atualizado).
  - Em modo transacional Manual/Inteligente (`IDEIA-010`), **Salvar** executa dentro da transação aberta da aba (permitindo **Commit** ou **Rollback**); em modo Auto-commit, envolve o lote inteiro em uma transação atômica própria (desfazendo tudo se qualquer registro falhar).
- **Recursos adicionais aprovados:**
  1. *Preview do SQL antes de Salvar:* botão discreto **Ver SQL** para inspecionar ou copiar os comandos gerados antes da execução (com confirmação reforçada em conexões de Produção via `IDEIA-011`).
  2. *Distinção explícita entre `NULL` e texto vazio (`""`):* ação/atalho rápido *"Definir como NULL"* na célula com apresentação visual diferenciada.
  3. *Reversão granular por célula:* opção no menu da célula para restaurar apenas o valor original daquela célula, exibindo o valor anterior em tooltip estilizado.
  4. *Edição bidirecional com o Painel de Valor (`IDEIA-015`):* editar textos longos, JSON, XML ou datas no Painel de Valor lateral refletindo diretamente no *staging* da grade.
  5. *Guarda contra perda acidental:* alertar o usuário antes de fechar a aba, re-executar a consulta ou trocar de base enquanto houver edições pendentes não salvas.
- **Fatiamento sugerido em 2 fases:**
  - *Fase 1:* indicador Editável/Somente leitura, edição inline de células, `NULL` explícito, **Ver SQL**, **Salvar/Cancelar** (com reversão granular) e integração com `IDEIA-010` e `IDEIA-015`.
  - *Fase 2:* inserção de nova linha (`+`), duplicação de linha e exclusão de linha diretamente na barra de ações da Grade de Resultados.
- **Sinergias:** `IDEIA-010` (Controle de Transações), `IDEIA-011` (Proteção Destrutiva), `IDEIA-013` (Modos de Cursor na Grade) e `IDEIA-015` (Painel de Valor).
- **Alinhamento (29-12-2026):** escopo aprovado para o pacote `feature/pacote-atualizacoes-v3` restrito à **Fase 1** (indicador Editável/Somente Leitura, edição inline de células existentes, `NULL` explícito, reversão granular por célula, **Ver SQL**, **Salvar/Cancelar** parametrizado nos 3 SGBDs, guarda contra perda acidental e edição bidirecional no Painel de Valor). A Fase 2 (inserção, duplicação e exclusão de linhas) foi desmembrada na `IDEIA-061` e incluída como Lote 6 do próprio pacote `feature/pacote-atualizacoes-v3`.

**Próximos Passos:**
- Definir metadados de editabilidade no retorno de execução de consulta (`src/shared/database.ts`) e canal IPC para aplicação atômica de alterações parametrizadas nos adaptadores PostgreSQL, MySQL/MariaDB e MSSQL.
- Projetar estados de *staging*, reversão granular, preview SQL e proteção de fechamento de aba com cobertura de testes unitários no Vitest.

---

### IDEIA-025: Padrões de Formatação SQL (Clássico e South) com Integração às Configurações do Sistema

- **Status:** 🚀 Promovida (branch: `feature/pacote-atualizacoes-v2`, promovida em 17-12-2026 como `REC-017`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 17-12-2026

**Descrição:**
Evoluir o formatador de consultas SQL em `src/renderer/utils/sqlTools.ts` (`formatSql`) para suportar múltiplos estilos configuráveis, introduzindo o padrão **South** (palavras-chave em minúsculas, cláusulas isoladas com corpo indentado, vírgula à esquerda, operadores lógicos quebrados/indentados, espaço interno em parênteses e `;` em linha própria) ao lado do padrão **Clássico** atual, com alternância preparada para a futura página de **Configurações e Customização do Sistema**.

**Motivação:**
Oferecer uma formatação SQL mais legível, limpa e prática para manutenção diária (especialmente com vírgulas à esquerda, que permitem comentar/descomentar colunas sem gerar erro de sintaxe), respeitando a preferência pessoal de cada usuário ao manter o padrão Clássico disponível.

**Impacto Esperado:**
Maior legibilidade de consultas extensas no Editor SQL, padronização visual alinhada à identidade do South e base arquitetural pronta para preferências do usuário na página de Configurações do Sistema.

**Notas da Discussão:**
- **Regras do padrão `South`:**
  - Palavras-chave em minúsculas (`select`, `as`, `from`, `where`, `and`, `or`, `order by`, `desc`, etc.).
  - Cláusula principal isolada em sua própria linha (`select`, `from`, `where`, `group by`, `order by`, `having`, `join`, `set`), com os itens/expressões indentados na linha seguinte.
  - Vírgula à esquerda (*leading comma*) nos itens subsequentes de listas de cláusulas (`select`, `group by`, `order by`, `set`), no formato `\t, campo`.
  - Operadores lógicos (`and`, `or`) quebrados e indentados em `where`, `having` e `on`.
  - Espaço interno entre parênteses e seu conteúdo: `( teste )`, `in ( 1, 2, 3 )`, `coalesce( a, b )` (preservando parênteses vazios `()`).
  - Ponto e vírgula `;` isolado em linha própria ao final da instrução.
- **Blindagens técnicas obrigatórias:**
  - Não aplicar vírgula à esquerda dentro de parênteses de funções ou listas (`coalesce( a, b )`, `in ( 1, 2, 3 )`).
  - Não quebrar o `and` pertencente a expressões `between ... and ...`.
  - Preservar integralmente literais de string (`'...'`) e comentários (`--`, `/* */`).
- **Configurações e acesso rápido:**
  - Deixar documentado e estruturado que a alternância entre os padrões **Clássico** e **South** integrará a futura página de **Configurações e Customização do Sistema** (vinculada ao menu do rodapé da `IDEIA-003`), podendo futuramente incluir ajustes granulares (caixa das palavras-chave, posição da vírgula, espaçamento em parênteses e indentação Tab/Espaços).
  - Enquanto a página de Configurações não estiver implementada, permitir alternância rápida diretamente junto ao botão **Formatar** do Editor SQL (com persistência local da preferência).

**Próximos Passos:**
- Parametrizar `formatSql(sql, options)` em `src/renderer/utils/sqlTools.ts` com os presets `classic` e `south` e persistir a preferência do usuário.
- Criar suíte abrangente de testes unitários no Vitest cobrindo ambos os presets, espaçamento interno em parênteses, `between ... and ...`, funções aninhadas, strings e comentários.
