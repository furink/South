# Arquivo de Ideias — GruppeDesktop (Faixa 051 a 075)

> **Criado em:** 09-11-2026  
> **Última atualização:** 2027-01-02  
> **Versão:** 1.0  
> **Status das Ideias:** Ideias concluídas ou descartadas (histórico consolidado)

---

### IDEIA-051: Execução Sequencial de Instruções (Modo Script no Editor SQL)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v9`)
- **Prioridade:** Alta
- **Complexidade:** Média
- **Esforço:** 🧠 High
- **Data de Registro:** 28-12-2026

**Descrição:**
Implementar a execução sequencial de múltiplas instruções SQL em modo script no Editor SQL, complementando os modos já existentes de execução única e execução por seleção.

Escopo aprovado para a entrega inicial (`v1`), priorizando alto retorno sobre o esforço (`ROI`):
1. **Orquestração sequencial no store (`useQueryTabsStore.ts`):** iterar as instruções do script reutilizando `api.executeQuery` e `cancelTabQuery` sobre a sessão dedicada da aba, sem exigir novos canais IPC ou reescrita dos adaptadores (`postgresAdapter.ts`, `mysqlAdapter.ts`, `mssqlAdapter.ts`) na `v1`. Herda automaticamente cancelamento em andamento, controle transacional (`BEGIN`/`COMMIT`/`ROLLBACK` dentro do script — `REC-014`) e proteção contra comandos destrutivos (`REC-015`, via análise prévia em passada única com `detectDestructiveSql`).
2. **Divisor puro unificado (`splitSqlScript(sql, engine)`):** reaproveitar `lexSqlForFormat` e `splitSignificantStatements` (`src/renderer/utils/sqlTools.ts`) junto com `analyzeSqlStatements` (`src/renderer/utils/sqlAutocomplete.ts`), que já segmentam instruções com offsets (`startOffset`/`endOffset`) ignorando strings e comentários. Adicionar apenas suporte a blocos delimitados por `$$` (PostgreSQL) e ao separador `GO` (MSSQL).
3. **Botão split e atalhos dedicados:** `Ctrl+Enter` executa apenas a instrução atual sob o cursor (quando não há texto selecionado), enquanto `Ctrl+Shift+Enter` (ou o botão secundário **Executar Script**) dispara a execução sequencial completa — eliminando a necessidade de selecionar blocos manualmente.
4. **Destaque visual e salto automático para erro:** aproveitar os offsets calculados para destacar no overlay do `SqlEditorPane.tsx` a instrução em execução em tempo real e, em caso de falha na etapa `N`, destacar o trecho com erro e permitir clicar no resumo para posicionar o cursor diretamente na linha problemática.
5. **Sincronização automática de `USE <banco>` entre etapas:** reaproveitando a lógica de `detectUseDatabaseAboveCursor` (`src/renderer/utils/sqlAutocomplete.ts`), detectar instruções `USE <banco>` durante o loop e propagar a base de dados ativa para as etapas seguintes do script, evitando falhas silenciosas em scripts multi-banco.
6. **Resumo consolidado clicável na grade (`ResultsGrid.tsx`):** exibir durante e após a execução o progresso e o resumo por instrução (etapa, comando, status, linhas afetadas, tempo e eventual mensagem de erro), com tratamento configurável de erro (interromper na primeira falha por padrão ou continuar) e seleção de qual resultado de `SELECT` visualizar na grade existente.
7. **Modo Tudo-ou-Nada e Prévia Segura (*Dry-Run*):** opção no menu de execução de script para envolver toda a fila em uma transação automática reaproveitando `beginTabTransaction`, `commitTabTransaction` e `rollbackTabTransaction` (`REC-014`). No modo Tudo-ou-Nada, qualquer falha reverte automaticamente todas as etapas anteriores; no modo Prévia Segura, o script é executado exibindo linhas afetadas e resultados intermediários, mantendo a transação pendente (ou revertendo ao final) para conferência antes da confirmação.
8. **Retomar a partir da etapa com falha ou do cursor:** ao falhar na etapa `N`, oferecer ação **Retomar da etapa N** diretamente no painel de resumo (além de **Executar a partir do cursor**), fatiando o array de instruções a partir dos offsets já mapeados sem reexecutar etapas anteriores já aplicadas.

**Recorte para evolução futura (`v2`):**
- Suporte a `DELIMITER` customizado do MySQL (procedures e triggers complexas).
- Exportação de relatório consolidado da execução do script.

**Motivação:**
Atualmente o South permite apenas a execução única ou por seleção, exigindo que o usuário selecione e execute manualmente cada instrução quando trabalha com scripts compostos (migrações, cargas de dados, ajustes em lote ou rotinas operacionais).

**Impacto Esperado:**
Ganho expressivo de produtividade na execução de scripts SQL com múltiplas instruções, maior previsibilidade com acompanhamento etapa por etapa e paridade funcional com clientes SGBD completos, mantendo a leveza, responsividade e segurança do South.

**Notas da Discussão:**
- Contexto informado pelo usuário: hoje o South suporta execução única ou por seleção, mas ainda não oferece execução sequencial por script.
- Sinergia direta com `REC-014` (controle de transações por aba), `REC-015` (proteção contra comandos destrutivos), `IDEIA-017` (histórico automático de consultas) e `IDEIA-038` (gerenciador interno de scripts SQL).
- **Refinamento de ROI (28-12-2026):** todas as 6 recomendações da análise `/elevar-roi` e as 2 propostas do bloco **✨ Me Surpreenda!!** foram aprovadas e incorporadas diretamente na `IDEIA-051`:
  - `#1` Orquestração sequencial no `useQueryTabsStore.ts` reutilizando `api.executeQuery`, `cancelTabQuery`, `REC-014` e `REC-015`.
  - `#2` Divisor puro `splitSqlScript(sql, engine)` unificando `sqlTools.ts` e `sqlAutocomplete.ts` (com adição de `$$` e `GO`).
  - `#3` Botão split com atalhos `Ctrl+Enter` (instrução sob o cursor) e `Ctrl+Shift+Enter` (script completo).
  - `#4` Destaque em tempo real da instrução em execução no overlay do `SqlEditorPane.tsx` e salto para o erro ao clicar no resumo.
  - `#5` Sincronização automática de `USE <banco>` entre etapas do script.
  - `#6` Fatiamento enxuto `v1` (reuso da `ResultsGrid.tsx`) deixando `DELIMITER` customizado e exportação de relatório para `v2`.
  - **✨ Me Surpreenda!! #1:** Modo Tudo-ou-Nada / Prévia Segura (*Dry-Run*) reaproveitando `beginTabTransaction` / `commitTabTransaction` / `rollbackTabTransaction` (`REC-014`).
  - **✨ Me Surpreenda!! #2:** Retomar script a partir da etapa com falha (**Retomar da etapa N**) e **Executar a partir do cursor**.

**Próximos Passos:**
- Alocar em pacote de atualizações (`/planejar-pacote`) para posterior promoção via ciclo de vida de recursos (`ciclo-vida-recursos`, Fase 2).

---

### IDEIA-052: Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v9`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 28-12-2026

**Descrição:**
Ao aceitar uma sugestão de tabela no pop-up de autocomplete do Editor SQL (em cláusulas `FROM` e `JOIN`), inserir automaticamente um alias curto formado pelas iniciais dos segmentos do nome da tabela (ex.: `ordens_de_servico` → `ordens_de_servico ods`). Caso o alias gerado já esteja em uso na mesma instrução SQL (como em um auto-relacionamento ou `JOIN` repetido com a mesma tabela), desambiguar automaticamente com sufixo numérico sequencial (`ods2`, `ods3`, e assim por diante).

**Motivação:**
Clientes SQL consolidados como DBeaver e MySQL Workbench oferecem geração automática de aliases ao selecionar tabelas pelo autocomplete. Incluir esse comportamento no South acelera a escrita de consultas com `JOIN` e reforça a padronização das queries no dia a dia.

**Impacto Esperado:**
Redução de digitação repetitiva ao construir consultas multi-tabela e sinergia imediata com a sugestão contextual de aliases (`REC-027`) e o destaque semântico (`REC-028`), pois o alias criado já fica disponível para uso e autocompletar de colunas logo em seguida.

**Notas da Discussão:**
- Exemplos visuais fornecidos pelo usuário: seleção de `ordens_de_servico` no pop-up de sugestão em `select * from ordens_de_servico` resulta em `select * from ordens_de_servico ods`.
- Em `JOIN` com a mesma tabela (ou colisão com alias já existente na instrução), incrementar sufixo numérico (`ods2`, `ods3`, ...).
- Avaliar no planejamento a inclusão de uma opção nas Configurações do Editor para ativar/desativar a geração automática de alias.
- Reaproveitar a análise de aliases declarados na instrução (`REC-027`, em `src/renderer/utils/sqlAutocomplete.ts`) e a integração com o histórico de Desfazer/Refazer (`REC-031`) para que a inserção da tabela + alias seja desfeita de forma atômica.
- **Refinamento de ROI (28-12-2026):** todas as 5 recomendações da análise `/elevar-roi` e a proposta `#1` do bloco **✨ Me Surpreenda!!** foram aprovadas e incorporadas diretamente na `IDEIA-052` (e a proposta `#2` foi desdobrada em `IDEIA-053`):
  - `#1` Reaproveitar o extrator de aliases de `REC-027` (`sqlAutocomplete.ts`) para detectar colisões e gerar alias somente em cláusulas `FROM`/`JOIN` (nunca após `SELECT`, `WHERE`, `ON`, `UPDATE` ou quando já existe alias/subconsulta).
  - `#2` Função pura `generateTableAlias(tableName, existingAliases, reservedKeywords)` testada com Vitest, evitando palavras reservadas SQL (`as`, `on`, `in`, `or`, `is`).
  - `#3` Integração atômica com o histórico de Desfazer/Refazer (`REC-031`, `sqlEditorHistory.ts`).
  - `#4` Toggle nas Configurações do Editor (`useSettingsStore.ts`, `SettingsModal.tsx`, `settingsSearch.ts`): **Gerar alias automático ao selecionar tabela** + formato (**Iniciais** `ods` vs **Prefixo curto** `ord`).
  - `#5` Respeitar modo South/Clássico (`REC-017` / `REC-021`) e evitar duplicar espaço ou sobrescrever alias já escrito após o cursor.
  - **✨ Me Surpreenda!! #1:** Ao inserir `ordens_de_servico ods`, deixar `ods` selecionado (`selectionStart`/`selectionEnd` em `SqlEditorPane.tsx`) para troca instantânea ou confirmação com `→`/`Espaço`/`Enter`.

**Próximos Passos:**
- Alocar em pacote de atualizações (`/planejar-pacote`) para posterior promoção via ciclo de vida de recursos (`ciclo-vida-recursos`, Fase 2).

---

### IDEIA-053: Sugestão Automática da Condição `ON` em `JOIN` no Autocomplete SQL

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v9`)
- **Prioridade:** Média
- **Complexidade:** Média
- **Esforço:** ⚡ Low
- **Data de Registro:** 28-12-2026

**Descrição:**
Quando o usuário escrever uma cláusula `JOIN` seguida de `ON` no Editor SQL, o autocomplete deve sugerir automaticamente a condição de junção (ex.: `ON ods.cliente_id = c.id`) utilizando os aliases já declarados na instrução e metadados conhecidos do banco (chaves estrangeiras quando disponíveis ou heurística de colunas correspondentes `*_id` / `id_*`).

**Motivação:**
Desdobrada da análise `/elevar-roi` da `IDEIA-052` (**✨ Me Surpreenda!! #2**). Completa a experiência de escrita assistida de `JOIN` iniciada com a criação automática de aliases, reduzindo erros de digitação em consultas multi-tabela.

**Impacto Esperado:**
Aceleração significativa na escrita de `JOIN`s em consultas diárias, aproveitando diretamente o mapa de aliases de `REC-027` e o cache de colunas/metadados já mantido em `src/renderer/utils/sqlAutocomplete.ts`.

**Notas da Discussão:**
- Origem: desdobramento aprovado da `IDEIA-052` em 28-12-2026.
- Ordem ótima de implementação: após a `IDEIA-052`, pois os aliases já estarão gerados e padronizados na instrução.

**Próximos Passos:**
- Alocar em pacote de atualizações (`/planejar-pacote`) para posterior promoção via ciclo de vida de recursos (`ciclo-vida-recursos`, Fase 2).

---

### IDEIA-054: Clonar e Mover Linhas por Atalhos de Teclado no Editor SQL

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v9`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 28-12-2026

**Descrição:**
Adicionar atalhos de teclado no Editor SQL para clonar (duplicar) a linha atual ou o bloco de linhas selecionado (para cima ou para baixo) e para mover a linha atual ou o bloco selecionado para cima ou para baixo, reproduzindo o fluxo de edição produtiva já consagrado no DBeaver (ex.: `Ctrl+Alt+↑` / `Ctrl+Alt+↓` para clonar e `Alt+↑` / `Alt+↓` para mover, com equivalentes nativos no macOS quando aplicável).

**Motivação:**
Durante a escrita e o refinamento de consultas SQL (especialmente listas de colunas em `SELECT`, cláusulas `WHERE`, `CASE WHEN`, `UNION` e `INSERT`), é muito frequente duplicar expressões similares ou reordenar linhas. Hoje essa tarefa exige selecionar, copiar/recortar e colar manualmente, gerando atrito frente a ferramentas consolidadas como o DBeaver.

**Impacto Esperado:**
Ganho imediato de agilidade e ergonomia na edição diária de scripts SQL no South, mantendo a posição do cursor/seleção de forma previsível e permitindo desfazer/refazer cada operação em um único passo.

**Notas da Discussão:**
- Referência de comportamento solicitada pelo usuário: recurso equivalente ao disponível no DBeaver (clonar linha e mover linha de posição via teclado).
- Contemplar tanto a linha onde o cursor está posicionado (sem seleção) quanto blocos multi-linha selecionados, preservando a seleção e o deslocamento relativo do cursor após a ação.
- Garantir integração atômica com o histórico de Desfazer/Refazer do Editor SQL (`REC-031`) para que cada clonagem ou movimentação seja revertida em um único `Ctrl+Z`.
- Verificar eventuais conflitos de atalho no Windows/Linux/macOS e manter compatibilidade futura com a customização de atalhos (`IDEIA-028`).
- **Refinamento de ROI (28-12-2026):** aprovados os itens `#3`, `#6`, `#7` e a proposta **✨ Me Surpreenda!! #2** da análise `/elevar-roi`, incorporados diretamente na `IDEIA-054`:
  - `#3` Criar utilitário puro `src/renderer/utils/sqlLineActions.ts` espelhando o padrão de `src/renderer/utils/sqlCommentToggle.ts` (preservação de `\r\n`/`\n`, seleção multi-linha e integração atômica via `pushSqlHistoryEntry` de `REC-031` em `SqlEditorPane.tsx`), coberto por testes unitários Vitest.
  - `#6` Ordem ótima recomendada no conjunto (`IDEIA-054` → `IDEIA-055` → `IDEIA-056`).
  - `#7` Compatibilidade multiplataforma de atalhos: `Ctrl+Alt+↑/↓` (DBeaver) e `Shift+Alt+↑/↓` (Visual Studio Code) para clonar, e `Alt+↑/↓` para mover (com `Option` no macOS), exibidos em tooltips estilizadas e preparados para futura customização (`IDEIA-028`).
  - **✨ Me Surpreenda!! #2 (Incorporada):** incluir no mesmo motor de linhas a ação **Excluir Linha/Bloco** (`Ctrl+D` / `Cmd+D` no macOS), preservando a coluna do cursor e integrando ao histórico atômico de Desfazer/Refazer (`REC-031`).

**Próximos Passos:**
- Avaliar eventual refinamento de ROI (`/elevar-roi`) ou alocar em pacote de atualizações (`/planejar-pacote`) para posterior promoção via ciclo de vida de recursos (`ciclo-vida-recursos`, Fase 2).

---

### IDEIA-055: Formatação Automática de Consulta SQL ao Executar (com Opção nas Configurações)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v9`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 28-12-2026

**Descrição:**
Adicionar um recurso opcional no Editor SQL que aplica automaticamente o padrão de formatação SQL ativo (Clássico ou South, conforme `REC-017`) no momento em que o usuário executa uma consulta, dispensando o acionamento manual prévio do atalho de formatação (`Ctrl+F` / atalho configurável) ou do botão **Formatar**. O comportamento será controlado por uma opção de ativar/desativar na página de Configurações do Sistema (`REC-009`, seção Editor/Formatador).

**Motivação:**
No fluxo diário de trabalho com consultas SQL, o usuário frequentemente escreve ou ajusta queries rapidamente e dispara a execução em seguida, esquecendo ou precisando repetir o passo extra de formatar manualmente. Automatizar a formatação na execução mantém o código sempre limpo, legível e padronizado com zero esforço adicional.

**Impacto Esperado:**
Maior fluidez na rotina de consultas, redução de cliques/atalhos repetitivos e padronização automática das instruções SQL mantidas nas abas do editor, respeitando sempre a escolha individual do usuário via Configurações.

**Notas da Discussão:**
- Reaproveitar integralmente o motor e o padrão de formatação SQL atualmente configurado (`REC-017`, modos Clássico e South) e integrar o controle de ativação/desativação à página de Configurações (`REC-009`, incluindo busca de configurações).
- Avaliar na especificação o comportamento quando apenas um trecho do script estiver selecionado para execução (formatar apenas o trecho selecionado preservando o restante ou formatar o conteúdo conforme preferência) e garantir que a formatação não impeça a execução caso o texto contenha sintaxe parcial.
- Integrar com o histórico de Desfazer/Refazer (`REC-031`) para que o usuário possa reverter a formatação automática com um único `Ctrl+Z`, se desejar.
- **Refinamento de ROI (28-12-2026):** aprovados os itens `#2`, `#5` e `#6` da análise `/elevar-roi`, incorporados diretamente na `IDEIA-055`:
  - `#2` Formatação inteligente em execução parcial (formatar apenas o trecho selecionado preservando `selectionStart`/`selectionEnd` quando houver seleção), sem empilhar entrada redundante em `sqlEditorHistory.ts` se o texto não mudar, e fallback seguro executando o SQL original caso a formatação falhe em sintaxe incompleta.
  - `#5` Reaproveitar integralmente `EditorSettings` (`src/renderer/stores/useSettingsStore.ts`), `SettingsModal.tsx` e `settingsSearch.ts` com um único booleano `autoFormatOnExecute` (padrão `false`), herdando automaticamente persistência, backup/exportação e busca interna nas Configurações.
  - `#6` Integração limpa com `IDEIA-056`: o ciclo automático de auto-refresh deve passar flag `isAutoRefresh: true` em `executeTabQuery` (`useQueryTabsStore.ts`) para não disparar formatação automática nem poluir o histórico de Desfazer/Refazer a cada ciclo.

**Próximos Passos:**
- Avaliar eventual refinamento de ROI (`/elevar-roi`) ou alocar em pacote de atualizações (`/planejar-pacote`) para posterior promoção via ciclo de vida de recursos (`ciclo-vida-recursos`, Fase 2).

---

### IDEIA-056: Atualização Automática Configurável de Consultas (Auto-Refresh) com Trava Somente Leitura

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v9`)
- **Prioridade:** Média
- **Complexidade:** Média
- **Esforço:** ⚡ Low
- **Data de Registro:** 28-12-2026

**Descrição:**
Disponibilizar no Editor SQL um controle de atualização automática (auto-refresh) por aba que reexecuta periodicamente a última consulta executada pelo usuário a cada `N` segundos. O seletor deve oferecer intervalos pré-definidos (ex.: `5s`, `10s`, `30s`, `60s`, `5 min`) além da opção de valor personalizado informado pelo usuário. Como trava obrigatória de segurança, o recurso deve aceitar exclusivamente instruções de leitura/consulta (como `SELECT`, `WITH ... SELECT`, `SHOW`, consultas de inspeção), bloqueando qualquer instrução de alteração de dados ou estrutura (`INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, `DROP`, `TRUNCATE`, `EXEC` e demais comandos de escrita ou DDL).

**Motivação:**
Ao acompanhar filas de processamento, logs, cargas em andamento ou monitoramento operacional em tempo real, o usuário precisa clicar repetidamente em **Executar** para ver a evolução dos dados. Automatizar a reexecução em intervalo configurável elimina esse esforço repetitivo, enquanto a trava somente leitura impede que uma instrução de escrita ou destrutiva seja disparada em loop acidentalmente.

**Impacto Esperado:**
Ganho prático no acompanhamento de dados em tempo real diretamente no South, com controle claro de início/pausa, transparência visual do ciclo de atualização e proteção rigorosa contra execuções repetidas de comandos que modificam o banco.

**Notas da Discussão:**
- Reaproveitar a camada de análise/classificação de instruções SQL já existente em `REC-015` (proteção contra comandos destrutivos) para validar estritamente se a última instrução é somente consulta antes de iniciar e a cada disparo do temporizador.
- Exibir alerta amigável na interface (sem jargões técnicos) caso o usuário tente ativar o auto-refresh sobre uma instrução que não seja de consulta.
- Prevenir sobreposição de execuções (aguardar a conclusão da execução anterior antes de agendar o próximo ciclo, evitando acúmulo de queries em consultas lentas).
- Pausar ou encerrar automaticamente o temporizador ao desconectar, fechar a aba, cancelar manualmente a consulta ou ocorrer erro crítico de conexão.
- Seguir as regras do Design System (tokens CSS Clean/Dark, tooltips estilizadas e seletor `SearchableSelect` ou menu estilizado, sem `<select>` nativo).
- **Refinamento de ROI (28-12-2026):** aprovados os itens `#1`, `#4`, `#6` e a proposta **✨ Me Surpreenda!! #1** da análise `/elevar-roi`, incorporados diretamente na `IDEIA-056`:
  - `#1` Reaproveitar `classifySqlForTransaction()` de `src/renderer/utils/sqlTools.ts` em política estrita de allowlist (`category === 'read'`), que já ignora comentários/strings e inspeciona corpos de CTEs, complementada por trava explícita contra `SELECT ... INTO` e comandos `EXEC`/procedimentos (`category === 'other'`).
  - `#4` Congelar o snapshot da última consulta aprovada ao ativar o auto-refresh (evitando disparar edições pela metade), exibir contagem regressiva discreta com pausa/parada rápida, pausar quando a aba perder visibilidade ou quando o tempo da query exceder o intervalo (backpressure), e exibir aviso adicional em conexões de Produção.
  - `#6` Enviar `isAutoRefresh: true` em `executeTabQuery` (`useQueryTabsStore.ts`) para ignorar `IDEIA-055` e não registrar entradas no histórico de Desfazer/Refazer a cada tick.
  - **✨ Me Surpreenda!! #1 (Incorporada):** **Destaque Visual de Alterações entre Ciclos ("Live Diff Flash")** — comparar em memória o resultado atual com o do ciclo anterior em `useQueryTabsStore.ts`/`ResultsGrid.tsx`, destacando temporariamente via tokens CSS Clean/Dark as células alteradas e linhas novas, com micro-indicador na barra da grade (ex.: `Atualizado há 4s • 3 alterações`).

**Próximos Passos:**
- Avaliar eventual refinamento de ROI (`/elevar-roi`) ou alocar em pacote de atualizações (`/planejar-pacote`) para posterior promoção via ciclo de vida de recursos (`ciclo-vida-recursos`, Fase 2).

---

### IDEIA-057: Aviso de Conexão Ativa com Transação Pendente via Notificação do SO

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v9`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 28-12-2026

**Descrição:**
Notificação nativa do sistema operacional (via API `Notification` do Electron no processo `main`) alertando o usuário quando houver conexão ativa com transação em aberto contendo instruções pendentes de `COMMIT` ou `ROLLBACK`. O aviso não tem efeito quando o modo *autocommit* estiver habilitado na aba/conexão, evitando alertas desnecessários em operações confirmadas automaticamente. Integra-se ao controle de transações por aba (`REC-014`) e ao comportamento de janela/bandeja (`REC-018`).

**Motivação:**
Ao trabalhar com controle manual de transações (*autocommit* desabilitado), é comum o usuário executar alterações, alternar para outro aplicativo ou minimizar o South para a bandeja e esquecer a transação aberta, mantendo bloqueios (*locks*) ativos no banco de dados e elevando o risco de perda de alterações ou impacto de concorrência em ambientes compartilhados e de Produção.

**Impacto Esperado:**
Redução de transações esquecidas em aberto e bloqueios prolongados no SGBD, maior segurança operacional e retorno rápido à conexão/aba pendente a partir da notificação nativa do SO.

**Notas da Discussão:**
- Reaproveitar o estado de transação pendente por aba mantido em `REC-014` e o ciclo de janela/bandeja de `REC-018` para disparar notificações nativas multiplataforma (Windows, macOS e Linux) pelo processo principal do Electron.
- Regra estrita: não disparar nenhuma notificação quando o modo *autocommit* estiver habilitado ou quando não existirem instruções pendentes de `COMMIT`/`ROLLBACK`.
- Avaliar na especificação (ou via `/elevar-roi`): gatilhos de disparo (perda de foco da janela, minimização para a bandeja e/ou lembrete periódico configurável após tempo de inatividade), opção de ativação/desativação na página de Configurações (`REC-009`), e clique na notificação focando o South diretamente na aba pendente.
- Garantir blindagem de detalhes técnicos no texto da notificação (exibir nome amigável da conexão, ambiente e status funcional, sem jargões ou identificadores internos).
- **Refinamento de ROI (28-12-2026):** aprovados os itens `#1`, `#3`, `#4`, `#6` e a proposta **✨ Me Surpreenda!! #1** da análise `/elevar-roi`, incorporados diretamente na `IDEIA-057`:
  - `#1` Centralizar a fonte de verdade no `ConnectionManager` (`src/main/connections/connectionManager.ts`), enriquecendo `openTabTransactions` com metadados (`startedAt`, nome da conexão, ambiente e indicador de alteração pendente), garantindo disparo confiável no processo `main` mesmo com a janela minimizada para a bandeja (`REC-018`).
  - `#3` Clique na `Notification` nativa reutiliza `focusMainWindow()` (`src/main/index.ts`) + evento IPC para focar diretamente a aba com transação pendente, reforçado por atualização do tooltip e menu da Bandeja em `refreshTrayMenu()`.
  - `#4` Gatilhos anti-spam ao perder foco (`blur`) ou minimizar/ocultar para a bandeja com *debounce* curto (5–10s) + lembrete periódico opcional configurável em `SecuritySettings` (`useSettingsStore.ts`, `SettingsModal.tsx` e `settingsSearch.ts`), com destaque prioritário para conexões de **Produção**.
  - `#6` Rede de segurança complementar à `IDEIA-058`: garante alerta no SO caso o usuário limpe/feche a grade de resultados e saia da janela mantendo uma transação pendente.
  - **✨ Me Surpreenda!! #1 (Incorporada):** **Badge Persistente na Barra de Tarefas/Dock + Destaque Guiado de Ação** — usar `BrowserWindow.setOverlayIcon()` (Windows) e `app.setBadgeCount()` (macOS/Linux) enquanto houver transação pendente, e ao retornar pela notificação destacar visualmente por ~2s os botões **Confirmar** e **Reverter** da aba via token CSS em `tokens.css`.

**Próximos Passos:**
- Avaliar eventual refinamento de ROI (`/elevar-roi`) ou alocar em pacote de atualizações (`/planejar-pacote`) para posterior promoção via ciclo de vida de recursos (`ciclo-vida-recursos`, Fase 2).

---

### IDEIA-058: Botão para Limpar ou Fechar a Grade de Resultados da Aba no Editor SQL

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v9`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 28-12-2026

**Descrição:**
Adicionar uma opção/botão na barra da grade de resultados de cada aba do Editor SQL que permita limpar/resetar o resultado atualmente exibido (retornando a aba ao estado inicial sem dados/métricas de execução anterior) e/ou fechar/recolher o painel da grade após a execução de uma instrução, liberando espaço visual para a edição das consultas.

**Motivação:**
Após executar uma instrução no Editor SQL, os dados e mensagens da execução permanecem visíveis na aba mesmo quando o usuário já concluiu a análise ou deseja mais área útil para escrever novas consultas, podendo também causar confusão visual entre resultados antigos e novas instruções ainda não executadas.

**Impacto Esperado:**
Maior clareza visual na aba de trabalho, redução de ruído com resultados obsoletos, melhor aproveitamento do espaço do editor em qualquer orientação de layout (`REC-032`) e liberação de memória de grandes conjuntos de resultados mantidos em tela.

**Notas da Discussão:**
- A ação de limpar/fechar deve atuar apenas sobre o estado de resultados da aba ativa (linhas, colunas, métricas, mensagens de retorno e seleção da grade), preservando integralmente o texto do Editor SQL, a conexão/base ativa e eventual transação aberta (`REC-014`).
- Ao fechar/recolher o painel da grade, garantir reabertura automática ao executar uma nova instrução e botão discreto para reexibir manualmente quando desejado, mantendo compatibilidade com o layout vertical/horizontal/invertido (`REC-032`) e redimensionamento por arraste (`REC-025`).
- Avaliar na especificação (ou via `/elevar-roi`) se haverá distinção entre **Limpar resultados** (resetar estado) e **Fechar/Recolher painel**, além do comportamento quando houver execução em andamento ou auto-refresh ativo (`IDEIA-056`).
- Seguir integralmente o Design System: tokens CSS (modos Clean e Dark), componente oficial de Tooltip estilizada (proibido `title="..."`) e linguagem funcional sem termos técnicos na interface.
- **Refinamento de ROI (28-12-2026):** aprovados os itens `#2`, `#5`, `#6` e a proposta **✨ Me Surpreenda!! #2** da análise `/elevar-roi`, incorporados diretamente na `IDEIA-058`:
  - `#2` Ação atômica `clearTabResults(tabId)` em `useQueryTabsStore.ts` limpando `result`, `error` e `scriptExecution` (incluindo resultados do Modo Script `REC-038`) e recolhimento do painel seguindo o padrão `resultsMaximized` / `previousVerticalRatio` / `previousHorizontalRatio` de `src/renderer/utils/panelLayout.ts`, preservando compatibilidade com `REC-025` e `REC-032`.
  - `#5` Botão discreto na barra de `ResultsGrid.tsx` (com `Tooltip` estilizada) + atalho rápido (`Ctrl+Shift+L`), desabilitado durante execução (`isRunning`) ou quando não houver resultado, e com parada limpa de auto-refresh (`IDEIA-056`) antes do reset.
  - `#6` Proteção cruzada com `IDEIA-057`: ao limpar a grade de uma aba com transação aberta (`REC-014`), exibir aviso discreto no estado vazio lembrando que a transação continua pendente de confirmação ou reversão. Ordem recomendada de entrega: `IDEIA-058` primeiro, depois `IDEIA-057`.
  - **✨ Me Surpreenda!! #2 (Incorporada):** **Modo "Foco Total no Editor" com Auto-Revelação da Grade** — opção configurável em `EditorSettings` (`useSettingsStore.ts`) para recolher automaticamente a grade quando a aba estiver limpa (100% editor), reabrindo suavemente na proporção salva ao executar uma instrução.

**Próximos Passos:**
- Avaliar eventual refinamento de ROI (`/elevar-roi`) ou alocar em pacote de atualizações (`/planejar-pacote`) para posterior promoção via ciclo de vida de recursos (`ciclo-vida-recursos`, Fase 2).

---

### IDEIA-059: Modos de Efeito Visual do Live Diff no Auto-Refresh (Realce Fixo, Piscar Suave e Variantes)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v9`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 28-12-2026

**Descrição:**
Permitir que o usuário selecione o modo de efeito visual aplicado às células e linhas alteradas pelo *Live Diff* do Auto-Refresh (`REC-042`), indo além do realce fixo atual. O recurso deve disponibilizar estilos configuráveis — como **Realce fixo** (atual), **Piscar suave** (pulso contínuo/suave), **Flash com esmaecimento gradual** (fade) ou **Apenas borda/indicador discreto** — seguindo a mesma experiência de personalização adotada na customização do cursor do Editor SQL (`REC-030`).

**Motivação:**
Durante o QA do cenário `CT-05` do `REC-042`, observou-se que o realce fixo nas células alteradas entre ciclos funciona bem para inspeção estática, mas diferentes rotinas de monitoramento em tempo real se beneficiam de efeitos visuais distintos (como um piscar suave que chama atenção imediata para mudanças recentes sem cansar a vista).

**Impacto Esperado:**
Melhor percepção visual de alterações em consultas monitoradas periodicamente, maior conforto ergonômico em sessões prolongadas de acompanhamento e consistência de personalização entre o Editor SQL e a Grade de Resultados.

**Notas da Discussão:**
- Ideia originada durante o QA do `CT-05` do `REC-042` (`IDEIA-056`).
- Espelhar o padrão arquitetural e de UX consolidado em `REC-030` (`cursorBlinkStyle` em `src/renderer/utils/sqlEditorCursor.ts`, `EditorSettings` em `src/renderer/stores/useSettingsStore.ts`, `SettingsModal.tsx` e `settingsSearch.ts`), herdando automaticamente persistência, exportação/backup e busca interna nas Configurações.
- Avaliar na especificação (ou via `/elevar-roi`): prévia animada interativa nas Configurações, controle rápido opcional na própria barra do Auto-Refresh/Grade, respeito automático à preferência de acessibilidade do sistema (`prefers-reduced-motion`) fazendo fallback para realce fixo, e uso estrito de tokens CSS Clean/Dark em `tokens.css`/`global.css` (sem `<select>` nativo nem `title="..."` nativo).
- **Refinamento de ROI (28-12-2026):** aprovados os itens `#1`, `#2`, `#3`, `#4`, `#5` e a proposta **✨ Me Surpreenda!! #1** da análise `/elevar-roi`, incorporados diretamente na `IDEIA-059`:
  - `#1` Implementação 100% guiada por CSS via atributo `data-live-diff-effect` em `.south-results-table-wrap` (`src/renderer/components/ResultsGrid.tsx`) e `@keyframes` puros em `src/renderer/styles/global.css` reaproveitando `td.is-diff-changed`, `tr.is-diff-added > td` e os tokens `--grid-diff-cell-bg`, `--grid-diff-cell-border` e `--grid-diff-row-bg`, sem loops de animação nem re-renderizações extras.
  - `#2` Espelhar `sqlEditorCursor.ts` (`REC-030`) definindo `LiveDiffEffectMode` (`'solid' | 'smooth' | 'flash' | 'border' | 'off'` — **Fixo**, **Piscar suave**, **Flash gradual**, **Borda discreta** e **Desativado**) em `EditorSettings` (`src/renderer/stores/useSettingsStore.ts`, `SettingsModal.tsx` e `settingsSearch.ts`), herdando persistência, exportação/backup e busca interna nas Configurações.
  - `#3` Mini-prévia animada ao vivo na página de Configurações (`SettingsModal.tsx`): micro-grade ilustrativa (2×2 células) usando as classes reais `is-diff-changed` e `is-diff-added` no tema ativo (Clean/Dark).
  - `#4` Alternância rápida em 1 clique no micro-indicador do Live Diff na barra da `ResultsGrid.tsx`, sincronizada com `useSettingsStore.ts`.
  - `#5` Acessibilidade automática via `@media (prefers-reduced-motion: reduce)` em `src/renderer/styles/global.css`, degradando `smooth` e `flash` para `solid` quando movimento reduzido estiver ativo no SO.
  - **✨ Me Surpreenda!! #1 (Incorporada):** **Tooltip "Antes → Depois" nas Células Alteradas** — guardar o valor anterior apenas das células alteradas em `resultsDiff` (`useQueryTabsStore.ts`) e exibir o comparativo (incluindo delta numérico quando aplicável) na tooltip delegada já existente em `ResultsGrid.tsx` (`readCellTooltipContent` via `data-cell-prev`).

**Próximos Passos:**
- Avaliar eventual refinamento de ROI (`/elevar-roi`) ou alocar em pacote de atualizações (`/planejar-pacote`) para posterior promoção via ciclo de vida de recursos (`ciclo-vida-recursos`, Fase 2).

---

### IDEIA-060: Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v9`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 28-12-2026

**Descrição:**
Adicionar ações no Editor SQL para avançar (*indent*) e recuar (*outdent*) a indentação da linha atual ou de um bloco de linhas selecionadas usando os atalhos universais sem conflito entre sistemas operacionais: `Ctrl+]` / `Ctrl+[` (`Cmd+]` / `Cmd+[` no macOS) a partir de qualquer posição do cursor na linha, além de `Tab` (em seleção multi-linha com autocomplete fechado) e `Shift+Tab` (em linha única ou bloco). A quantidade de espaços aplicada seguirá sempre o valor configurado em `indentRainbowStep` (`2` ou `4` espaços) na aba de Configurações do Editor.

**Motivação:**
Complementar os atalhos de produtividade de linha já existentes (`REC-039` — clonar, mover e excluir linhas), eliminando o ajuste manual espaço a espaço ao alinhar cláusulas, subconsultas e blocos SQL, com comportamento previsível e sem conflitar com atalhos nativos de navegação de texto do SO.

**Impacto Esperado:**
Edição mais ágil e fluida de scripts SQL complexos, alinhamento consistente com a régua visual do *Indent-Rainbow* (`REC-029`) e experiência familiar a editores modernos em Windows, macOS e Linux.

**Notas da Discussão:**
- Reaproveitar integralmente `src/renderer/utils/sqlLineActions.ts` (`getLineBlockRange`, preservação de `\r\n`/`\n` e reposicionamento de `selectionStart`/`selectionEnd`) adicionando as ações `indent_line` e `outdent_line`.
- Decisão fechada pelo usuário (28-12-2026):
  - **Unidade de indentação:** usar sempre espaços conforme `editor.indentRainbowStep` (`src/renderer/stores/useSettingsStore.ts`), independentemente do padrão do formatador ativo; ao recuar, remover até `indentRainbowStep` espaços iniciais ou `1` caractere de tabulação (`\t`) caso a linha tenha origem em SQL colado/formatado com tab.
  - **Atalhos universais:** `Ctrl+]` / `Ctrl+[` (`Cmd+]` / `Cmd+[` no macOS) em linha única ou bloco, e `Tab` / `Shift+Tab` (com autocomplete fechado: `Tab` em bloco multi-linha e `Shift+Tab` em linha única ou bloco), evitando `Alt+←/→` para não conflitar com a navegação por palavra no macOS.
- Integrar no `src/renderer/components/SqlEditorPane.tsx` mantendo registro atômico no histórico de Desfazer/Refazer (`REC-031`, `src/renderer/utils/sqlEditorHistory.ts`), sem empilhar entrada quando a linha já estiver na coluna 0 ao recuar (`changed: false`).
- **Refinamento de ROI (29-12-2026):** aprovados os itens `#1`, `#2`, `#3`, `#4` e a proposta **✨ Me Surpreenda!! #1** da análise `/elevar-roi`, incorporados diretamente na `IDEIA-060`:
  - `#1` Estender diretamente `sqlLineActions.ts` (`indent_line` e `outdent_line` em `applySqlLineAction(..., { indentStep })` com `normalizeIndentRainbowStep` de `src/renderer/utils/sqlIndentRainbow.ts`) e substituir o `Tab` hardcoded de 2 espaços em `SqlEditorPane.tsx` pelo mesmo fluxo (`kind: 'indent'`, histórico atômico `REC-031`), respeitando `indentRainbowStep` (`2`, `3` ou `4`) e sem apagar blocos selecionados.
  - `#2` Compatibilidade nativa com teclado ABNT2 em `Ctrl+]` / `Ctrl+[`: priorizar `e.key === ']'` / `e.key === '['` com fallback para `e.code === 'BracketRight'` / `'BracketLeft'` (padrão do `REC-033`), funcionando em layouts ABNT2, norte-americano e macOS (`Cmd+]` / `Cmd+[`).
  - `#3` Alinhamento à grade ("Snap to Indent Grid"): ao avançar ou recuar linhas desalinhadas (`isMisaligned` no *Indent-Rainbow* `REC-029`), ajustar automaticamente para o múltiplo mais próximo de `indentRainbowStep`.
  - `#4` Preservar linhas em branco em blocos multi-linha sem inserir espaços soltos (*trailing whitespace*), mantendo o avanço normal quando o cursor estiver em uma única linha vazia.
  - **✨ Me Surpreenda!! #1 (Incorporada):** **Smart Backspace na Área de Indentação** — função pura `computeSmartIndentBackspace` em `src/renderer/utils/sqlLineActions.ts` conectada ao `handleKeyDown` de `SqlEditorPane.tsx`: quando houver apenas espaços antes do cursor na linha (sem seleção), `Backspace` recua diretamente para o nível anterior de `indentRainbowStep`.

**Próximos Passos:**
- Avaliar eventual refinamento de ROI (`/elevar-roi`) ou alocar em pacote de atualizações (`/planejar-pacote`) para posterior promoção via ciclo de vida de recursos (`ciclo-vida-recursos`, Fase 2).

---

### IDEIA-061: Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v3`)
- **Prioridade:** Alta
- **Complexidade:** Alta
- **Esforço:** 🧠 High
- **Data de Registro:** 29-12-2026

**Descrição:**
Expandir a edição inline da Grade de Resultados (`IDEIA-021`, Fase 1) com operações completas de ciclo de vida de registros diretamente na barra de ações e no menu de contexto da grade:
- **Inserir nova linha (`+`):** cria uma linha rascunho em *staging* local ao final ou logo após a linha selecionada, com suporte explícito a valores `DEFAULT`, autoincremento/`IDENTITY`/`SERIAL` e `NULL`.
- **Duplicar linha:** clona os valores da linha selecionada em uma nova linha rascunho em *staging*, limpando automaticamente colunas de chave primária autoincrementais ou marcadas como únicas quando aplicável.
- **Excluir linha:** marca uma ou mais linhas selecionadas para exclusão lógica em *staging* (destaque visual de remoção pendente via tokens CSS nos modos Clean e Dark), permitindo desmarcar/reverter antes da persistência.

**Motivação:**
Com a Fase 1 (`IDEIA-021`) cobrindo apenas alterações (`UPDATE`) em registros existentes, usuários que precisam cadastrar novos registros, clonar cenários de teste ou remover linhas pontuais ainda precisariam recorrer a comandos manuais `INSERT`/`DELETE`. Completar o ciclo CRUD diretamente na grade fecha o fluxo de manutenção rápida de dados.

**Impacto Esperado:**
Produtividade completa de manutenção de tabelas diretamente na Grade de Resultados, reaproveitando integralmente a fundação de segurança, transações, *staging* e preview SQL entregue na Fase 1 (`IDEIA-021`), além de deixar a base pronta para a aba **Dados** do Inspetor de Tabela (`IDEIA-022` no pacote `v4`).

**Notas da Discussão:**
- **Origem:** desmembramento da Fase 2 prevista na `IDEIA-021` (alinhamento de 29-12-2026), alocada como **Lote 6** do próprio pacote `feature/pacote-atualizacoes-v3` (dependente do Lote 4).
- **Reaproveitamento arquitetural:** reutilizar o motor de editabilidade (`SELECT` de tabela única com `PK`/`UNIQUE`), o estado de *staging* local, o contador de pendências nos botões **Salvar/Cancelar**, o modal **Ver SQL** (incluindo comandos `INSERT` e `DELETE` gerados) e a guarda contra perda acidental ao fechar aba, re-executar ou trocar de base.
- **Persistência segura nos 3 SGBDs (PostgreSQL, MySQL/MariaDB e MSSQL):**
  - Execução 100% parametrizada (`$1`, `?`, `@p1`) com validação `affectedRows === 1` por operação (`INSERT` e `DELETE`).
  - Integração nativa com `REC-014` (executa na transação aberta da aba em modo Manual/Inteligente; em Auto-commit, envolve o lote inteiro em transação atômica própria com rollback integral em caso de falha).
  - Integração com `REC-015` (confirmação reforçada em conexões de Produção quando houver exclusões pendentes).
- **Tratamento de valores padrão e chaves:** colunas com valor padrão/autoincremento omitidas na linha nova são excluídas do `INSERT` para respeitar a geração nativa do SGBD (com leitura opcional dos valores gerados quando suportado, ou orientação clara para atualizar a grade após salvar).
- **Interface e Design System:** botões com ícones e tooltips estilizadas (`Tooltip.tsx`, sem `title` nativo), destaque visual semântico via tokens CSS para linhas novas, duplicadas e marcadas para exclusão (Clean e Dark) e mensagens em linguagem funcional clara (sem vazamento de termos técnicos).

**Próximos Passos:**
- Promover e implementar no **Lote 6** do plano `project_docs/planos/lotes/2026-12-29_pacote_atualizacoes_v3.md`, após o Lote 4 (`IDEIA-021`) atingir `🧪 Em Testes`.
- Cobrir geração de `INSERT`/`DELETE`, duplicação com limpeza de PK/UNIQUE, *staging*/reversão granular e validações dos adaptadores com testes unitários no Vitest.

---

### IDEIA-064: Navegação nas Células da Grade de Resultados pelas Setas do Teclado

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v10`)
- **Prioridade:** Alta
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 29-12-2026

**Descrição:**
Permitir navegar entre as células da Grade de Resultados (`ResultsGrid`) utilizando as setas direcionais do teclado (`↑`, `↓`, `←`, `→`), movendo o foco e a célula ativa de forma fluida sem depender do mouse:
- Ao mover a célula ativa com as setas, manter a célula sempre visível com rolagem automática (horizontal e vertical) dentro da área de visualização da grade.
- Garantir compatibilidade com a seleção retangular de células (`Shift + Setas`), cópia rápida (`Ctrl+C`), atalhos de início/fim de linha ou coluna (`Home`/`End`/`PageUp`/`PageDown`) e respeito aos limites da grade.
- Atualizar automaticamente os recursos reativos à célula/linha ativa, como o Destaque de Valores Iguais (`REC-047`), o Painel de Cálculo (`REC-048`), o futuro Visualizador de Valor (`IDEIA-015`) e a Visualização de Registro em Lista Vertical (`IDEIA-062`).

**Motivação:**
Analistas e desenvolvedores inspecionam resultados tabulares rapidamente percorrendo colunas e linhas pelo teclado (comportamento padrão em planilhas e clientes de banco como DBeaver e DataGrip). Exigir cliques manuais a cada célula reduz a fluidez da leitura e da cópia de dados.

**Impacto Esperado:**
Experiência de navegação tabular ágil, ergonômica e previsível, potencializando também todos os painéis auxiliares acoplados e destacáveis da Grade de Resultados.

**Notas da Discussão:**
- Integrar ao modelo atual de seleção de células (`src/renderer/utils/gridSelection.ts` e `src/renderer/components/ResultsGrid.tsx`), respeitando o modo de cursor ativo (`REC-046`) e prevenindo conflito de foco com o Editor SQL ou campos de entrada (filtros/edição inline futura da `IDEIA-021`).
- Garantir foco acessível na grade (contorno sutil via tokens CSS nos modos Clean e Dark) e rolagem suave sem causar re-renderizações custosas em grades extensas.

**Refinamento de ROI (29-12-2026):**
- **Motor puro em `gridSelection.ts` reaproveitando `activeCell` e `selectionAnchor`:** adicionar funções puras de movimentação (`moveGridCell`, `extendGridSelection`) em `src/renderer/utils/gridSelection.ts` e um handler `onKeyDown` no container focalizável (`tabIndex={0}`) de `src/renderer/components/ResultsGrid.tsx`, reaproveitando integralmente `activeCell`, `selectionAnchor`, `activeCellRef` e `selectedCells` (preservando o Pan temporário com `Espaço` e mantendo a atualização reativa de `REC-047` e `REC-048`).
- **Seleção retangular (`Shift + Setas`), linha/coluna (`Shift+Espaço` / `Ctrl+Espaço`) e cópia (`Ctrl+C`):** reutilizar `getRangeCellKeys(selectionAnchor, target)` já existente em `gridSelection.ts` para expandir a seleção pelo teclado, alimentando instantaneamente o Painel de Cálculo (`REC-048`) e a cópia via `gridCopy.ts`.
- **Saltos rápidos (`Ctrl + Setas`, `Home`/`End`, `PageUp`/`PageDown`):** `Home`/`End` para primeira e última coluna da linha, `Ctrl+Home`/`Ctrl+End` para início e fim da grade, `Ctrl + Setas` para extremos na direção escolhida e `PageUp`/`PageDown` para avançar uma página visível.
- **Navegação `Tab` / `Shift+Tab` com quebra de linha e `Enter`:** `Tab` na última coluna avança para a primeira coluna da linha seguinte (`Shift+Tab` faz o inverso) e `Enter` desce uma linha, preparando o fluxo natural para a Edição Inline (`IDEIA-021`).
- **Rolagem mínima respeitando cabeçalho fixo (`sticky`) e coluna `#`:** calcular o ajuste exato de `scrollTop`/`scrollLeft` para manter a célula ativa totalmente visível sem ficar encoberta pelo `<thead>` nem pela coluna de índice `#`, evitando saltos bruscos de tela.
- **Indicador discreto de coordenada no rodapé da grade:** exibir a posição atual (ex.: `L12 • Col 4/18 (status)`) no rodapé da `ResultsGrid` para orientação imediata em tabelas largas.
- **Salto Rápido para Coluna ou Linha (`Ctrl+G` na Grade) (✨ Me Surpreenda!!):** com foco na `ResultsGrid`, abrir um mini-campo flutuante no topo da grade aceitando número de linha ou parte do nome da coluna (filtro leve sobre `activeColumns` em memória) para saltar diretamente à célula desejada ao pressionar `Enter`.
- **Saltar para Próximo / Anterior Valor Igual (`F3` / `Shift+F3`) (✨ Me Surpreenda!!):** integrado ao Destaque de Valores Iguais (`REC-047`), permitir saltar a célula ativa diretamente para a próxima ou anterior ocorrência do mesmo valor normalizado na coluna atual (ou na grade inteira), via função pura em `gridSelection.ts`.

**Próximos Passos:**
- Avaliar refinamento via `/elevar-roi` ou alocação em um próximo pacote no `.alerta.yaml` via `/planejar-pacote`.
- Na especificação, detalhar o comportamento de `Shift + Setas`, `Ctrl + Setas` (salto para extremos/próximo preenchido), `Tab`/`Shift+Tab` e cobertura de testes unitários no Vitest.

---

### IDEIA-065: Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais (Inline ou Modal)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v10`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 29-12-2026

**Descrição:**
Evoluir o recurso de Destaque de Valores Iguais na Grade de Resultados (`REC-047` / `IDEIA-014`) tornando clicável a badge discreta que exibe a quantidade de ocorrências iguais encontradas:
- **Modo Filtro na Grade:** ao clicar na badge, a Grade de Resultados filtra instantaneamente em memória para exibir apenas as linhas que contêm a ocorrência destacada, exibindo um indicador claro de filtro ativo com ação de um clique (ou `Esc`) para restaurar todos os registros sem re-executar a consulta no banco.
- **Alternativa em Modal (grade intacta):** possibilidade de abrir os registros correspondentes em um modal dedicado (ou alternar entre os dois modos), mantendo a Grade de Resultados principal completamente intacta na tela de fundo.

**Motivação:**
Em resultados extensos com centenas ou milhares de linhas, o destaque visual (`REC-047`) informa quantos registros compartilham o mesmo valor, mas ainda exige rolar toda a tabela para inspecionar ou comparar cada ocorrência. Transformar a própria badge de contagem em um atalho de filtragem instantânea elimina o retrabalho de alterar o `WHERE` da consulta e re-executar no banco.

**Impacto Esperado:**
Investigação ultrarrápida de grupos de registros com valores repetidos (status, identificadores, códigos de cliente, datas) diretamente em memória, sem novas consultas ao banco de dados.

**Notas da Discussão:**
- Evolução direta do `REC-047` (`ResultsGrid.tsx`), reutilizando a lógica já existente de comparação/normalização de valores iguais em memória (zero ida ao banco).
- Definir na fase de refinamento (`/elevar-roi`) ou especificação se o comportamento padrão será filtro reversível inline, modal dedicado ou escolha configurável/ação secundária na badge.
- Garantir conformidade com o Design System (tokens CSS nos modos Clean e Dark, tooltips estilizadas sem `title` nativo e linguagem funcional clara).

**Refinamento de ROI (29-12-2026):**
- **Filtro Inline Reversível como clique principal (`south-grid-match-badge`):** transformar a badge em `src/renderer/components/ResultsGrid.tsx` em botão interativo que deriva `displayedRows` via `useMemo` sobre `activeRows` (sem alterar o resultado original em memória nem consultar o banco), reaproveitando integralmente `REC-046` (Pan/Seleção), `REC-048` (Painel de Cálculo), `IDEIA-062` (Registro Vertical) e `IDEIA-064` (Navegação por Setas).
- **Preservação do índice original da linha (`#`) e chip de filtro ativo:** manter na coluna `#` o número original de cada linha no resultado completo e exibir um chip claro na barra da grade indicando o filtro aplicado e a contagem (`X de Y linhas`) com limpeza em um clique (`×`) ou via tecla `Esc`.
- **Alternador de escopo no chip (`Mesma coluna` vs `Qualquer coluna`):** adotar **Mesma coluna** como padrão ao filtrar pela badge para evitar ruído em valores genéricos (como `0`, `1` ou `NULL`), com alternância em um clique para **Qualquer coluna**.
- **Inversão de filtro (`=` / `≠` — "Excluir iguais"):** permitir inverter qualquer chip ativo para ocultar linhas que contenham aquele valor, destacando rapidamente apenas as exceções do resultado.
- **Ação secundária "Abrir filtrados em modal" (grade intacta):** oferecer ícone discreto ao lado da badge/chip (ou `Shift+Clique`) para abrir os registros correspondentes em um modal compacto somente leitura com cópia rápida, preservando a Grade de Resultados principal intacta ao fundo.
- **Higiene de estado em novas execuções, Modo Script (`REC-038`) e Auto-Refresh (`REC-042`):** limpar filtros automaticamente ao executar nova consulta ou alternar o conjunto de resultados no Modo Script, e reaplicar os filtros de forma transparente quando o Auto-Refresh atualizar os dados.
- **Empilhar Filtros em Funil em Memória (✨ Me Surpreenda!!):** suportar múltiplos chips simultâneos (`activeMatchFilters`) ao acionar a badge em outras células, permitindo afunilar o resultado progressivamente em memória com controle individual de inversão (`=` / `≠`) e remoção (`×`) por chip.
- **Botão "Copiar como `WHERE`" a partir dos Filtros Ativos (✨ Me Surpreenda!!):** gerar e copiar para a área de transferência a cláusula SQL equivalente aos filtros em memória (cobrindo igualdade, diferença e verificação de nulos, com escape seguro de literais), pronta para colar no Editor SQL e refinar a consulta no banco.

**Próximos Passos:**
- Avaliar refinamento via `/elevar-roi` (incluindo decisão entre filtro inline, modal ou ambos) ou alocação em um próximo pacote no `.alerta.yaml` via `/planejar-pacote`.

---

### IDEIA-066: Modos de Efeito Visual no Destaque de Valores Iguais (Paridade com o Auto-Refresh)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v10`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 29-12-2026

**Descrição:**
Estender ao recurso de Destaque de Valores Iguais na Grade de Resultados (`REC-047` / `IDEIA-014`) os mesmos modos de efeito visual já disponíveis para o destaque de alterações (*Live Diff*) do Auto-Refresh (`REC-044` / `IDEIA-059`), como realce fixo, piscar suave e demais variantes suportadas, permitindo ao usuário escolher sua preferência visual de forma consistente na interface e nas Configurações do sistema.

**Motivação:**
O destaque de alterações do Auto-Refresh (`REC-044`) já oferece efeitos visuais configuráveis que tornam a identificação de células alteradas muito mais perceptível e agradável. Trazer os mesmos efeitos para o Destaque de Valores Iguais (`REC-047`) unifica a linguagem visual da Grade de Resultados e aumenta a visibilidade das ocorrências repetidas em tabelas densas.

**Impacto Esperado:**
Maior coerência visual entre os destaques da Grade de Resultados, melhor percepção imediata das células iguais ao clicar em um valor e baixo custo de implementação pelo reaproveitamento direto da infraestrutura já criada no `REC-044`.

**Notas da Discussão:**
- Reaproveitar diretamente os tipos, presets e classes/animações de efeito visual implementados em `src/renderer/utils/liveDiffEffect.ts` e `src/renderer/styles/global.css` (`REC-044`), adaptando a paleta semântica do Destaque de Valores Iguais via tokens CSS nos modos Clean e Dark.
- Integrar a preferência no `useSettingsStore.ts` e na Página de Configurações (`SettingsModal.tsx` / `REC-009`), respeitando `prefers-reduced-motion` e utilizando exclusivamente `SearchableSelect` (sem `<select>` nativo) e tooltips estilizadas (`Tooltip.tsx`).

**Refinamento de ROI (29-12-2026):**
- **Reuso integral de `liveDiffEffect.ts` (`REC-044`):** reaproveitar diretamente `LiveDiffEffectMode` (`flash`, `smooth`, `solid`, `border`, `off`), `isLiveDiffEffectMode`, `getLiveDiffEffectLabel` e `getNextLiveDiffEffectMode` em `useSettingsStore.ts` (padrão `'solid'` para retrocompatibilidade com o `REC-047`), assegurando paridade exata de nomenclatura e comportamento com o Auto-Refresh.
- **Mini-prévia ao vivo na Página de Configurações (`SettingsModal.tsx`):** exibir ao lado do `SearchableSelect` uma célula de amostra animada em tempo real refletindo o modo selecionado no tema atual (Clean e Dark), eliminando tentativa e erro.
- **Re-disparo suave do `Flash gradual` a cada troca de valor selecionado:** ao selecionar uma nova célula (por clique ou pelas setas da `IDEIA-064`), re-disparar o pulso visual nas ocorrências correspondentes assentando em um realce sutil, chamando a atenção sem causar fadiga visual contínua.
- **Troca rápida de efeito sem sair da grade:** permitir alternar o modo (`getNextLiveDiffEffectMode`) por meio de ação discreta junto à badge `south-grid-match-badge`, sincronizando imediatamente com `useSettingsStore.ts`.
- **Badge preservada no modo `Desativado` (`off`) e acessibilidade (`prefers-reduced-motion`):** em `off`, manter o contador de iguais visível e clicável (totalmente compatível com a filtragem da `IDEIA-065`), ocultando apenas o realce nas células; com movimento reduzido do sistema operacional ativo, degradar `flash`/`smooth` automaticamente para `solid`/`border`.
- **Modo "Seguir o mesmo efeito do Auto-Refresh" (✨ Me Surpreenda!!):** oferecer a opção `'inherit'` nas Configurações do Destaque de Valores Iguais além dos 5 modos independentes, permitindo manter paridade automática com o `REC-044` em um único ajuste ou personalizar cada recurso separadamente.
- **Distinção Visual entre Célula Origem (Âncora) e Ocorrências Iguais (✨ Me Surpreenda!!):** aplicar o efeito animado escolhido (`Piscar suave`, `Flash gradual`, `Borda discreta`) nas demais células correspondentes enquanto a célula originalmente selecionada mantém um contorno âncora fixo diferenciado via tokens CSS nos modos Clean e Dark.

**Próximos Passos:**
- Avaliar refinamento via `/elevar-roi` ou alocação em um próximo pacote no `.alerta.yaml` via `/planejar-pacote`.

---

### IDEIA-067: Configuração do Estilo Padrão de Cópia (`Ctrl+C`) na Grade de Resultados

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v10`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 29-12-2026

**Descrição:**
Adicionar uma preferência na Página de Configurações do sistema (`SettingsModal.tsx` / `useSettingsStore.ts`) permitindo ao usuário definir qual dos formatos de cópia já oferecidos no menu de contexto da Grade de Resultados (`src/renderer/utils/gridCopy.ts`) será utilizado como padrão ao pressionar `Ctrl+C` (ou copiar diretamente) com células ou linhas selecionadas na grade.

**Motivação:**
Usuários diferentes têm fluxos dominantes distintos — alguns colam resultados em planilhas (texto tabulado com ou sem cabeçalho), outros em consultas SQL (cláusula `IN`, valores separados por vírgula) ou em documentos e chamados (JSON, CSV, Markdown). Permitir configurar o formato padrão do `Ctrl+C` elimina a necessidade de abrir o menu de contexto repetidamente a cada cópia.

**Impacto Esperado:**
Maior agilidade no fluxo diário de extração e transferência de dados da Grade de Resultados, reaproveitando integralmente os formatadores já existentes em `gridCopy.ts`.

**Notas da Discussão:**
- Reaproveitar diretamente os formatos e funções puras de `src/renderer/utils/gridCopy.ts` e o handler de `Ctrl+C` da `ResultsGrid.tsx`, persistindo a preferência no `useSettingsStore.ts` (compatível com exportação/importação de backup de configurações do `REC-009`).
- Utilizar exclusivamente `SearchableSelect` na Página de Configurações (sem `<select>` nativo), tooltips estilizadas (`Tooltip.tsx`) e tokens CSS nos modos Clean e Dark.
- Garantir retrocompatibilidade preservando o formato atual como padrão inicial caso o usuário não tenha alterado a preferência.

**Refinamento de ROI (29-12-2026):**
- **Catálogo único `GRID_COPY_FORMAT_OPTIONS` em `gridCopy.ts`:** reutilizar diretamente o tipo `GridCopyFormat` (`table`, `table-headers`, `in`, `csv`, `json`, `markdown`, `insert`, `tsv`) como fonte única entre o menu de contexto da `ResultsGrid`, o `SearchableSelect` de `SettingsModal.tsx` e `useSettingsStore.ts` (com inclusão automática no backup e restauração de configurações do `REC-009`).
- **Toggle "Célula única sempre em texto puro":** quando o formato padrão configurado for estruturado (como JSON, Markdown, `INSERT` ou tabela com cabeçalho), copiar uma única célula isolada continua retornando o valor limpo em texto puro, evitando envolver um único valor em estruturas extensas.
- **Indicador `Ctrl+C` no menu de contexto e toast com o formato aplicado:** exibir a tag `Ctrl+C` ao lado do formato padrão no menu de contexto de `ResultsGrid.tsx` e informar o estilo utilizado no toast de confirmação da cópia.
- **Atalho complementar `Ctrl+Shift+C`:** manter `Ctrl+C` no padrão configurado e oferecer `Ctrl+Shift+C` para cópia com cabeçalho (ou formato secundário rápido), cobrindo os dois fluxos mais frequentes sem abrir o menu.
- **Fallback seguro para `IN` e seleção nativa de texto:** preservar a cópia nativa quando o usuário selecionar texto livre dentro de uma célula no modo Padrão (`REC-046`) e aplicar comportamento previsível com aviso discreto no toast quando o formato `in` for acionado sobre múltiplas colunas.
- **Prévia Real do Texto Copiado na Página de Configurações (✨ Me Surpreenda!!):** logo abaixo do `SearchableSelect` em `SettingsModal.tsx`, exibir uma mini-prévia em fonte monoespaçada gerada em tempo real pelas próprias funções de `gridCopy.ts` sobre um conjunto de exemplo (2 linhas por 2 colunas), estilizada via tokens CSS nos modos Clean e Dark.
- **Promover Qualquer Estilo a Padrão (`Ctrl+C`) Direto no Menu de Contexto (✨ Me Surpreenda!!):** adicionar um ícone discreto de estrela/alfinete à direita de cada opção de cópia no menu de contexto da `ResultsGrid` (com tooltip estilizada via `Tooltip.tsx`) para definir o formato padrão do `Ctrl+C` em um clique sem precisar abrir as Configurações.

**Próximos Passos:**
- Avaliar refinamento via `/elevar-roi` ou alocação em um próximo pacote no `.alerta.yaml` via `/planejar-pacote`.

---

### IDEIA-072: Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo e Connection String)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v3`)
- **Prioridade:** Média
- **Complexidade:** Média
- **Esforço:** ⚡ Low
- **Data de Registro:** 30-12-2026

**Descrição:**
Implementar um assistente de importação de conexões de banco de dados a partir de outros clientes de SGBD instalados na máquina ou de arquivos exportados pelo usuário, reaproveitando o fluxo de persistência já existente em `ConnectionRepository` (`src/main/connections/connectionRepository.ts`) e o cofre cifrado `SecretStore` (`src/main/security/secretStore.ts`):
- **Dois modos de entrada na interface:** detecção automática em diretórios padrão do sistema operacional (Windows, macOS e Linux) e seleção manual de arquivo exportado pelo usuário.
- **Fontes suportadas no escopo inicial:**
  - **DBeaver:** leitura de `data-sources.json` (nome, motor, host, porta, banco padrão, usuário, pasta/grupo, SSL e túnel SSH).
  - **pgAdmin 4:** importação de arquivo JSON exportado (`servers.json`), evitando adicionar dependência de leitura de banco SQLite interno apenas para essa tarefa.
  - **HeidiSQL:** leitura de arquivo de configurações exportado (`.txt`) na versão inicial, deixando eventual leitura direta do Registro do Windows como evolução opcional.
  - **DataGrip / JetBrains:** leitura de metadados estruturados em `dataSources.xml`.
  - **String de Conexão (*Connection String*):** opção rápida para colar cadeias padronizadas (`postgres://...`, `mysql://...`, `Server=...`), cobrindo ferramentas diversas e arquivos de ambiente.
- **Tela de prévia e triagem antes de salvar:** listagem com caixas de seleção para escolher quais conexões importar, filtragem automática dos motores compatíveis com o South (PostgreSQL, MySQL/MariaDB e MSSQL), sinalização de possíveis duplicidades (mesmo motor, host, porta, banco e usuário) e opção de ajuste rápido de nome, grupo e ambiente antes da confirmação.
- **Tratamento seguro de senhas:** importar exclusivamente metadados de conexão sem tentar descriptografar cofres de terceiros. As conexões importadas ficam marcadas sem senha salva, permitindo informar a credencial já na tela de prévia ou na primeira tentativa de conexão, quando será cifrada via `safeStorage` no `SecretStore`.

**Motivação:**
Reduzir drasticamente o atrito de adoção e migração para o South por desenvolvedores, analistas e administradores que já possuem dezenas de servidores configurados em ferramentas como DBeaver, pgAdmin, HeidiSQL ou DataGrip.

**Impacto Esperado:**
Onboarding imediato com migração de ambientes de trabalho inteiros em poucos cliques, preservando integralmente o modelo de segurança de credenciais do South e mantendo o aplicativo leve e sem dependências nativas extras.

**Notas da Discussão:**
- **Separação arquitetural:** criar módulo dedicado no processo `main` (`src/main/connections/importers/`) com detectores de caminho padrão e *parsers* puros e isolados por cliente (fáceis de cobrir com testes unitários em Vitest), expondo apenas canais IPC tipados em `src/shared/ipc.ts` e `src/preload/index.ts`.
- **Segurança em primeiro lugar:** não implementar rotinas para quebrar ou descriptografar cofres externos (alto risco de segurança e fragilidade frente a atualizações dos clientes de terceiros).
- **Conformidade com o Design System:** utilizar exclusivamente tokens CSS (modos Clean e Dark), tooltips estilizadas (`Tooltip.tsx`) e seletores via `SearchableSelect` (sem `<select>` nativo nem atributo `title`).

**Refinamento de ROI (30-12-2026):**
- **Inferência automática de ambiente e proteção destrutiva:** detectar palavras-chave no nome, grupo ou endereço da conexão (`prod`/`prd`/`live` → `production`; `hml`/`homol`/`stg` → `staging`; demais → `development`) para preencher `environment` e `destructivePolicy` (`src/shared/database.ts`), evitando importar servidores de produção sem a guarda destrutiva (`REC-015`).
- **Prompt de senha sob demanda na primeira conexão:** reaproveitar o campo já existente `hasPassword: boolean` em `ConnectionConfig` (`src/shared/database.ts`) para exibir um diálogo rápido "Informar senha para conectar" (com opção "Salvar no cofre seguro" via `SecretStore`) quando o usuário conectar em uma conexão importada sem senha, dispensando a abertura do modal completo de edição.
- **Simplificação do HeidiSQL na versão inicial:** suportar apenas o arquivo `.txt` exportado nativamente pelo HeidiSQL na primeira entrega, eliminando chamadas a processos externos do Windows e parsing específico do Registro do Windows (deixando a leitura direta do Registro como evolução opcional).
- **Reuso do parser puro de *Connection String* em `ConnectionModal.tsx`:** implementar o parser (`postgres://`, `mysql://`, `Server=...`) como utilitário puro em `src/shared/` para atender tanto o Assistente de Importação quanto um botão "Colar string de conexão" diretamente no cadastro manual de conexão (`ConnectionModal.tsx`), sem IPC adicional.
- **Pontos de entrada naturais e resolução de duplicidades no *renderer*:** disponibilizar o acesso ao assistente no estado vazio da barra lateral (`ConnectionsSidebar.tsx`), no fluxo de nova conexão e na aba Backup das Configurações (`SettingsModal.tsx`); detectar duplicidades comparando contra `useConnectionsStore` com escolha por item ou em lote (**Ignorar**, **Importar como cópia** ou **Atualizar existente**).
- **Preservação de grupos/pastas e resumo de motores ignorados:** mapear pastas do DBeaver, grupos do pgAdmin e pastas do HeidiSQL diretamente para o campo `group` já tratado por `groupConnections()` (`ConnectionsSidebar.tsx`), apresentando ao final um resumo discreto das conexões ignoradas por motor não suportado.
- **Importação de arquivos `.env` e `docker-compose.yml` de projetos locais (✨ Me Surpreenda!!):** aceitar arraste ou seleção de arquivos `.env`, `docker-compose.yml` ou pasta raiz de projeto no mesmo assistente, com *parsers* puros em `src/main/connections/importers/` que identificam variáveis padrão (`DATABASE_URL`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME` e variáveis nativas do PostgreSQL) e serviços de banco (`postgres`, `mysql`, `mariadb`, `mssql` com resolução da porta publicada no host).
- **Teste de acessibilidade de rede em lote (TCP) na prévia de importação (✨ Me Surpreenda!!):** adicionar botão "Verificar disponibilidade" na tabela de prévia utilizando `net.createConnection` no processo `main` (timeout curto de ~2s e limite de concorrência) para validar se `host:port` responde na rede antes mesmo de informar senhas, sinalizando servidores acessíveis versus inacessíveis ou dependentes de VPN.

**Próximos Passos:**
- Promover e implementar no ciclo da branch `feature/pacote-atualizacoes-v3` (Lote 7).

---

### IDEIA-073: Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão)

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v3`)
- **Prioridade:** Baixa
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 30-12-2026

**Descrição:**
Exibir na tela principal de resumo da conexão selecionada (`src/renderer/App.tsx`, seção de detalhes antes de abrir a sessão) o grupo (`selectedConnection.group`) ao qual a conexão pertence:
- **Visibilidade imediata no resumo da conexão:** apresentar o nome do grupo diretamente no cabeçalho da conexão (como selo discreto ou junto ao subtítulo `Motor • Ambiente • Grupo`) e/ou como item dedicado na grade de metadados (`.south-detail-grid`, ao lado de `Servidor`, `Banco de dados`, `Usuário` e `Segurança`).
- **Tratamento para conexões sem grupo:** exibir um texto neutro (ex.: `Sem grupo`) ou ocultar o selo no cabeçalho quando o campo estiver vazio, mantendo o layout limpo e equilibrado.

**Motivação:**
É muito comum nomear conexões apenas pelo ambiente (`Dev`, `Homol`, `Prod`) diferenciando-as pelo grupo/cliente na barra lateral. Ao selecionar uma conexão (especialmente com a barra lateral recolhida ou com vários grupos abertos), a tela principal atual não informa a qual grupo aquele servidor pertence, exigindo checar o nome do banco ou voltar à barra lateral para confirmar o contexto antes de conectar.

**Impacto Esperado:**
Identificação imediata do contexto (cliente, projeto ou squad) na tela principal da conexão, reduzindo o risco de conectar no servidor errado com esforço mínimo de implementação.

**Notas da Discussão:**
- O campo `group?: string` já está disponível em `ConnectionConfig` (`src/shared/database.ts`) e hidratado no *renderer* sem necessidade de alteração no processo `main` ou IPC.
- Seguir integralmente os tokens CSS do Design System (modos Clean e Dark) e utilizar o componente `Tooltip` caso o nome do grupo seja truncado por reticências.

**Refinamento de ROI (30-12-2026):**
- **Selo/breadcrumb no cabeçalho preservando a simetria do grid de 4 cards:** exibir o grupo no cabeçalho `.south-detail-title` (`src/renderer/App.tsx`) como selo discreto com ícone de pasta ao lado do título principal (`<h1>`), evitando criar um 5º card órfão em `.south-detail-grid` (`src/renderer/styles/global.css`).
- **Replicação do grupo no cabeçalho da sessão ativa (pós-conexão):** exibir o grupo também no cabeçalho do workspace quando a conexão estiver ativa (`Grupo / Nome` ou selo discreto), eliminando ambiguidade entre conexões genéricas (`Dev`, `Homol`, `Prod`) durante o uso do Editor SQL com a barra lateral recolhida.
- **Selo semântico de ambiente e omissão limpa quando sem grupo:** reaproveitar os tokens visuais de ambiente (`Dev`, `Homol`, `Prod` — `REC-024`) ao lado do selo do grupo para leitura imediata do contexto; quando `group` estiver vazio, omitir o selo mantendo o cabeçalho limpo.
- **Truncamento seguro com `Tooltip` estilizada:** aplicar reticências (`text-overflow: ellipsis`) em nomes extensos de grupo e envolver o selo com o componente oficial `Tooltip` (sem atributo `title` nativo) exibindo o nome completo.
- **Alternância rápida entre conexões irmãs do mesmo grupo (✨ Me Surpreenda!!):** quando houver outras conexões no mesmo grupo em `useConnectionsStore`, permitir clicar no selo do grupo (ou em pílulas discretas das conexões irmãs) para alternar em 1 clique entre ambientes do mesmo cliente (`Dev` → `Homol` → `Prod`) via `selectConnection`, sem IPC adicional.
- **Cópia em 1 clique dos metadados e botão "Testar" na tela principal (✨ Me Surpreenda!!):** permitir clicar nos valores dos cards de `.south-detail-grid` (`Servidor`, `Banco de dados`, `Usuário`) para copiar rapidamente com `Tooltip` e feedback visual, além de adicionar botão discreto **Testar** ao lado de **Editar** reutilizando `testConnection` para validar conectividade e VPN antes de abrir a sessão.

**Próximos Passos:**
- Promover e implementar no ciclo da branch `feature/pacote-atualizacoes-v3` (Lote 8).

---

### IDEIA-074: Grupos de Conexões Colapsáveis no Menu Lateral

- **Status:** 📋 Planejada (branch: `feature/pacote-atualizacoes-v3`)
- **Prioridade:** Média
- **Complexidade:** Baixa
- **Esforço:** ⚡ Low
- **Data de Registro:** 30-12-2026

**Descrição:**
Permitir que o usuário recolha e expanda individualmente cada grupo de conexões no menu lateral expandido (`src/renderer/components/ConnectionsSidebar.tsx`, blocos gerados por `groupConnections(filtered)`):
- **Cabeçalho de grupo interativo:** transformar o título de cada grupo em um controle clicável e acessível por teclado (`button` com `aria-expanded`) acompanhado de ícone chevron rotativo e contagem discreta de conexões do grupo (especialmente útil quando recolhido).
- **Persistência da preferência do usuário:** salvar os grupos recolhidos em `localStorage` (no mesmo padrão de `SIDEBAR_COLLAPSED_STORAGE_KEY`) para manter a organização escolhida entre sessões do South.
- **Comportamento inteligente durante a busca:** ao digitar no campo *Filtrar conexões...*, expandir temporariamente os grupos que possuírem resultados correspondentes sem sobrescrever o estado salvo pelo usuário.

**Motivação:**
À medida que o número de conexões e clientes cadastrados cresce (ex.: vários grupos com `Dev`, `Homol` e `Prod`), o menu lateral exige rolagem frequente. Permitir colapsar grupos fora do foco imediato deixa a barra lateral mais enxuta, organizada e customizável para a rotina diária do usuário.

**Impacto Esperado:**
Redução de poluição visual e de rolagem na barra lateral de conexões, mantendo acesso rápido aos grupos mais utilizados com esforço mínimo de implementação.

**Notas da Discussão:**
- Implementação restrita à camada `renderer` (`ConnectionsSidebar.tsx` e `src/renderer/styles/global.css`), sem impacto em IPC ou no processo `main`.
- Respeitar integralmente os tokens CSS do Design System (modos Clean e Dark) e utilizar o componente oficial `Tooltip` (sem atributo `title` nativo).

**Refinamento de ROI (30-12-2026):**
- **Indicador de conexões ativas em grupos recolhidos:** reaproveitar `statuses` já disponível em `ConnectionsSidebar.tsx` para exibir um indicador verde discreto com contador (ex.: `● 1`) e `Tooltip` listando os nomes das conexões ativas quando um grupo recolhido possuir sessões abertas, evitando esquecer conexões de produção em segundo plano.
- **Botão global "Recolher todos / Expandir todos":** adicionar ícone discreto ao lado do botão `+` no cabeçalho `Conexões (N)` (visível quando houver 2 ou mais grupos, com `Tooltip` dinâmica) para alternar todos os grupos em 1 clique.
- **Auto-expansão ao selecionar externamente:** quando `selectedConnectionId` apontar para uma conexão de um grupo recolhido (ex.: via troca rápida de conexões irmãs da `IDEIA-073` ou paleta `Ctrl+K` da `IDEIA-016`), expandir automaticamente o grupo correspondente mantendo a barra lateral sincronizada.
- **Transição suave em CSS puro (`grid-template-rows`):** animar a abertura e o fechamento dos grupos apenas com CSS (`1fr` → `0fr`) e tokens de transição de `global.css`, sem medir altura via JavaScript e mantendo compatibilidade futura com as transições customizáveis (`IDEIA-069`).
- **Modo "Foco de Grupo" em 1 clique via `Alt+Clique` (✨ Me Surpreenda!!):** ao segurar `Alt` e clicar no cabeçalho de um grupo, recolher automaticamente todos os demais grupos e manter aberto apenas o grupo selecionado (com dica na `Tooltip`), facilitando a alternância rápida entre clientes.
- **Modo Lista Compacta dos cards de conexão (`Normal | Compacto`) (✨ Me Surpreenda!!):** oferecer alternador de densidade no topo da barra lateral reduzindo cada card de 3 linhas para 1 linha densa (`● Nome [Prod]`, ações no *hover* e detalhes completos via `Tooltip` reutilizando `buildConnectionTooltipData`), com persistência em `localStorage`.

**Próximos Passos:**
- Promover e implementar no ciclo da branch `feature/pacote-atualizacoes-v3` (Lote 8).
