# Arquivo de Ideias — GruppeDesktop (Faixa 026 a 050)

> **Criado em:** 09-11-2026  
> **Última atualização:** 2026-12-29  
> **Versão:** 1.0  
> **Status das Ideias:** Ideias concluídas ou descartadas (histórico consolidado)

---

### IDEIA-026: Página de Configurações do Sistema (Layout GruppeDesktop, Geral, Editor/Formatador, Segurança e Backup)

- **Status:** 🚀 Promovida (branch: `feature/pacote-atualizacoes-v1`, concluída como `REC-009`)
- **Prioridade:** Alta
- **Complexidade:** Média
- **Esforço:** 🧠 High
- **Data de Registro:** 17-12-2026

**Descrição:**
Criar a página dedicada de **Configurações** do South, inspirada no layout do GruppeDesktop (menu lateral categorizado, campo de busca `Ctrl+F`, cards com salvamento automático, botões *Restaurar Padrão* e rodapé exibindo versão atual e botão *Verificar atualizações* integrado à `IDEIA-001`). A página será acessível pelo menu dropdown do rodapé (`IDEIA-003`) e pelo atalho `Ctrl+,`, iniciando já com a seleção dos modos do formatador SQL (`IDEIA-025`).

**Motivação:**
Centralizar todas as preferências do usuário em uma interface limpa, escalável e de fácil descoberta, evitando opções espalhadas ou configurações fixas em código.

**Impacto Esperado:**
Base arquitetural extensível para todas as preferências do South, melhor ergonomia no uso diário e experiência visual consistente nos modos Clean e Dark.

**Notas da Discussão:**
- **Estrutura de categorias inicial:**
  1. *Geral:* seleção de Tema (*Clean / Dark / Automático* — `IDEIA-003`/`IDEIA-005`), comportamento da janela (*Iniciar maximizada*, lembrar tamanho e posição), inicialização com o sistema e card dedicado **Atualizações do Aplicativo** (`IDEIA-001`: badges de *Versão Atual* e *Última verificação*, banner de status/progresso e botão **Verificar Atualizações**).
  2. *Editor SQL & Formatador:* cards visuais para alternar entre **Clássico** e **South** (`IDEIA-025`) com **preview ao vivo** de uma consulta formatada no próprio card, limite padrão de linhas por consulta, família e tamanho de fonte monoespaçada do editor (separada da fonte da interface) e opções futuras de autocomplete (`IDEIA-020`).
  3. *Segurança & Banco de Dados:* políticas de comandos destrutivos por ambiente (`IDEIA-011`) e modo padrão de controle de transações (`IDEIA-010`).
  4. *Dados & Backup:* exportar e importar preferências e conexões (mantendo proteção rigorosa de credenciais) e limpeza de cache local de metadados.
- **Melhorias aprovadas:**
  - Busca real por conteúdo (`Ctrl+F`) filtrando seções, títulos e descrições internas dos cards com destaque visual do item encontrado.
  - Separação clara entre a tipografia da interface e a fonte monoespaçada do Editor SQL e da Grade de Resultados.
  - Botões *Restaurar Padrão* por seção e global, além de indicador discreto de *"Salvo automaticamente"*.
- **Sinergias:** `IDEIA-001` (Auto-Update), `IDEIA-003` (Menu do Rodapé), `IDEIA-005` (Tema Automático), `IDEIA-010` (Transações), `IDEIA-011` (Proteção Destrutiva), `IDEIA-025` (Formatador Clássico/South), `IDEIA-027` (Customização Visual) e `IDEIA-028` (Atalhos de Teclado).

**Próximos Passos:**
- Criar store Zustand dedicada (`useSettingsStore`) com persistência local validada e migração segura de preferências.
- Implementar o layout base da página de Configurações usando exclusivamente tokens CSS (Clean e Dark) e entregar a primeira versão com as seções **Geral** e **Editor SQL & Formatador**.

---

### IDEIA-029: Modal de Novidades da Versão (WhatsNewModal) com Automação de Sincronização

- **Status:** 🚀 Promovida (branch: `feature/pacote-atualizacoes-v1`, concluída como `REC-011`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 17-12-2026

**Descrição:**
Implementar o **Modal de Novidades da Versão** (`WhatsNewModal`) do South seguindo arquitetura offline em 4 camadas inspirada no GruppeDesktop: contratos e fonte estática tipada (`src/renderer/components/WhatsNewModal/releasesData.ts`), componente modal renderizado via Portal React (`createPortal`) com histórico de versões em abas e filtros por categoria, orquestração de abertura automática por versão no startup com persistência local (`last_seen_version`) e abertura manual pelo item **Novidades da Versão** do menu do sistema (`REC-005`), além da automação de sincronização e auditoria (`npm run sync:whats-new` e `npm run audit:whats-new`).

**Motivação:**
Dar visibilidade imediata ao usuário final sempre que o aplicativo for atualizado (em especial após atualizações via `REC-010`), eliminando dependência de chamadas externas (100% offline), substituindo o aviso provisório já existente no menu do sistema (`REC-005`) e impedindo que notas de versão fiquem desatualizadas ou vazem termos internos de desenvolvimento.

**Impacto Esperado:**
Fechamento completo do ciclo de entregas e atualizações do pacote v1 (`REC-005` + `REC-010`), comunicação clara em linguagem corporativa sobre novos recursos, melhorias e correções, e garantia automatizada de alinhamento entre `package.json`, notas de lançamento (`project_docs/releases/vX.Y.Z.md` / `CHANGELOG.md`) e interface do usuário.

**Notas da Discussão:**
- **Camada de Dados Offline (`releasesData.ts` e tipos compartilhados):** definir `TipoItemRelease` (`'recurso' | 'melhoria' | 'correcao'`), `ItemRelease` (`tipo`, `titulo`, `descricao`, `detalhe?`) e `VersaoRelease` (`versao`, `data` em `DD-MM-YYYY`, `titulo`, `destaque`, `itens`), exportando a versão atual e o histórico ordenado da versão mais recente para a mais antiga diretamente no bundle.
- **Componente Visual (`WhatsNewModal.tsx`):** renderizado com `createPortal(..., document.body)`, `role="dialog"`, `aria-modal="true"`, fechamento por `Escape` ou clique no backdrop, barra de abas horizontal destacando a versão vigente com a tag **"Atual"**, prop opcional `initialVersion`, card de destaque executivo, filtros com contadores (`Todos`, `Recursos`, `Melhorias` e `Correções` condicional), cards com badges estilizados exclusivamente por tokens CSS (Clean, Dark e Dev) e rodapé exibindo a versão instalada e ações de fechamento.
- **Orquestração e Persistência (`App.tsx` e `ConnectionsSidebar.tsx`):** no boot, comparar a versão atual com a última versão visualizada persistida (leitura via configurações do sistema quando disponível com fallback em `localStorage`, salvando em ambos ao dispensar); conectar o botão **Novidades da Versão** do menu dropdown do sistema (`REC-005`) para abertura manual sob demanda; condicionar eventuais modais automáticos de inicialização a `!isWhatsNewOpen` para evitar sobreposição.
- **Automação e Quality Gate (`sync_whats_new.mjs`):** aproveitar e integrar o script em `.agents/bin/sync_whats_new.mjs` aos scripts `sync:whats-new` e `audit:whats-new` no `package.json` (e fluxos de release/integração contínua), realizando parse das seções públicas das notas de versão (`Novos Recursos`, `Modificações e Melhorias`, `Correções de Falhas`), gerando item neutro de manutenção para releases internas e bloqueando vazamentos técnicos na auditoria V8.

**Próximos Passos:**
- Promover `IDEIA-029` para recurso na branch `feature/pacote-atualizacoes-v1` após conclusão da homologação de `REC-007` e `REC-008`.
- Cobrir ordenação de versões, filtragem por categoria, detecção de versão vista e regras de sincronização/auditoria com testes unitários no Vitest.

---

### IDEIA-030: Animação de Abertura do Sistema — Conceito A ("Rumo ao Sul • 180°")

- **Status:** 🚀 Promovida (branch: `feature/pacote-atualizacoes-v1`, concluída como `REC-012`)
- **Prioridade:** Média
- **Complexidade:** Média
- **Esforço:** ⚡ Low
- **Data de Registro:** 17-12-2026

**Descrição:**
Implementar uma animação de apresentação na abertura da janela principal do South (**Conceito A — "Rumo ao Sul • 180°"**), construída 100% com React, CSS e SVG inline + um único `requestAnimationFrame` (zero bibliotecas externas de animação), unindo as duas metáforas do emblema oficial (`SouthLogo`): **bússola apontada para o Sul** e **anéis curvos de banco de dados**, encerrando com saída em **íris losangular** que revela o workspace do aplicativo.

**Motivação:**
Elevar a percepção de acabamento e identidade visual do South na inicialização, mantendo leveza extrema (sem dependências de animação), sincronizando a apresentação com o carregamento real do app para evitar flashes ou spinners genéricos e oferecendo controle total ao usuário (pular a qualquer momento e ativar/desativar nas Configurações).

**Impacto Esperado:**
Primeira impressão marcante e totalmente autoral ao abrir o South, transição fluida para a área de trabalho conectada ou tela inicial, respeito pleno à acessibilidade (`prefers-reduced-motion`) e integração coesa com as Configurações (`REC-009`) e com o Modal de Novidades (`REC-011`).

**Notas da Discussão:**
- **Arquitetura e Máquina de Estados (`aguardando` → `animando` → `saindo` → desmontado):**
  - Overlay `position: fixed; inset: 0;` montado exclusivamente na janela principal, sincronizado ao carregamento inicial (`loadConnections()` e `hydrateTheme()`), só iniciando saída quando o tempo mínimo da coreografia terminar **e** o aplicativo estiver pronto.
  - **Guarda de visibilidade:** inicia a coreografia apenas quando `document.visibilityState === 'visible'`; se a janela iniciar minimizada/oculta e demorar mais que o limite (4.000 ms) para aparecer, descarta a introdução imediatamente.
- **Coreografia Autoral do Conceito A (duração ágil de ~3,0 s a 3,4 s):**
  1. **Plano Cartográfico:** grade sutil com linhas de coordenadas, máscara radial e os quatro pontos cardeais discretos (`N`, `E`, `O` e destaque em `S` na base).
  2. **Convergência dos Motores:** 6 chips translúcidos (`PostgreSQL`, `MySQL`, `MSSQL`, `SELECT`, `PK`, `SSH`) surgem nas bordas, flutuam em `margin-top` (deixando `transform` livre) e são atraídos magneticamente para o núcleo.
  3. **Calibração da Rosa dos Ventos:** anel circular com 36 marcações de grau se desenha ao redor do núcleo enquanto um contador azimutal via `requestAnimationFrame` (`tabular-nums`) oscila e trava exatamente em `180° S`, acendendo o marcador Sul.
  4. **Gravação do Emblema South:** o corpo do emblema se cristaliza, os anéis curvos de banco de dados são traçados via `stroke-dashoffset` e as facetas ciano da Ponta Sul acendem com feixe vertical central e pulso suave de sonar.
  5. **Assinatura:** letras `S · O · U · T · H` sobem escalonadas com legenda (`PostgreSQL • MySQL • SQL Server`) e indicador `180° S • Pronto`.
  6. **Saída em Íris Losangular:** `clip-path: polygon(evenodd, ...)` com 10 vértices abrindo no formato exato do losango da marca (`pointer-events: none` durante a saída para permitir interação imediata).
- **Acessibilidade, Temas e Boas Práticas:**
  - Pular a qualquer momento por clique ou teclas `Escape`, `Enter` e `Espaço` (quando `ready === true`), com dica discreta após ~1,2 s.
  - Suporte nativo a `prefers-reduced-motion: reduce` (exibição simplificada rápida com fade suave).
  - Tematização 100% via tokens CSS (`Clean`, `Dark` e acento âmbar no `Modo Dev` com tag discreta `Dev`), utilizando prefixo exclusivo `south-splash-*` nos IDs de gradiente SVG para evitar colisão com `<SouthLogo />` montado na página e `animation-fill-mode: forwards` em animações de alto delay.
- **Integrações (`REC-009` e `REC-011`):**
  - Switch **"Animação de abertura"** (ativo por padrão) + botão **"Visualizar agora"** na seção **Geral** da página de Configurações (`REC-009`).
  - Orquestração no boot com o `WhatsNewModal` (`REC-011`): o modal de novidades só abre após o término da splash (`!showSplash`), evitando sobreposição visual.

**Próximos Passos:**
- Promover `IDEIA-030` na branch `feature/pacote-atualizacoes-v1` após fechamento da etapa atual.
- Implementar o componente, coreografia CSS/SVG, orquestração no `App.tsx`, opção na página de Configurações (`REC-009`) e testes unitários no Vitest.

---

### IDEIA-031: Preferências de Comportamento da Janela (Iniciar Maximizado e Minimizar para a Bandeja)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v6`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 19-12-2026

**Descrição:**
Adicionar duas opções na seção **Geral** da página de Configurações do Sistema (`REC-009`), ambas **desativadas por padrão**: (1) **Iniciar com janela maximizada**, fazendo com que a janela principal do South abra maximizada na inicialização; e (2) **Minimizar para a bandeja do sistema ao fechar**, interceptando o clique no botão de fechar da janela para ocultar o aplicativo na bandeja do sistema (*System Tray*) mantendo-o em execução em segundo plano, com ícone dedicado e menu de contexto para restaurar a janela ou encerrar o aplicativo definitivamente.

**Motivação:**
Oferecer maior controle ergonômico sobre o ciclo de vida da janela desktop, atendendo usuários que preferem trabalhar imediatamente em tela cheia ao abrir o South e aqueles que mantêm o cliente de banco aberto ao longo do expediente sem ocupar espaço na barra de tarefas nem encerrar conexões/abas por fechamento acidental.

**Impacto Esperado:**
Melhor experiência de uso diário no ambiente desktop, prevenção contra encerramento acidental de sessões de consulta e maior aderência ao padrão de aplicativos desktop nativos (Windows, Linux e macOS), sem alterar o comportamento padrão para usuários existentes.

**Notas da Discussão:**
- Ambas as opções devem nascer com valor padrão **desativado** (`false`), preservando o comportamento atual do aplicativo até que o usuário opte por habilitá-las.
- Integração direta na página de Configurações do Sistema (`REC-009`), seção **Geral** (bloco de Comportamento da Janela), com persistência local no arquivo de configurações do processo principal (`src/main/`) para aplicação imediata já na criação da `BrowserWindow`.
- Para a opção de minimizar para a bandeja do sistema (*System Tray*), reutilizar os micro-ícones já previstos em `build/` (`REC-002`) e disponibilizar ações no menu da bandeja (ex.: **Abrir South** / clique no ícone para restaurar e **Sair** para encerramento real, diferenciando fechamento da janela de encerramento completo do aplicativo e garantindo compatibilidade com o fluxo de atualização automática de `REC-010`).
- Manter a blindagem de termos técnicos na interface (rótulos claros em português como *"Iniciar com janela maximizada"* e *"Minimizar para a bandeja ao fechar"*).
- **Menu inteligente na bandeja (*System Tray*):** listar as conexões ativas com indicador visual e ação rápida **"Desconectar todas"** diretamente pelo menu da bandeja, permitindo encerrar sessões de banco rapidamente sem precisar restaurar a janela.
- **Memória de geometria e monitor:** quando *Iniciar com janela maximizada* estiver desativado, restaurar a última posição, tamanho e monitor em que a janela estava ao fechar (suporte ergonômico a múltiplos monitores).

**Próximos Passos:**
- Avaliar inclusão da `IDEIA-031` em um próximo pacote de atualizações no `.alerta.yaml` (via `/planejar-pacote`).
- Ao promover para recurso, especificar contratos IPC de preferências de janela, ciclo de vida do ícone de bandeja por sistema operacional (Windows, Linux e macOS) e testes unitários no Vitest.

---

### IDEIA-032: Instância Única do Aplicativo com Foco na Janela Principal

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v6`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 19-12-2026

**Descrição:**
Garantir que o South execute apenas uma instância ativa por ambiente no sistema operacional utilizando o mecanismo nativo de bloqueio de instância única do Electron (`app.requestSingleInstanceLock()` e evento `second-instance`). Caso o usuário clique novamente no ícone do aplicativo enquanto ele já estiver aberto, a segunda tentativa deve encerrar imediatamente e a instância existente deve restaurar (caso minimizada ou oculta na bandeja do sistema), exibir e trazer a janela principal para o primeiro plano.

**Motivação:**
Evitar a abertura acidental de múltiplas janelas independentes do aplicativo em produção ao clicar repetidamente no atalho ou ícone da área de trabalho, prevenindo confusão de contexto, duplicação de conexões/abas e consumo desnecessário de memória.

**Impacto Esperado:**
Comportamento previsível e aderente ao padrão de aplicativos desktop modernos, menor consumo de recursos do sistema e transição rápida para a sessão já aberta do South.

**Notas da Discussão:**
- Chamar `app.requestSingleInstanceLock()` em `src/main/index.ts` imediatamente após `app.setPath('userData', devUserDataPath)` e antes da criação da janela principal; se retornar `false`, encerrar o processo secundário imediatamente via `app.quit()`.
- No listener de `second-instance`, localizar a janela principal existente, restaurá-la se estiver minimizada (`isMinimized() → restore()`), exibi-la caso esteja oculta na bandeja do sistema (`show()`) e trazê-la para frente (`focus()`).
- Sinergia direta com `IDEIA-031` (Minimizar para a Bandeja): quando o aplicativo estiver oculto na bandeja, clicar no atalho do sistema voltará a exibir a janela principal em vez de abrir uma segunda instância.
- Compatibilidade com `REC-003` (Modo Dev): como `resolveDevUserDataPath` já isola o diretório `userData` em modo de desenvolvimento, o bloqueio de instância única em produção não impede executar uma instância de desenvolvimento simultaneamente.
- **Abertura direta de arquivos `.sql` na instância ativa:** aproveitar o evento `second-instance` para receber argumentos de linha de comando (ex.: duplo clique em um arquivo `.sql` no sistema operacional) e abrir o script diretamente em uma nova aba da instância já em execução (sinergia com `IDEIA-038`).

**Próximos Passos:**
- Avaliar inclusão conjunta de `IDEIA-032` e `IDEIA-031` em um próximo pacote de atualizações no `.alerta.yaml` (via `/planejar-pacote`).
- Ao promover para recurso, especificar comportamento por plataforma (Windows, Linux e macOS) e cobrir a lógica de guarda/foco com testes unitários no Vitest.

---

### IDEIA-033: Indicador de Ambiente e Tooltip Enriquecida nas Conexões da Barra Lateral Recolhida

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v6`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 19-12-2026

**Descrição:**
Aprimorar os botões de conexão exibidos quando a barra lateral de conexões está recolhida no modo compacto (`REC-004`), adicionando duas melhorias visuais e informativas: (1) um indicador visual claro do ambiente da conexão (**Desenvolvimento**, **Homologação** ou **Produção**) diretamente no botão compacto — em paridade semântica com as tags de ambiente exibidas no modo expandido —, convivendo sem ambiguidade com o indicador de status da conexão (conectado, conectando, erro ou desconectado); e (2) uma tooltip estilizada mais completa e estruturada ao passar o mouse sobre o botão recolhido, exibindo informações adicionais que facilitem diferenciar conexões semelhantes (como grupo/pasta da conexão, banco de dados padrão, status atual da conexão, usuário ou uso de túnel SSH, além de nome, ambiente, motor e servidor/porta já exibidos).

**Motivação:**
No modo recolhido atual, todos os botões de conexão apresentam o mesmo ícone genérico diferenciado apenas pela bolinha de status, dificultando distinguir visualmente conexões de **Produção** das de **Desenvolvimento** ou **Homologação** — especialmente quando há conexões com nomes curtos e repetidos em grupos diferentes (por exemplo, `Dev` e `Prod` dentro de um grupo específico). Além disso, a tooltip atual omite o grupo/pasta e o banco de dados padrão, obrigando o usuário a expandir a barra lateral ou clicar na conexão para confirmar qual servidor está selecionando.

**Impacto Esperado:**
Maior segurança operacional (reconhecimento visual imediato de conexões de Produção mesmo com a barra recolhida), identificação mais rápida da conexão correta via tooltip sem precisar expandir o menu lateral e melhoria direta na ergonomia do modo compacto (`REC-004`).

**Notas da Discussão:**
- **Indicador visual de ambiente no botão compacto (`ConnectionsSidebar.tsx`):** avaliar na etapa de especificação visual (UX/UI) a melhor representação no espaço reduzido sem conflitar com o ponto de status (bolinha no canto superior direito) — por exemplo, faixa/borda lateral ou inferior colorida por ambiente, mini-badge discreto (`D`/`H`/`P` ou `Dev`/`Hml`/`Prod`) ou acento visual usando exclusivamente os tokens CSS já definidos para `Dev` (verde), `Homolog` (âmbar) e `Prod` (vermelho) nos modos Clean e Dark.
- **Tooltip enriquecida no modo recolhido:** manter o componente oficial `Tooltip` do Design System (`REC-001`) com layout limpo e hierarquia visual clara, incluindo:
  - **Grupo / Pasta** da conexão (quando preenchido, ex.: `Poly`, `Gruppe`), fundamental para desambiguar nomes genéricos;
  - **Nome da conexão** e **Badge/rótulo de ambiente** (Desenvolvimento, Homologação ou Produção);
  - **Status atual da conexão** (Conectado, Conectando, Erro ao conectar ou Desconectado);
  - **Motor e Servidor** (`host:porta`);
  - **Banco de dados padrão** (quando configurado) e indicação discreta de **SSH/SSL** quando ativos.
- Garantir contraste mínimo WCAG AA em ambos os temas (Clean e Dark) e blindagem total de termos técnicos na interface.
- **Decisão alinhada (21-12-2026):** adotar no botão compacto o **monograma inteligente** (iniciais da conexão ou grupo, ex.: `Po`, `Gr`) combinado à **faixa lateral colorida por ambiente** (verde para Desenvolvimento, âmbar para Homologação e vermelho para Produção, usando exclusivamente tokens CSS Clean/Dark), ao **ponto de status** no canto e à **tooltip enriquecida** (via componente oficial `Tooltip`). Ações rápidas por clique direito ou clique do meio (*middle-click*) ficam fora do escopo desta entrega.

**Próximos Passos:**
- Avaliar inclusão da `IDEIA-033` em um próximo pacote de atualizações no `.alerta.yaml` (via `/planejar-pacote`).
- Ao promover para recurso, definir o layout exato do indicador de ambiente no botão compacto e a estrutura final da tooltip no componente `ConnectionsSidebar.tsx`, com cobertura de testes unitários no Vitest.

---

### IDEIA-034: Adaptação da Caixa de Palavras-Chave no Autocomplete ao Padrão de Formatação SQL (Modo South)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v6`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 19-12-2026

**Descrição:**
Sincronizar a capitalização das palavras-chave SQL exibidas e inseridas pelo autocomplete contextual do Editor SQL (`REC-016`) com o padrão de formatação SQL ativo (`REC-017`). Quando o modo de formatação estiver configurado como **South** (que adota palavras-chave em minúsculas, ex.: `select`, `from`, `where`, `insert`), o menu de sugestões deve exibir as palavras-chave em caixa baixa e inseri-las no editor em caixa baixa ao confirmar a sugestão. Quando o modo ativo for **Clássico**, o comportamento atual em caixa alta (`SELECT`, `FROM`, `WHERE`, `INSERT`) permanece preservado.

**Motivação:**
Atualmente, mesmo com o padrão **South** selecionado na barra do Editor SQL ou nas Configurações do Sistema, o autocomplete sugere e insere palavras-chave sempre em caixa alta, quebrando a consistência visual durante a digitação e obrigando o usuário a reformatar a consulta manualmente para adequá-la ao estilo South.

**Impacto Esperado:**
Maior fluidez e consistência na escrita de consultas SQL no modo South, reduzindo a necessidade de formatação corretiva após aceitar sugestões do autocomplete e integrando de forma coesa os recursos de autocomplete (`REC-016`) e padrões de formatação (`REC-017`).

**Notas da Discussão:**
- A regra aplica-se exclusivamente a sugestões classificadas como **palavra-chave** SQL (e cláusulas/operadores SQL sugeridos pelo autocomplete), preservando integralmente a grafia original de identificadores do banco de dados (schemas, tabelas, *views*, colunas e aliases).
- A capitalização deve refletir imediatamente a troca do seletor rápido (`Clássico` / `South`) na barra de ferramentas do Editor SQL, sem necessidade de reiniciar ou reabrir a aba.
- A busca/filtragem das sugestões deve continuar insensível a maiúsculas e minúsculas (*case-insensitive*), garantindo correspondência independentemente de como o usuário digitar.
- **Decisão alinhada (21-12-2026):** adaptar **palavras-chave e funções SQL nativas** (ex.: `count()`, `coalesce()`, `cast()`) **sempre** ao padrão de formatação ativo (minúsculas no modo **South** e maiúsculas no modo **Clássico**), sem exceção para digitação manual em caixa alta. Identificadores de banco de dados (schemas, tabelas, *views*, colunas e aliases) permanecem com sua grafia original preservada.

**Próximos Passos:**
- Avaliar inclusão da `IDEIA-034` em um próximo pacote de atualizações no `.alerta.yaml` (via `/planejar-pacote`).
- Ao promover para recurso, conectar o motor de sugestões do Editor SQL ao estado do padrão de formatação ativo (`REC-017`) e cobrir ambos os modos (`Clássico` e `South`) com testes unitários no Vitest.

---

### IDEIA-035: Redimensionamento de Painéis da Interface por Arraste do Mouse

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v6`)
- **Prioridade:** Alta
- **Complexidade:** Média
- **Esforço:** ⚡ Low
- **Data de Registro:** 19-12-2026

**Descrição:**
Adicionar divisores interativos (*splitters*) arrastáveis com o mouse entre os principais painéis da área de trabalho do South, seguindo o comportamento padrão de clientes SGBD de mercado como o DBeaver. O usuário poderá ajustar livremente: (1) a largura do **Menu Lateral de Conexões** (quando expandido), (2) a proporção vertical entre o **Editor SQL** e a **Grade de Resultados**, e (3) a largura do **Explorador de Objetos** no painel lateral direito (quando visível), respeitando tamanhos mínimos e máximos seguros e persistindo as dimensões escolhidas entre sessões.

**Motivação:**
Atualmente os painéis possuem dimensões fixas, o que limita a produtividade em cenários variados — como consultas SQL longas que exigem mais área no editor, tabelas com muitas linhas/colunas que exigem mais espaço na grade de resultados ou bancos com nomes extensos que ficam truncados no Explorador de Objetos e no Menu de Conexões.

**Impacto Esperado:**
Ganho expressivo de ergonomia e produtividade no uso diário, melhor aproveitamento de monitores de diferentes resoluções (notebooks e telas *ultrawide*) e experiência alinhada às expectativas de usuários acostumados a clientes SGBD consolidados.

**Notas da Discussão:**
- **Divisores previstos na primeira entrega:**
  1. Vertical esquerdo: Menu Lateral de Conexões (ativo apenas no modo expandido; preservando largura fixa quando recolhido via `REC-004`).
  2. Horizontal central: Editor SQL (topo) ↔ Grade de Resultados (base).
  3. Vertical direito: Área Principal ↔ Explorador de Objetos (`REC-007`, ativo quando o painel estiver visível).
- **Experiência visual e interação:** cursor adequado (`col-resize` / `row-resize`), área de clique confortável com realce discreto no *hover* e durante o arraste usando exclusivamente tokens CSS do Design System (modos Clean e Dark), bloqueio de seleção acidental de texto durante o arraste e duplo clique no divisor para restaurar a dimensão padrão.
- **Limites e persistência:** aplicar limites mínimos e máximos (*clamp*) responsivos ao redimensionamento da janela principal para impedir que qualquer painel desapareça ou quebre o layout, e salvar as dimensões localmente para restaurá-las ao reabrir o South.
- **Reutilização:** encapsular a lógica em um componente/hook reutilizável de divisor arrastável para facilitar futura adoção em painéis acoplados (como `IDEIA-012` e `IDEIA-015`).
- **Decisão alinhada (21-12-2026):** incluir os **3 divisores arrastáveis** (Menu Lateral de Conexões expandido, Editor SQL ↔ Grade de Resultados e Explorador de Objetos) com limites mínimos/máximos, persistência local e duplo clique no divisor para restaurar o padrão, **mais** os **presets de proporção** (**Foco Editor 80/20**, **Equilibrado 50/50** e **Foco Resultados 20/80**) e **duplo clique na barra da Grade de Resultados** para maximizar/restaurar rapidamente a visualização dos dados.

**Próximos Passos:**
- Avaliar inclusão da `IDEIA-035` em um próximo pacote de atualizações no `.alerta.yaml` (via `/planejar-pacote`).
- Ao promover para recurso, definir limites mínimos/máximos por painel, estratégia de persistência na store/configurações e testes unitários de cálculo de dimensões e *clamp* no Vitest.

---

### IDEIA-036: Busca Parcial e Difusa (Fuzzy Matching) nas Sugestões do Autocomplete SQL

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v6`)
- **Prioridade:** Alta
- **Complexidade:** Média
- **Esforço:** ⚡ Low
- **Data de Registro:** 19-12-2026

**Descrição:**
Evoluir o algoritmo de filtragem e ranqueamento do autocomplete contextual do Editor SQL (`REC-016`) para suportar correspondência parcial em qualquer posição (*substring / contains*) e busca difusa por subsequência (*fuzzy matching* ignorando separadores como `_`), no mesmo padrão de agilidade do DBeaver. Dessa forma, o usuário consegue localizar rapidamente colunas, tabelas, *views* e schemas digitando apenas parte do nome ou letras em sequência — por exemplo: digitar `dele` ou `delet` encontra `D_E_L_E_T_`; digitar `filial` encontra `zc3_filial`; digitar `cd` traz todos os campos contendo a sequência `cd` (como `zc3_cd_2f`, `zc3_cd_3a` e `zc3_acomde`).

**Motivação:**
Em bases corporativas (como sistemas legados e bancos com prefixos padronizados de tabela nas colunas, ex.: `zc3_*`, `D_E_L_E_T_`), exigir correspondência apenas por prefixo obriga o usuário a digitar o prefixo inteiro ou lembrar separadores exatos antes de encontrar o campo desejado, reduzindo significativamente a velocidade de escrita de consultas SQL.

**Impacto Esperado:**
Aumento expressivo na velocidade e precisão ao escrever consultas SQL em bancos com convenções de nomenclatura extensas ou com separadores, aproximando a experiência de digitação do South ao padrão de produtividade do DBeaver.

**Notas da Discussão:**
- **Critérios de correspondência e ordenação por relevância (score):**
  1. Correspondência exata (maior prioridade);
  2. Correspondência por prefixo no início do identificador;
  3. Correspondência no início de um segmento após separador (`_` ou mudança de caixa, ex.: `filial` em `zc3_filial`, `cd` em `zc3_cd_2f`);
  4. Correspondência contígua em qualquer posição (*contains*);
  5. Correspondência por subsequência ordenada (*fuzzy matching*, ex.: `dele` / `delet` em `D_E_L_E_T_`, `cd` em `zc3_acomde`), priorizando menor distância entre os caracteres casados.
- **Escopo de aplicação:** aplicar a busca parcial e difusa principalmente para **colunas**, **tabelas**, *views* e **schemas** (incluindo contexto qualificado após ponto, ex.: `zc3.dele` ou `zc3.cd`). Para **palavras-chave SQL**, avaliar manter ranqueamento mais estrito (prefixo/contíguo) para não poluir a lista quando o usuário busca identificadores curtos.
- **Destaque visual opcional:** realçar na lista de sugestões os caracteres que casaram com o texto digitado, facilitando a leitura imediata do motivo da sugestão (respeitando tokens CSS dos modos Clean e Dark).
- **Desempenho:** garantir execução leve e instantânea mesmo em tabelas com centenas de colunas, mantendo limite de exibição e ordenação determinística.
- **Decisão alinhada (21-12-2026):** adotar **busca parcial e difusa (*fuzzy matching*) em identificadores** (colunas, tabelas, *views* e schemas) com os **5 níveis de pontuação**, **busca estrita (prefixo/contíguo) para palavras-chave SQL** e **destaque visual dos caracteres casados** na lista de sugestões (negrito e cor de acento do tema, via tokens CSS Clean/Dark). O aprendizado de frequência local (MRU por tabela/contexto) fica fora do escopo desta entrega.

**Próximos Passos:**
- Avaliar inclusão conjunta de `IDEIA-036` e `IDEIA-034` (melhorias de autocomplete SQL) em um próximo pacote de atualizações no `.alerta.yaml` (via `/planejar-pacote`).
- Ao promover para recurso, implementar a função pura de *fuzzy matching* e pontuação no motor de autocomplete (`REC-016`) e cobrir todos os casos de exemplo (`dele` → `D_E_L_E_T_`, `filial` → `zc3_filial`, `cd` → `zc3_cd_*` / `zc3_acomde`) com testes unitários no Vitest.

---

### IDEIA-037: Indentação Automática Contextual no Editor SQL com Opção nas Configurações

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v6`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 19-12-2026

**Descrição:**
Implementar indentação automática contextual ao pressionar `Enter` no Editor SQL (`RF-003`), preservando a indentação da linha imediatamente superior durante a edição de consultas formatadas em múltiplos níveis e retornando automaticamente à coluna inicial quando a instrução terminar com ponto e vírgula (`;`) ou quando a linha superior não possuir indentação. O comportamento deve ser controlável por uma opção dedicada na página de Configurações do Sistema (`REC-009`, seção **Editor / Formatador**), nascendo **ativada por padrão**.

**Motivação:**
Ao editar consultas SQL já indentadas em vários níveis (por exemplo, adicionando novas condições `and` em uma cláusula `where`), pressionar `Enter` atualmente posiciona o cursor no início da linha, exigindo alinhamento manual repetitivo com espaços ou `Tab`. Por outro lado, após encerrar uma instrução com `;`, manter a indentação da última linha obrigaria o usuário a apagar espaços antes de iniciar a próxima consulta.

**Impacto Esperado:**
Escrita de consultas SQL mais fluida, rápida e ergonômica (em paridade com editores como o DBeaver), reduzindo ajustes manuais de espaçamento durante a edição e oferecendo controle opcional nas Configurações para usuários que prefiram quebra de linha sem indentação automática.

**Notas da Discussão:**
- **Três cenários canônicos de comportamento ao pressionar `Enter`:**
  1. **Linha indentada em continuação (sem `;` ao final):** insere quebra de linha seguida dos mesmos caracteres de indentação (espaços ou tabs) da linha superior, posicionando o cursor exatamente na mesma coluna.
  2. **Linha indentada encerrada com `;` (ignorando espaços em branco finais após `;`):** reconhece o fim da instrução SQL e posiciona o cursor na coluna inicial (`0`) da nova linha, sem copiar a indentação anterior.
  3. **Linha única sem indentação (com ou sem `;`):** posiciona o cursor na coluna inicial (`0`) da próxima linha.
- **Integração com Configurações (`REC-009`):** adicionar switch na seção **Editor / Formatador** (rótulo amigável em português, ex.: *"Manter indentação automática ao quebrar linha"*), com valor padrão **ativado** (`true`) e persistência nas configurações locais do aplicativo.
- **Interação com autocomplete e desfazer:** garantir que o tratamento da tecla `Enter` não conflite com a confirmação de itens abertos no menu de autocomplete (`REC-016`) e preserve corretamente o histórico de desfazer/refazer do editor.
- **Decisão alinhada (21-12-2026):** incluir os **3 cenários canônicos** ao pressionar `Enter` (manter indentação da linha superior sem `;`, resetar para coluna `0` após `;` ignorando espaços finais, e manter coluna `0` em linha sem indentação) somados ao **switch nas Configurações** (`Editor / Formatador`, ativado por padrão e persistido localmente). Incremento automático após abertura de parêntese `(` em subconsultas/CTEs e recuo inteligente (*Smart Outdent*) em cláusulas principais ficam fora do escopo desta entrega.

**Próximos Passos:**
- Avaliar inclusão da `IDEIA-037` junto às demais melhorias do Editor SQL (`IDEIA-034`, `IDEIA-036`) em um próximo pacote de atualizações no `.alerta.yaml` (via `/planejar-pacote`).
- Ao promover para recurso, implementar a função pura de cálculo de indentação da próxima linha, integrar ao manipulador de teclado do Editor SQL e à página de Configurações (`REC-009`), e cobrir os três cenários com testes unitários no Vitest.

---

### IDEIA-039: Controle de Zoom Geral da Aplicação (Atalhos, Configurações e Persistência)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v6`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 19-12-2026

**Descrição:**
Permitir ao usuário ajustar o nível de zoom geral de toda a interface do South dentro de uma faixa segura (`75%` a `150%`, com padrão `100%` e incrementos de `5%` ou `10%`), utilizando a API nativa de escala do Electron (`webContents.setZoomFactor()`) no processo principal. O controle ficará acessível tanto por atalhos de teclado globais da janela (`Ctrl + +` / `Ctrl + =` para aumentar, `Ctrl + -` para diminuir e `Ctrl + 0` para restaurar `100%`) quanto por um controle dedicado na página de Configurações do Sistema (`REC-009`), com feedback visual discreto do percentual aplicado e persistência automática entre sessões.

**Motivação:**
Diferentes resoluções de monitor, escalas de sistema operacional e preferências de acessibilidade visual fazem com que o tamanho padrão da interface possa parecer grande demais em telas menores (reduzindo área útil da grade de resultados e do editor) ou pequeno demais em monitores de alta densidade.

**Impacto Esperado:**
Conforto visual imediato para qualquer perfil de monitor ou preferência ergonômica, ganho de acessibilidade e experiência alinhada ao padrão de aplicativos desktop modernos sem comprometer a nitidez vetorial nem o posicionamento de popovers e tooltips.

**Notas da Discussão:**
- **Implementação via processo principal (`src/main/`):** utilizar `webContents.setZoomFactor(factor)` em vez de CSS `zoom` ou `transform: scale()`, garantindo escala uniforme do viewport sem distorcer cálculos de coordenadas de tooltips (`REC-001`), modais e dropdown de autocomplete (`REC-016`).
- **Aplicação imediata no boot:** restaurar o fator de zoom salvo antes ou no momento da exibição da janela principal (`BrowserWindow`) para evitar salto visual na abertura.
- **Controles e feedback:**
  - Atalhos `Ctrl + +` / `Ctrl + =`, `Ctrl + -` e `Ctrl + 0` (no macOS: `Cmd`), exibindo um indicador rápido discreto (toast ou pill temporário) com o percentual atual;
  - Seletor/controle deslizante na página de Configurações (`REC-009`) com botão **Restaurar 100%** e possibilidade de exibir acesso rápido no menu dropdown do sistema (`REC-005`).
- **Sinergia:** complementa a `IDEIA-027` (*Customização Visual / Modo de Densidade Compacta*) e a `IDEIA-028` (*Atalhos de Teclado Customizáveis*), mantendo independência para entrega rápida.
- **Zoom independente da fonte do Editor SQL:** manter `Ctrl + +` / `Ctrl + -` para o zoom global da interface e disponibilizar `Ctrl + Scroll` dentro da área do Editor SQL para ajustar exclusivamente o tamanho da fonte do código (com opção de restauração independente).

**Próximos Passos:**
- Avaliar inclusão da `IDEIA-039` em um próximo pacote de atualizações no `.alerta.yaml` (via `/planejar-pacote`).
- Ao promover para recurso, definir contratos IPC para leitura/atualização do zoom, validar limites (*clamp* `0.75`–`1.50`), conferir posicionamento de tooltips/autocomplete em zoom extremo e cobrir a lógica de cálculo/normalização com testes unitários no Vitest.

---

### IDEIA-041: Campo "Banco de dados" em branco por padrão ao criar nova conexão

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v8`)
- **Prioridade:** Baixa
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 21-12-2026

**Descrição:**
Ao abrir o modal **Nova Conexão**, o campo **Banco de dados** deve iniciar em branco (com placeholder orientativo), em vez de vir pré-preenchido com `'postgres'`.

**Motivação:**
Atualmente, o valor padrão `'postgres'` permanece preenchido mesmo quando o usuário troca o motor do banco (ex.: para SQL Server / MSSQL ou MySQL), o que pode passar despercebido e gerar erros de conexão desnecessários (como ocorreu no cenário do `BUG-003`).

**Impacto Esperado:**
Redução de erros de configuração ao cadastrar novas conexões, principalmente para motores diferentes de PostgreSQL, tornando o preenchimento explícito e intencional pelo usuário.

**Notas da Discussão:**
- Verificar o comportamento ao alternar o **Motor do banco** no modal **Nova Conexão** (se o campo deve permanecer vazio ou exibir apenas placeholder contextual por motor, sem gravar valor real).
- Conferir se a validação de formulário exige preenchimento do campo **Banco de dados** antes de testar ou salvar a conexão.
- **Placeholder dinâmico por motor:** manter o campo vazio por padrão, exibindo dica orientativa conforme o motor selecionado (ex.: *"Ex.: meu_banco (padrão PostgreSQL: postgres)"* ou *"Ex.: master ou nome do banco"* no MSSQL), combinado à listagem rápida de bancos disponíveis ao acionar o combobox de bancos (`REC-008`) ou testar a conexão.

**Próximos Passos:**
- Avaliar inclusão da `IDEIA-041` em um próximo pacote de atualizações no `.alerta.yaml` (via `/planejar-pacote`).

---

### IDEIA-042: Suporte a Desfazer (Ctrl+Z) e Refazer (Ctrl+Y) no Editor SQL

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v8`)
- **Prioridade:** Alta
- **Complexidade:** Média
- **Esforço:** ⚡ Low
- **Data de Registro:** 21-12-2026

**Descrição:**
Implementar um histórico dedicado de desfazer (*undo*) e refazer (*redo*) por aba no Editor SQL, acionado pelos atalhos `Ctrl+Z` (desfazer) e `Ctrl+Y` (refazer), além de suporte complementar a `Ctrl+Shift+Z` (e equivalentes `Cmd+Z` / `Cmd+Shift+Z` no macOS). O histórico deve preservar edições manuais agrupadas de forma natural (coalescência de digitação) e também edições programáticas — como inserções do autocomplete, formatação SQL e indentação automática — restaurando corretamente o texto e a posição/seleção do cursor.

**Motivação:**
Em editores controlados baseados em estado React, atualizações programáticas no conteúdo (como formatação SQL, aplicação de sugestões do autocomplete e indentação automática) limpam ou quebram a pilha nativa de desfazer/refazer do navegador. Isso impede o usuário de reverter alterações acidentais, formatações indesejadas ou exclusões de trechos de consulta, prejudicando a produtividade e a segurança durante a escrita de scripts SQL.

**Impacto Esperado:**
Experiência de edição mais confiável, previsível e alinhada a IDEs e clientes de banco de dados modernos, reduzindo retrabalho e risco de perda de código SQL durante a composição e refatoração de consultas.

**Notas da Discussão:**
- Manter pilha independente por aba do Editor SQL (`tabs`), garantindo que desfazer/refazer em uma aba nunca afete o histórico de outra.
- Garantir que ações programáticas do editor (autocomplete, formatação SQL, indentação automática e inserção de snippets/DDL) registrem snapshots explícitos antes e depois da transformação para permitir reversão em um único `Ctrl+Z`.
- Aplicar agrupamento inteligente (*debounce* / quebra por espaço, nova linha ou pausa) para digitação contínua, evitando desfazer caractere por caractere.
- Definir limite seguro de profundidade da pilha por aba (ex.: 100 a 200 entradas) para manter o consumo de memória enxuto.
- Avaliar, na fase de especificação, a inclusão opcional de botões discretos de Desfazer/Refazer na barra de ferramentas do editor (com tooltips estilizadas) e compatibilidade futura com atalhos customizáveis (`IDEIA-028`).
- **Snapshot atômico em operações compostas:** garantir que ações como **Formatar SQL** e aceitação de sugestão do **Autocomplete** sejam revertidas em um único `Ctrl+Z`, sem exigir múltiplos desfazimentos intermediários.
- **Botões opcionais com estado na barra do editor:** exibir botões discretos de Desfazer/Refazer habilitados conforme o estado da pilha, com tooltip estilizada indicando a ação pendente (ex.: *"Desfazer formatação"*).
- **Persistência da pilha entre trocas de aba:** armazenar o histórico por aba na store do editor, preservando a pilha ao alternar entre consultas e limpando-a apenas ao fechar a aba.

**Próximos Passos:**
- Avaliar inclusão da `IDEIA-042` em um próximo pacote de atualizações no `.alerta.yaml` (via `/planejar-pacote`).
- Ao promover para recurso, detalhar a arquitetura da pilha de histórico por aba (com restauração de `selectionStart`/`selectionEnd`) e cobrir fluxos de digitação, formatação, autocomplete e troca de abas com testes unitários no Vitest.

---

### IDEIA-043: Sugestão Contextual de Aliases Declarados na Instrução no Autocomplete SQL

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v8`)
- **Prioridade:** Alta
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 21-12-2026

**Descrição:**
Evoluir o motor de autocomplete contextual do Editor SQL para detectar aliases de tabelas e subconsultas declarados na instrução ativa (como `FROM zc3010 processo`, `FROM tabela AS alias`, `JOIN outra_tabela alias`) e exibi-los como itens sugeridos na própria lista de sugestões em cláusulas de expressão (`SELECT`, `WHERE`, `ON`, `GROUP BY`, `ORDER BY`, `HAVING`, `SET`). Por exemplo, ao digitar `and proc` em uma cláusula `WHERE` contendo `from zc3010 processo`, o autocomplete deve sugerir o alias `processo` (com indicação visual de tipo **Alias** e origem `zc3010` no painel de detalhes), em vez de listar apenas colunas com correspondência difusa como `ZC3_PROTOC`.

**Motivação:**
Embora o autocomplete já reconheça os aliases da consulta para resolver colunas após o ponto (`processo.`) e exibir a origem no painel de detalhes (`zc3010 (processo)`), ele ainda não sugere o próprio identificador do alias durante a digitação. Em consultas com múltiplos `JOIN`s ou nomes de aliases descritivos (como `processo`, `cliente`, `pedido`), o usuário precisa digitar o alias inteiro manualmente antes de obter sugestões de colunas, além de sofrer interferência de correspondências parciais/difusas com nomes de colunas.

**Impacto Esperado:**
Maior fluidez e velocidade na escrita de consultas qualificadas por alias, redução de erros de digitação e melhor aproveitamento conjunto do autocomplete contextual (`REC-016`) e da busca difusa (`REC-022`), com ranqueamento mais intuitivo quando o prefixo digitado coincide com um alias ativo na instrução.

**Notas da Discussão:**
- **Escopo da instrução:** considerar apenas os aliases declarados na instrução SQL atual (delimitada por `;` ou bloco sob o cursor), evitando vazamento de aliases de outras consultas na mesma aba.
- **Priorização no ranqueamento:** quando o token digitado corresponder por prefixo exato a um alias declarado (ex.: `proc` → `processo`), dar prioridade equivalente ou superior a correspondências difusas de colunas (ex.: `ZC3_PROTOC`), preservando a busca parcial/difusa (`REC-022`).
- **Apresentação na lista e painel de detalhes:** exibir ícone e rótulo semântico claro (ex.: badge **Alias** e tabela de origem associada no painel lateral de inspeção), seguindo exclusivamente tokens CSS do Design System (modos Clean e Dark).
- **Experiência após confirmação do alias:** avaliar na especificação se a aceitação de um alias insere apenas o identificador (`processo`) ou oferece fluxo facilitado ao digitar `.` logo em seguida para abrir imediatamente as colunas daquela tabela.
- **Cláusulas aplicáveis:** sugerir aliases em `SELECT`, `WHERE`, `ON`, `GROUP BY`, `ORDER BY`, `HAVING`, `SET` e subconsultas correlacionadas; não sugerir na posição de nome de tabela logo após `FROM`/`JOIN`.
- **Fluxo acelerado pós-confirmação do alias:** ao confirmar um alias (ex.: `processo`) com `Enter`/`Tab`, inserir `processo.` (ou disparar automaticamente a lista de colunas logo após o ponto), eliminando um passo extra no fluxo alias → coluna.
- **Suporte a subconsultas e blocos `with`:** detectar também aliases declarados em expressões de tabela comuns (`with resumo as (...)`) e subconsultas no `from (...) alias`, além de tabelas físicas.
- **Desempate de ranking claro:** atribuir bônus de pontuação para prefixo exato de alias sobre correspondência difusa de coluna (`proc` → `processo` sempre acima de `ZC3_PROTOC`), evitando seleções acidentais ao pressionar `Enter`.

**Próximos Passos:**
- Avaliar inclusão da `IDEIA-043` em um próximo pacote de atualizações no `.alerta.yaml` (via `/planejar-pacote`).
- Ao promover para recurso, reaproveitar o parser de aliases já existente no motor de autocomplete (`REC-016`), adicionar a categoria de sugestão de alias com ordenação adequada frente à busca difusa (`REC-022`) e cobrir cenários com `FROM`, `JOIN`, subconsultas e múltiplas instruções por aba no Vitest.

---

### IDEIA-044: Coloração de Níveis de Indentação no Editor SQL (Indent-Rainbow)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v8`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 21-12-2026

**Descrição:**
Adicionar ao Editor SQL um recurso visual inspirado na extensão *Indent-Rainbow* do Visual Studio Code, preenchendo os blocos de espaços de indentação a partir da coluna 0 com faixas coloridas distintas que indicam claramente o nível de profundidade de cada linha. A quantidade de espaços por nível deve ser configurável (com valor padrão `2`), as cores devem ser suaves, legíveis e adaptadas aos modos **Clean** e **Dark** seguindo literalmente a sequência do arco-íris (vermelho, laranja, amarelo, verde, azul, anil e violeta, repetindo ciclicamente em níveis mais profundos), e o recurso deve poder ser ativado ou desativado na página de Configurações do Sistema.

**Motivação:**
Em consultas SQL extensas com subconsultas aninhadas, múltiplos blocos `case`, `JOIN`s e cláusulas compostas, acompanhar visualmente o alinhamento vertical e o nível de indentação a partir da coluna 0 facilita a leitura, reduz erros de estrutura e melhora a ergonomia durante a edição — especialmente em conjunto com a indentação automática contextual (`REC-023`) e a formatação SQL (`REC-017`).

**Impacto Esperado:**
Leitura mais rápida e agradável de scripts SQL complexos, identificação imediata de desalinhamentos ou níveis de aninhamento e maior personalização do Editor SQL sem comprometer a leveza da interface.

**Notas da Discussão:**
- **Sequência literal do arco-íris:** aplicar 7 tons suaves na ordem clássica (vermelho → laranja → amarelo → verde → azul → anil/índigo → violeta), reiniciando o ciclo para níveis superiores ao 7º.
- **Paridade entre temas (Clean e Dark):** definir exclusivamente tokens CSS dedicados em `src/renderer/styles/` (com baixa opacidade/saturação calibrada para cada tema), garantindo visibilidade confortável sem competir com o destaque de sintaxe nem com a seleção de texto.
- **Configurações do Sistema (`REC-009`, seção Editor / Formatador):**
  - Switch para ativar/desativar a coloração de indentação (ex.: *"Colorir níveis de indentação (Arco-íris)"*);
  - Campo numérico/seletor para a quantidade de espaços por nível (padrão `2`, ex.: `2`, `4` ou valor configurável), sincronizado com a experiência de indentação do editor.
- **Comportamento em indentação irregular ou tabulações:** definir na especificação como tratar espaços parciais (múltiplos incompletos do passo configurado) e caracteres de tabulação (`Tab`), bem como garantir alinhamento exato com a camada de destaque de sintaxe e rolagem do editor.
- **Sinergia:** integra-se diretamente com `REC-017` (Formatação SQL) e `REC-023` (Indentação Automática Contextual).
- **Destaque opcional de indentação desalinhada:** sinalizar de forma sutil linhas cuja quantidade de espaços não seja múltipla do passo configurado (ex.: 3 espaços com passo 2), facilitando a detecção de desalinhamentos.
- **Sincronização com o passo de indentação do editor:** compartilhar o valor padrão (`2` espaços) com a formatação SQL (`REC-017`) e a indentação automática contextual (`REC-023`).
- **Controle de intensidade visual (Suave / Normal):** oferecer seletor simples de 2 níveis de opacidade nas Configurações para equilibrar conforto visual em diferentes monitores nos modos Clean e Dark.

**Próximos Passos:**
- Avaliar inclusão da `IDEIA-044` em um próximo pacote de atualizações no `.alerta.yaml` (via `/planejar-pacote`).
- Ao promover para recurso, definir os 7 tokens CSS da paleta arco-íris para Clean e Dark, integrar a renderização das faixas na camada de destaque do Editor SQL, adicionar as preferências persistidas na página de Configurações e cobrir o cálculo de níveis/blocos com testes unitários no Vitest.

---

### IDEIA-045: Customização do Estilo e Cor do Cursor do Editor SQL por Ambiente da Conexão

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v8`)
- **Prioridade:** Média
- **Complexidade:** Média
- **Esforço:** ⚡ Low
- **Data de Registro:** 21-12-2026

**Descrição:**
Permitir personalizar o estilo visual do cursor de digitação no Editor SQL na página de Configurações do Sistema — oferecendo os mesmos 6 estilos consagrados do Visual Studio Code (**Linha** como padrão, **Bloco**, **Sublinhado**, **Linha fina**, **Contorno de bloco** e **Sublinhado fino**) — aliado à coloração semântica automática do cursor de acordo com o ambiente da conexão vinculada à aba ativa: **verde** para Desenvolvimento (Dev), **âmbar** para Homologação (Homolog) e **vermelho** para Produção (Prod).

**Motivação:**
Além de atender à preferência ergonômica de cada desenvolvedor quanto ao formato do cursor durante a escrita de scripts SQL, colorir o próprio ponto de atenção do usuário (o cursor) conforme o ambiente da conexão cria um lembrete visual constante e imediato sobre onde a consulta será executada, reduzindo drasticamente o risco de executar comandos equivocados em Homologação ou Produção.

**Impacto Esperado:**
Maior segurança operacional por reforço visual contínuo do ambiente diretamente no foco da digitação, somada a uma experiência de personalização mais rica e confortável no Editor SQL nos modos Clean e Dark.

**Notas da Discussão:**
- **Estilos de cursor suportados:** Linha (padrão), Bloco, Sublinhado, Linha fina, Contorno de bloco e Sublinhado fino — apresentados em português claro na interface (sem jargões técnicos crus), utilizando obrigatoriamente o componente `SearchableSelect` do Design System na página de Configurações (`REC-009`, seção Editor / Formatador).
- **Coloração por ambiente da conexão ativa:**
  - Desenvolvimento (Dev) → token semântico **verde**;
  - Homologação (Homolog) → token semântico **âmbar**;
  - Produção (Prod) → token semântico **vermelho**;
  - Aba sem conexão vinculada → cor padrão de destaque do tema ativo (Clean/Dark).
- **Opção complementar nas Configurações:** avaliar na especificação um toggle opcional para ativar/desativar a coloração por ambiente (ativo por padrão) e um preview visual imediato do cursor selecionado.
- **Consideração técnica de renderização:** enquanto o cursor nativo do campo de texto permite apenas ajuste de cor (`caret-color`) no modo linha, estilos como Bloco, Sublinhado e Contorno de bloco exigem camada visual sincronizada ao caractere/posição de rolagem (mantendo contraste legível do caractere sob o bloco nos temas Clean e Dark, animação de piscar e ocultação ao perder foco ou durante seleção de intervalo).
- **Sinergia:** complementa `REC-003` (Indicadores Visuais de Ambiente de Desenvolvimento), `REC-015` (Proteção contra Comandos Destrutivos) e `IDEIA-027` (Customização Visual do Sistema).
- **Destaque sutil da linha ativa na cor do ambiente:** além do cursor colorido (verde/âmbar/vermelho), tingir de forma bem discreta o fundo da linha atual ou a borda da calha de numeração na mesma cor semântica, reforçando o ambiente mesmo ao observar o centro do editor.
- **Estilo de piscar configurável:** permitir escolher entre **Piscar**, **Suave** ou **Sólido** na mesma camada do cursor customizado nas Configurações.
- **Preview ao vivo nas Configurações:** exibir uma mini linha SQL de exemplo ao lado do seletor `SearchableSelect` demonstrando em tempo real o estilo escolhido e a variação de cores para Dev, Homolog e Prod.

**Próximos Passos:**
- Avaliar inclusão da `IDEIA-045` em um próximo pacote de atualizações no `.alerta.yaml` (via `/planejar-pacote`).
- Ao promover para recurso, definir os tokens CSS de cursor por ambiente (Clean/Dark), especificar a renderização sincronizada dos 6 estilos no Editor SQL, integrar a preferência persistida às Configurações e validar a resolução de cor por ambiente e posicionamento com testes no Vitest.

---

### IDEIA-046: Destaque de Sintaxe Semântico e Contextual no Editor SQL (Tabelas, Aliases, Colunas e Delimitadores)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v8`)
- **Prioridade:** Alta
- **Complexidade:** Média
- **Esforço:** 🧠 High
- **Data de Registro:** 21-12-2026

**Descrição:**
Evoluir o destaque de sintaxe (*syntax highlighting*) do Editor SQL de uma coloração puramente léxica para uma coloração **semântica e contextual**, inspirada no DBeaver, diferenciando visualmente cada categoria de elemento conforme seu papel na instrução digitada: palavras-chave (`select`, `from`, `where`, `and`), nomes de tabelas/views (ex.: `zc3010`), aliases de tabelas (ex.: `zc3` tanto na declaração quanto no uso `zc3.zc3_filial`, com cor dedicada e estilo em *itálico*), colunas (`zc3_filial`, `D_E_L_E_T_`), funções SQL, operadores (`*`, `=`, `!=`), delimitadores (`;`, `.`, parênteses), literais de texto (`''`, `'*'`), números e comentários.

**Motivação:**
Atualmente, identificadores como tabelas, aliases e colunas recebem a mesma cor neutra no Editor SQL, exigindo maior esforço visual para distinguir rapidamente a estrutura de consultas médias e extensas. A diferenciação cromática por contexto — padrão consagrado em clientes como o DBeaver — torna a leitura instantânea e reduz erros de digitação ou confusão entre tabela, alias e coluna.

**Impacto Esperado:**
Salto perceptível na legibilidade, estética e profissionalismo do Editor SQL nos modos **Clean** e **Dark**, facilitando a revisão de consultas complexas com múltiplos `JOIN`s, aliases e filtros sem perder a leveza do editor.

**Notas da Discussão:**
- **Categorias semânticas previstas (tokens CSS dedicados em `src/renderer/styles/`):**
  - Palavras-chave SQL (`select`, `from`, `where`, `join`, `and`, `or`, `order by`, etc.);
  - Nomes de tabelas, schemas e subconsultas (ex.: `zc3010` após `from`/`join`/`into`/`update`);
  - Aliases de tabela (ex.: `zc3` em `from zc3010 zc3` e como qualificador `zc3.` — cor distinta + *itálico* para separação imediata);
  - Colunas (identificadores em cláusulas de expressão e após `alias.`/`tabela.`);
  - Funções SQL (identificadores seguidos de `(`);
  - Operadores (`=`, `!=`, `<>`, `*`, `+`, `-`, etc.) e delimitadores (`;`, `,`, `(`, `)`);
  - Literais de texto, números e comentários (preservando e harmonizando os tons atuais).
- **Paridade Clean e Dark:** definir toda a paleta semântica exclusivamente via tokens CSS calibrados para alto contraste e conforto visual em ambos os temas (sem cores hardcoded nos componentes).
- **Reaproveitamento arquitetural e performance:** aproveitar o analisador contextual de cláusulas/aliases já existente no motor de autocomplete (`REC-016` / `IDEIA-043`) de forma leve e síncrona (ou memoizada por instrução) para manter digitação fluida mesmo em scripts longos, funcionando mesmo sem conexão ativa (por heurística sintática) e podendo se enriquecer com metadados em cache quando conectado.
- **Sinergia direta com `feature/pacote-atualizacoes-v8`:** compartilha o analisador de aliases com `IDEIA-043` e a camada de destaque/overlay do `SqlEditor` com `IDEIA-044` (Indent-Rainbow) e `IDEIA-045` (Cursor por Ambiente).
- **Núcleo contextual compartilhado com o Autocomplete (`REC-016` / `IDEIA-043`):** extrair um analisador leve único (tabelas, aliases, blocos `with`, cláusulas e escopo por `;`) usado tanto pelo destaque semântico quanto pelo autocomplete, eliminando duplicação de lógica e garantindo coerência total entre o que o editor colore e o que sugere.
- **Destaque de ocorrências do identificador ou alias sob o cursor:** ao posicionar o cursor sobre um alias (ex.: `zc3`) ou coluna (`zc3_filial`), realçar suavemente todas as outras ocorrências daquele mesmo símbolo na instrução ativa.
- **Sinalização sutil de alias não declarado (validação semântica leve):** ao digitar `xyz.coluna` onde `xyz` não foi declarado em `from`/`join`/`with` da instrução atual, exibir sublinhado suave de aviso sem bloquear a execução, prevenindo erros de digitação antes do envio ao banco.
- **Tokens dedicados para funções SQL e parâmetros (`:param`, `@param`, `$1`):** diferenciar visualmente chamadas de função (`count(`, `sum(`, `coalesce(`) e parâmetros/variáveis de consulta por lookahead simples.
- **Contraste calibrado para convivência com outros recursos visuais:** calibrar todos os tokens semânticos nos modos **Clean** e **Dark** com contraste acessível e harmonia junto às faixas de indentação (`IDEIA-044`), ao cursor colorido por ambiente (`IDEIA-045`) e ao fundo de seleção.
- **Alternância opcional nas Configurações (ativo por padrão):** permitir escolher entre destaque **Semântico** (padrão) e **Clássico** na seção **Editor / Formatador** (`REC-009`).

**Próximos Passos:**
- Avaliar inclusão da `IDEIA-046` no pacote `feature/pacote-atualizacoes-v8` ou em pacote futuro no `.alerta.yaml` (via `/planejar-pacote`).
- Ao promover para recurso, projetar o tokenizador contextual unificado (cobrindo `SELECT`, `FROM`, `JOIN`, `WHERE`, `ON`, `GROUP BY`, `ORDER BY`, `UPDATE`, `INSERT`, `DELETE` e blocos `with`), definir os tokens CSS para Clean e Dark e cobrir a classificação de tokens com testes unitários no Vitest.

---

### IDEIA-047: Layout Configurável do Editor SQL e Grade de Resultados (Vertical, Horizontal e Inversão de Painéis)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v8`)
- **Prioridade:** Média
- **Complexidade:** Média
- **Esforço:** ⚡ Low
- **Data de Registro:** 21-12-2026

**Descrição:**
Adicionar uma opção de layout para a área de trabalho de consultas do South permitindo ao usuário selecionar como o **Editor SQL** e a **Grade de Resultados** são exibidos:
1. **Clássico Vertical (Cima e Baixo):** Editor SQL na parte superior e Grade de Resultados na parte inferior (comportamento padrão atual).
2. **Horizontal (Lado a Lado):** Editor SQL e Grade de Resultados dispostos lateralmente, com opção dedicada para definir qual painel fica em cada lado:
   - **Padrão Horizontal:** Editor SQL à esquerda → Grade de Resultados à direita;
   - **Horizontal Invertido:** Grade de Resultados à esquerda → Editor SQL à direita.

**Motivação:**
Aproveitar melhor monitores widescreen e ultrawide e cenários de análise de consultas extensas ou tabelas com muitas linhas, nos quais a disposição lado a lado oferece maior altura útil simultânea tanto para o script SQL quanto para a grade de resultados. Além disso, permitir a inversão dos painéis no modo horizontal acomoda a preferência ergonômica de cada usuário quanto ao lado principal de leitura e escrita.

**Impacto Esperado:**
Ganho de produtividade e conforto visual em diferentes proporções de tela, mantendo a fluidez da interface e total aderência ao Design System nos modos **Clean** e **Dark**.

**Notas da Discussão:**
- **Modos de exibição previstos:**
  - `Vertical` (padrão): Editor SQL em cima e Grade de Resultados embaixo;
  - `Horizontal (Editor | Grade)`: Editor SQL à esquerda e Grade de Resultados à direita;
  - `Horizontal Invertido (Grade | Editor)`: Grade de Resultados à esquerda e Editor SQL à direita.
- **Alternância em 1 clique + botão contextual de inversão (⇄):** adicionar toggle **Vertical ⇄ Horizontal** no cabeçalho da Grade de Resultados (ao lado dos presets `80/20`, `50/50`, `20/80` e do botão de expandir/maximizar), exibindo o botão **Inverter lados (⇄)** apenas quando o modo Horizontal estiver ativo. Todos os controles devem usar exclusivamente tooltips estilizadas do Design System (sem atributo nativo `title`).
- **Proporções independentes por orientação (`verticalRatio` e `horizontalRatio`):** salvar separadamente a proporção do divisor para o modo Vertical e para o modo Horizontal (integrado ao `REC-025`), evitando que o usuário precise reajustar o divisor toda vez que alterna a orientação.
- **Compactação responsiva da barra de ferramentas do Editor no modo Horizontal:** adotar modo compacto automático (ícones acompanhados de tooltips estilizadas para ações secundárias ou agrupamento limpo) quando a largura útil do painel do Editor cair abaixo de um limiar, evitando estouro ou quebra visual da toolbar com múltiplos controles.
- **Fallback automático em janela estreita (*Auto-Stack*) sem sobrescrever preferência:** quando a área útil ficar abaixo de uma largura mínima segura (por exemplo, janela dividida na tela ou Explorador de Objetos `REC-007` + barra lateral `REC-004` expandidos), empilhar temporariamente em Vertical e restaurar automaticamente o modo Horizontal assim que houver espaço suficiente, mantendo intacta a preferência salva pelo usuário.
- **Override opcional por aba (herdando o padrão global):** novas abas herdam o layout configurado como padrão nas Configurações do Sistema (`REC-009`), mas cada aba pode alternar seu layout independentemente na sessão (por exemplo, manter uma aba em Horizontal para script longo e outra em Vertical para inspeção de tabela com muitas colunas).
- **Atalho de teclado + duplo clique no divisor:** disponibilizar atalho rápido para alternar orientação (ex.: `Ctrl+Alt+L`, integrável à Paleta de Comandos `IDEIA-016` e aos Atalhos Customizáveis `IDEIA-028`) e duplo clique no divisor para restaurar a proporção `50/50`.
- **Integração com redimensionamento e presets (`REC-025`):** adaptar automaticamente a direção do divisor arrastável (horizontal no modo vertical; vertical no modo horizontal), os presets de proporção (`80/20`, `50/50`, `20/80`) e o botão de maximizar/restaurar painel para funcionarem de forma consistente em ambos os eixos.
- **Responsividade:** garantir larguras mínimas seguras para o Editor SQL e a Grade de Resultados no modo horizontal, contemplando a convivência com o Explorador de Objetos à direita (`REC-007`) e a barra lateral esquerda (`REC-004`).
- **Persistência:** salvar a preferência global de orientação, ordem dos painéis e proporções independentes entre sessões do aplicativo.

**Próximos Passos:**
- Avaliar priorização e inclusão da `IDEIA-047` em um próximo pacote de atualizações no `.alerta.yaml` (via `/planejar-pacote`).
- Ao promover para recurso, definir o estado persistido na store do editor e nas Configurações (padrão global + override por aba + `verticalRatio`/`horizontalRatio`), especificar o controle visual de alternância e inversão (com tooltips do Design System), validar a compactação responsiva da toolbar, o *Auto-Stack*, o comportamento do divisor de redimensionamento (`REC-025`) e dos presets de proporção, e cobrir a lógica com testes unitários no Vitest.

---

### IDEIA-048: Aviso no Autocomplete SQL quando nenhuma base de dados estiver selecionada

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v8`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 21-12-2026

**Descrição:**
Quando o usuário acionar o autocomplete contextual em uma aba sem base de dados ativa definida e sem base padrão configurada na conexão, exibir no próprio popup de sugestões uma experiência orientativa e acionável — permitindo selecionar a base sem tirar as mãos do teclado — acompanhada de prevenção visual na toolbar, suporte a consultas *cross-database* e reaproveitamento do estado vazio para outros bloqueios reais do editor.

Escopo aprovado para elevação de ROI:
1. **Seleção inline da base + recarga automática do autocomplete:** exibir no próprio popup do autocomplete o aviso curto seguido da lista de bases disponíveis (`availableDatabases`), navegável por `↑`/`↓` + `Enter` ou clique (com opção para abrir o seletor completo da aba quando necessário). Ao selecionar uma base, atualizar o contexto da aba (`onDatabaseContextChange`), preservar o foco e a posição do cursor no editor e reabrir/recarregar imediatamente o autocomplete já com as tabelas e colunas da base escolhida.
2. **Sinalização preventiva na toolbar (`"Selecionar base"`):** corrigir `formatActiveDatabaseTriggerLabel` em `src/renderer/components/SqlEditorPane.tsx` para exibir `"Selecionar base"` com destaque visual sutil via tokens CSS (modos **Clean** e **Dark**) quando `effectiveActiveDatabase` estiver vazio (cenário comum em MySQL/MSSQL sem base padrão ou ativa), substituindo o rótulo ambíguo `"Base padrão"`.
3. **Sugestão de bases como qualificador em `FROM` / `JOIN` (*cross-database*):** quando não houver base ativa em cláusulas `FROM` / `JOIN`, além do banner para fixar a base da aba, sugerir os nomes das bases disponíveis inserindo `<banco>.` e reabrindo o autocomplete automaticamente (`reopenAutocomplete: true`) para listar as tabelas daquele banco. Caso a consulta já contenha qualificador explícito (`banco.tabela`) ou `USE <banco>;` acima do cursor, não exibir o aviso.
4. **Reaproveitamento do estado vazio orientativo para outros bloqueios reais:** reutilizar o mesmo componente de estado vazio no popup (em `Ctrl+Espaço` ou após `.`) para informar de forma clara quando a tabela/alias referenciado não for localizado na base ativa (ex.: erro de digitação) ou quando a aba estiver sem conexão ativa.
5. **Gatilho não-intrusivo:** exibir o aviso automaticamente apenas em contextos que dependem de metadados do banco (`FROM`, `JOIN`, `UPDATE`, `INTO` ou após `alias.` / `tabela.`) ou sob acionamento explícito (`Ctrl+Espaço`), evitando interromper a digitação de palavras-chave iniciais (`SELECT`, `WITH`, etc.).

**Motivação:**
Com a entrega do `REC-026` (campo **Banco de dados** em branco por padrão ao criar novas conexões), passou a ser mais comum abrir uma aba sem base definida. Hoje, quando isso acontece e o editor tenta sugerir colunas (ex.: após `alias.` ou `tabela.`), nenhuma sugestão é carregada e o menu simplesmente não abre — além de o seletor da toolbar exibir `"Base padrão"`, levando o usuário a acreditar que há uma base selecionada ou que o autocomplete está quebrado.

**Impacto Esperado:**
- Eliminação de confusão durante o uso do editor SQL e prevenção visual antes mesmo do acionamento do autocomplete.
- Redução de 4–5 interações manuais (fechar menu, clicar na toolbar, buscar base, retornar ao editor e pressionar `Ctrl+Espaço`) para uma única confirmação por teclado (`Enter`), com recarga imediata das sugestões.
- Suporte fluido a consultas *cross-database* sem obrigar a fixar uma base na aba.
- Feedback claro e acionável em outros bloqueios reais (tabela/alias não localizado ou aba sem conexão ativa), mantendo o fluxo de digitação livre de ruído.

**Notas da Discussão:**
- Verificar se a condição de aviso de ausência de base ocorre apenas quando `effectiveActiveDatabase` está vazio e não há qualificador explícito de banco (`banco.tabela`) nem `USE <banco>;` acima do cursor.
- Garantir que o aviso, a lista inline, os estados vazios e o destaque sutil de `"Selecionar base"` respeitem rigorosamente o Design System (tokens CSS nos modos **Clean** e **Dark**) e utilizem exclusivamente linguagem amigável, sem expor termos técnicos internos na UI.
- Manter compatibilidade com o fluxo de abertura do seletor completo da aba (`onOpenDatabaseSelector`) como alternativa acessível quando o usuário quiser alternar também o esquema ou filtrar listas extensas.
- Sugestão de encaixe natural: avaliar inclusão na branch ativa `feature/pacote-atualizacoes-v8` (que introduziu o `REC-026` e o `REC-027`).

**Próximos Passos:**
- Ideia planejada na branch `feature/pacote-atualizacoes-v8` e pronta para promoção via ciclo de vida de recursos (`ciclo-vida-recursos`, Fase 2).
- Ao promover para recurso, implementar os ajustes em `SqlEditorPane.tsx`, `sqlAutocomplete.ts` e tokens CSS correspondentes, cobrindo com testes unitários no Vitest.

---

### IDEIA-049: Atalho Ctrl+/ para Comentar e Descomentar Linhas no Editor SQL

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v8`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 21-12-2026

**Descrição:**
Permitir que o usuário pressione `Ctrl + /` (Windows/Linux) ou `Cmd + /` (macOS) no Editor SQL para comentar ou descomentar (comportamento de alternância/*toggle*) todas as linhas abrangidas pela seleção atual — ou a linha onde o cursor está posicionado, caso não haja seleção — utilizando a sintaxe padrão de comentário de linha SQL (`-- `), além de comentário de bloco inline para trechos selecionados.

Escopo aprovado para elevação de retorno sobre o esforço:
1. **Alternância de comentário de linha (`Ctrl+/` / `Cmd+/`):** se alguma linha não vazia da seleção não estiver comentada, prefixar as linhas não vazias com `-- ` alinhado à **menor indentação comum** do bloco, **pulando linhas puramente vazias** (preservando a hierarquia visual e a compatibilidade com o futuro destaque de indentação da `IDEIA-044`); se todas as linhas não vazias já estiverem comentadas com `--`, remover o prefixo `-- ` (ou `--`) de cada linha.
2. **Comentário de bloco na seleção (`Ctrl+Shift+/` / `Cmd+Shift+/`):** alternar comentário de bloco `/* ... */` exatamente no trecho selecionado, permitindo isolar condições inline (ex.: parte de um `WHERE` ou coluna específica) sem quebrar a linha.
3. **Compatibilidade nativa com teclado ABNT2:** suportar `e.key === '/'`, `e.code === 'Slash'`, `e.code === 'NumpadDivide'` e oferecer `Ctrl+;` como atalho alternativo para teclados ABNT2 no Windows.
4. **Preservação de seleção e atomicidade com Undo/Redo:** manter o intervalo selecionado após a operação para permitir alternar repetidamente com facilidade, destacar corretamente as linhas comentadas via destaque de sintaxe SQL (`REC-028`), evitar disparo do autocomplete durante o atalho e registrar cada alternância como um único passo atômico na pilha de `Ctrl+Z` / `Ctrl+Y` (`IDEIA-042`), mantendo aderência a futuros atalhos customizáveis (`IDEIA-028`).

**Motivação:**
Em fluxos de trabalho no Editor SQL, é frequente manter múltiplas consultas ou comandos (ex.: um `SELECT` de conferência seguido de um `UPDATE` ou `DELETE`) na mesma aba. Atualmente, comentar um bloco exige editar linha a linha manualmente ou envolver manualmente com `/* ... */`, reduzindo a produtividade e aumentando o risco de executar acidentalmente instruções não comentadas.

**Impacto Esperado:**
Ganho imediato de agilidade na edição de scripts SQL, alinhamento com o padrão de mercado de IDEs e clientes de banco de dados (editores modernos, DataGrip, DBeaver) e maior segurança ao isolar trechos de consultas ou comandos de modificação em uma mesma aba.

**Notas da Discussão:**
- Referência visual enviada pelo usuário: seleção de bloco multi-linha (`update ordens_de_servico set ... where ... ;`) no Editor SQL para ser comentado rapidamente via `Ctrl + /`.
- Linhas puramente vazias são ignoradas tanto na decisão de comentar/descomentar quanto na inserção do prefixo `-- `.
- Compatibilidade reforçada para layouts ABNT2 no Windows por meio de `e.key`, `e.code` (`Slash` e `NumpadDivide`) e fallback `Ctrl+;`.
- Sinergia direta com `IDEIA-042` (Desfazer/Refazer no Editor SQL), `IDEIA-044` (Indent-Rainbow), `IDEIA-050` (Auto-Close) e `IDEIA-028` (Atalhos de Teclado Customizáveis).

**Próximos Passos:**
- Ideia planejada na branch `feature/pacote-atualizacoes-v8` (em sinergia com `IDEIA-042` e `IDEIA-050`) e pronta para promoção via ciclo de vida de recursos (`ciclo-vida-recursos`, Fase 2).
- Ao promover para recurso, implementar utilitário puro de alternância de comentários SQL de linha e de bloco (testável isoladamente com Vitest) e integrá-lo ao manipulador de teclado em `src/renderer/components/SqlEditorPane.tsx`.

---

### IDEIA-050: Fechamento Automático de Delimitadores e Aspas no Editor SQL (Auto-Close)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v8`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 21-12-2026

**Descrição:**
Aprimorar o motor de digitação do Editor SQL para fechar automaticamente pares de caracteres delimitadores e aspas ao digitar o símbolo de abertura, posicionando o cursor no centro do par para digitação imediata e respeitando o padrão de formatação ativo no sistema.

Escopo aprovado para elevação de retorno sobre o esforço:
1. **Sincronização com o padrão de formatação ativo na toolbar (`Clássico` contra `South` — `REC-017`):**
   - No modo **South**: ao digitar `(`, `[` ou `{`, inserir `(  )`, `[  ]` ou `{  }` e posicionar o cursor no centro (`( | )`, `[ | ]`, `{ | }`), reproduzindo o espaçamento interno adotado pelo formatador SQL South.
   - No modo **Clássico**: ao digitar `(`, `[` ou `{`, inserir `()`, `[]` ou `{}` e posicionar o cursor no centro (`(|)`, `[|]`, `{|}`), sem espaço interno extra.
2. **Aspas e crase condicional ao dialeto:** `'` e `"` fecham automaticamente sem espaço (`'|'`, `"|"`); crase (`` `` ``) fecha automaticamente apenas quando a aba estiver conectada a um motor **MySQL/MariaDB**, sem interferir em PostgreSQL ou MSSQL.
3. **`Enter` inteligente dentro de agrupadores vazios:** ao pressionar `Enter` com o cursor no centro de `( | )`, `[ | ]`, `{ | }` (ou `(|)`, `[|]`, `{|}`), expandir automaticamente para 3 linhas com indentação contextual integrada à `REC-023` (ex.: `in (\n  |\n)`), agilizando subconsultas, expressões de tabela comum e listas.
4. **Envolvimento de seleção (*wrap selection*):** digitar qualquer caractere de abertura com texto selecionado envolve o trecho respeitando o padrão ativo (South com espaços internos nos agrupadores, Clássico sem espaços).
5. **Sobrescrita inteligente consciente do espaço (*overtype*):** estando em `( 'valor' | )`, digitar `)` pula o espaço interno e o `)` existente (posicionando o cursor após `)`), evitando fechamentos duplicados como `( 'valor' ) )`. O mesmo comportamento vale para `]`, `}`, `'`, `"` e crase.
6. **Remoção pareada com `Backspace` e atomicidade no `Ctrl+Z`:** apagar um par vazio (`'|'`, `"|"`, `( | )`, `[ | ]`, `{ | }`, `(|)`, `[|]`, `{|}`) remove abertura, espaços internos e fechamento em um único passo, integrando-se atomicamente ao histórico de `IDEIA-042`.

**Motivação:**
Durante a escrita de consultas SQL (cláusulas `IN ( ... )`, subconsultas, filtros de texto com `'...'` e identificadores entre `"..."` ou `[...]`), digitar manualmente o fechamento e os espaços internos do padrão South interrompe o ritmo de escrita e aumenta a chance de erros de sintaxe por parênteses ou aspas não fechados.

**Impacto Esperado:**
Maior fluidez e velocidade na digitação de instruções SQL, redução de erros de sintaxe por delimitadores desbalanceados e consistência visual imediata com o padrão de formatação ativo antes mesmo de acionar o botão **Formatar**.

**Notas da Discussão:**
- Reaproveita o seletor de padrão de formatação já existente na toolbar (`Clássico` / `South` — `REC-017`), evitando criar configuração duplicada.
- Avaliar na promoção eventual chave de ativação/desativação do Auto-Close na seção **Editor** das Configurações.
- Tratar casos de borda para evitar fechamento indesejado: não duplicar aspas quando o cursor estiver dentro de uma string/comentário ou imediatamente antes de caracteres alfanuméricos.
- Sinergia direta com `IDEIA-042` (Desfazer/Refazer atômico), `IDEIA-049` (Comentário por atalho no mesmo `onKeyDown` de `SqlEditorPane.tsx`) e `REC-023` (Indentação automática contextual).

**Próximos Passos:**
- Ideia planejada na branch `feature/pacote-atualizacoes-v8` (em sinergia com `IDEIA-042` e `IDEIA-049`) e pronta para promoção via ciclo de vida de recursos (`ciclo-vida-recursos`, Fase 2).
- Ao promover para recurso, implementar utilitário puro para o motor de fechamento automático (testável isoladamente com Vitest) e integrá-lo ao manipulador de teclado em `src/renderer/components/SqlEditorPane.tsx`.
