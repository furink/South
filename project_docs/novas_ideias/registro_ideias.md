# Registro de Ideias — South

| ID | Título | Status | Prioridade | Complexidade | Esforço | Branch Planejada | Observações |
|---|---|---|---|---|---|---|---|
| IDEIA-001 | Atualização Automática Multiplataforma (Auto-Update via GitHub Releases) | 💡 Nova | Média | Média | 🧠 High | — | Provedor GitHub público com fluxo híbrido no macOS |
| IDEIA-002 | Menu Lateral de Conexões Colapsável (Modo Compacto) | 💡 Nova | Média | Baixa | ⚡ Low | — | Versão compacta recolhível inspirada no GruppeDesktop |
| IDEIA-003 | Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema | 💡 Nova | Média | Baixa | ⚡ Low | — | Seletor no canto inferior esquerdo + dropdown com Configurações e Novidades da Versão |
| IDEIA-004 | Identidade Visual e Conjunto Completo de Ícones do South | 💡 Nova | Alta | Baixa | ⚡ Low | — | Conceito A aprovado (Bússola Sul + Dados) para Janela, Taskbar, Tray, Menu Iniciar e Instaladores |
| IDEIA-005 | Modo de Tema Automático por Horário do Dia (Clean/Dark) | 💡 Nova | Média | Baixa | ⚡ Low | — | Clean das 08:00 às 18:00 e Dark no restante do dia; integra com seletor Auto (IDEIA-003) |
| IDEIA-006 | Explorador de Objetos no Painel Lateral Direito Ocultável | 💡 Nova | Média | Baixa | ⚡ Low | — | Mover painel Objetos para a direita com botão de ocultar/exibir (layout 3 colunas equilibrado) |

## Registro Detalhado de Ideias

### IDEIA-001: Atualização Automática Multiplataforma (Auto-Update via GitHub Releases)

- **Status:** 💡 Nova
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

**Próximos Passos:**
- Promover para recurso (`REC-001`) quando priorizado no roadmap.
- Definir contratos IPC e componente visual de notificação/progresso seguindo o Design System (modos Clean e Dark) sem exposição de detalhes técnicos na UI.

### IDEIA-002: Menu Lateral de Conexões Colapsável (Modo Compacto)

- **Status:** 💡 Nova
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

### IDEIA-003: Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema

- **Status:** 💡 Nova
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

### IDEIA-004: Identidade Visual e Conjunto Completo de Ícones do South

- **Status:** 💡 Nova
- **Prioridade:** Alta
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 16-12-2026

**Descrição:**
Criar e aplicar a identidade visual oficial do South baseada no **Conceito A** aprovado (losango direcional combinando anéis curvos de banco de dados em gradiente azul royal `#0047BB` → `#4D8EFF` com ponta Sul iluminada em ciano `#38BDF8`, conforme referência em [ideia_004_conceito_a.jpg](referencias/ideia_004_conceito_a.jpg)). Produzir o vetor mestre e o conjunto completo de ícones multiplataforma cobrindo todas as superfícies do sistema operacional e da interface: Janela (`BrowserWindow`), Barra de Tarefas, System Tray, Menu Iniciar, instaladores (`electron-builder`), TitleBar e botão do rodapé do menu lateral (`IDEIA-003`).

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

### IDEIA-005: Modo de Tema Automático por Horário do Dia (Clean/Dark)

- **Status:** 💡 Nova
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

### IDEIA-006: Explorador de Objetos no Painel Lateral Direito Ocultável

- **Status:** 💡 Nova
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
