# Glossário — South

## Índice Alfabético

| Sigla / Termo | Descrição | Aplicação no Projeto |
|---|---|---|
| ABNT2 | Padrão brasileiro de layout de teclado com tecla `Ç` e posições específicas para `/` e `;` | Compatibilidade nativa dos atalhos de comentário (`Ctrl+/`, `NumpadDivide` e fallback `Ctrl+;`) no Editor SQL (`REC-033`) |
| ADO.NET | Padrão de acesso a dados e formato chave=valor (`Server=...;Database=...;`) usado por clientes e aplicações .NET/SQL Server | Formato suportado pelo parser puro de cadeias de conexão (`src/shared/connectionStringParser.ts`) na importação de conexões (`REC-053`) |
| ARIA | *Accessible Rich Internet Applications* — conjunto de atributos semânticos de acessibilidade para interfaces web | Atributo `aria-expanded` e navegação acessível por teclado nos cabeçalhos de grupo colapsáveis do menu lateral (`REC-055`) |
| ASCII | *American Standard Code for Information Interchange* — tabela padrão de codificação de caracteres legíveis | Coluna de caracteres imprimíveis na visualização hexadecimal (modo Binário) do Painel de Valor de Célula (`REC-049`) |
| AST | *Abstract Syntax Tree* — árvore sintática abstrata gerada pela análise estrutural de código-fonte | Base do extrator de símbolos (`harness:outline`) proposto para mapear código TypeScript/JavaScript no harness do South |
| Auto-Close | Fechamento automático de pares de delimitadores e aspas durante a digitação, com suporte a wrap de seleção, overtype e remoção pareada | Motor de digitação do Editor SQL sincronizado com os modos South e Clássico e crase condicional em MySQL/MariaDB (`REC-034`) |
| Auto-Refresh | Atualização automática periódica de consultas somente leitura por aba, com snapshot congelado e pausa automática por eventos de ciclo de vida | Monitoramento em tempo real no Editor SQL com trava estrita de leitura e integração à limpeza de resultados (`REC-042`) |
| Backpressure | Mecanismo de controle de fluxo que aguarda o término da execução em andamento antes de disparar um novo ciclo periódico | Evita sobreposição de consultas lentas durante a atualização automática no Editor SQL (`REC-042`) |
| CLI | *Command-Line Interface* — interface de linha de comando operada via terminal/shell | Ferramentas de terminal dos bancos suportados (`mysql`, `psql`, `sqlcmd`, utilitários de dump/restore) cobertas pelo Assistente de Comandos (`IDEIA-040`) |
| CRUD | *Create, Read, Update, Delete* — operações básicas de persistência de dados | Manipulação direta de registros (inclusão, consulta, alteração e exclusão) na Grade de Resultados (`IDEIA-015` / `IDEIA-061`) |
| CSS | *Cascading Style Sheets* — linguagem de folhas de estilo para estilização de interfaces web | Definição dos tokens visuais e temas (Clean e Dark) do Design System em `src/renderer/styles/` |
| CTE | *Common Table Expression* — expressão de tabela comum definida com a cláusula WITH em consultas SQL | Suporte planejado para reconhecimento de escopo e colunas no autocomplete contextual do Editor SQL |
| DDL | *Data Definition Language* — subconjunto do SQL para definição e inspeção de estruturas de banco de dados | Geração e visualização da estrutura de tabelas, *views* e índices no Navegador de Objetos |
| DML | *Data Manipulation Language* — subconjunto do SQL para manipulação de dados (`INSERT`, `UPDATE`, `DELETE`, `MERGE`) | Bloqueio estrito de comandos de escrita durante a atualização automática no Editor SQL (`REC-042`) |
| Electron | Framework para construção de aplicativos desktop multiplataforma com Node.js e Chromium | Base do aplicativo desktop South (`main`, `preload` e `renderer`) |
| ELOGIN | Código de erro de autenticação emitido pelo driver tedious (MSSQL) tanto para falhas de login quanto para banco de dados inexistente | Tratado no adaptador MSSQL para diferenciar banco inexistente de credenciais inválidas (`BUG-003`) |
| ERD | *Entity-Relationship Diagram* — diagrama visual de entidades e relacionamentos de um banco de dados | Recurso planejado para evolução pós-MVP para visualização gráfica de schemas |
| ESLint | Ferramenta de análise estática de código JavaScript e TypeScript | Validação de qualidade e padronização de código via `npm run lint` |
| FK | *Foreign Key* — chave estrangeira que define relacionamento referencial entre tabelas | Metadado utilizado na inspeção de tabelas e na sugestão futura de condições de junção (JOIN) no Editor SQL |
| Fuzzy Matching | Técnica de busca parcial e aproximada por subsequência ordenada de caracteres, priorizando menor distância entre os trechos encontrados | Filtragem e ranqueamento de identificadores (colunas, tabelas, *views*, schemas e CTEs) no autocomplete contextual do Editor SQL (`REC-022`) |
| ICNS | *Apple Icon Image* — formato de ícone multi-resolução nativo do macOS | Artefato de empacotamento gerado em `build/` pelo `electron-builder` para os pacotes `.dmg` e `.zip` do South |
| ICO | *Windows Icon* — formato de ícone multi-resolução nativo do Microsoft Windows | Artefato de empacotamento gerado em `build/` para janela, barra de tarefas e instalador NSIS do South |
| [OBSOLETO] IDE | *Integrated Development Environment* — ambiente integrado de desenvolvimento | Editor conectado ao escritório virtual, que recebe no chat os prompts disparados pelo painel |
| IME | *Input Method Editor* — editor de método de entrada para composição de caracteres acentuados ou ideogramas | Estado tratado no cursor customizado do Editor SQL (`REC-030`) para exibir temporariamente o cursor nativo durante a composição |
| IPC | *Inter-Process Communication* — comunicação entre processos do Electron | Ponte tipada entre a interface (`renderer`) e os drivers/serviços de banco no processo `main` |
| JDBC | *Java Database Connectivity* — padrão de URLs de conexão (`jdbc:postgresql://`, `jdbc:mysql://`, `jdbc:sqlserver://`) utilizado por clientes baseados em JVM | Extração de metadados de conexão de arquivos `dataSources.xml` (DataGrip/JetBrains) no importador (`REC-053`) |
| JSONPath | Notação padronizada de caminho para endereçar nós específicos em estruturas JSON (ex.: `$.items[0].valor`) | Exibição do caminho ativo na busca e cópia rápida de referência de nó na árvore interativa do Painel de Valor (`REC-049`) |
| JVM | *Java Virtual Machine* — máquina virtual utilizada por aplicações Java | Referência comparativa de desempenho e leveza frente a ferramentas tradicionais como o DBeaver |
| [OBSOLETO] LLM | *Large Language Model* — modelo de linguagem de grande porte | Agentes de inteligência artificial operados pelo harness do South e pelo Bounded Ralph Loop |
| Live Diff Flash | Destaque visual temporário em memória das células modificadas e linhas novas entre dois ciclos consecutivos de resultados | Feedback em tempo real na Grade de Resultados durante atualização automática (`REC-042`) |
| [OBSOLETO] MCP | *Model Context Protocol* — protocolo padronizado para integração de ferramentas locais/remotas com agentes de IA | Protocolo avaliado em análises de extensões do Antigravity (como `agy-fast`) frente a scripts CLI Nível 0 |
| MRU | *Most Recently Used* — critério de ordenação que prioriza os itens utilizados mais recentemente | Priorização de comandos, conexões e sugestões recentes na paleta de comandos (`IDEIA-016`) e no autocomplete SQL (`REC-022`) |
| MSSQL | *Microsoft SQL Server* — sistema gerenciador de banco de dados relacional da Microsoft | Um dos três motores de banco de dados suportados no MVP do South |
| MVP | *Minimum Viable Product* — produto mínimo viável | Escopo inicial de entrega do South (conexões, navegador de objetos e editor SQL) |
| NSIS | *Nullsoft Scriptable Install System* — sistema de criação de instaladores executáveis para Windows | Formato de instalador (`.exe`) gerado pelo `electron-builder` para distribuição e auto-update no Windows |
| PK | *Primary Key* — chave primária que identifica unicamente cada registro de uma tabela | Metadado utilizado na inspeção de tabelas e na validação de editabilidade segura na Grade de Resultados |
| PNG | *Portable Network Graphics* — formato de imagem raster com suporte a transparência alfa | Ícones de aplicação para Linux (`256px`/`512px`) e micro-ícones da System Tray em `build/` |
| React | Biblioteca JavaScript/TypeScript para construção de interfaces declarativas | Camada de interface do usuário em `src/renderer/` |
| ROI | *Return on Investment* — retorno sobre o investimento | Métrica utilizada na avaliação de propostas e otimizações do harness (economia de turnos, tokens e *retries*) |
| SGBD | Sistema Gerenciador de Banco de Dados | Domínio central do aplicativo South (cliente desktop para bancos relacionais) |
| SO | Sistema Operacional (*Operating System* — Windows, macOS, Linux) | Plataforma nativa onde o South executa e exibe notificações de sistema (`IDEIA-057`) e integração com bandeja (`REC-018`) |
| SQL | *Structured Query Language* — linguagem padrão para consulta e manipulação de bancos relacionais | Linguagem principal editada, formatada e executada no Editor SQL do South |
| SQLite | Sistema gerenciador de banco de dados relacional embarcado em arquivo único | Banco de dados local integrado planejado para persistência de scripts SQL salvos, abas persistentes e histórico (`IDEIA-038`) |
| SSH | *Secure Shell* — protocolo criptográfico para comunicação segura e tunelamento de rede | Suporte a túneis SSH no Gerenciador de Conexões para acesso a bancos em redes privadas |
| SSL | *Secure Sockets Layer* (e seu sucessor TLS) — protocolo de criptografia de transporte | Criptografia de conexões entre o South e servidores de banco de dados |
| SVG | *Scalable Vector Graphics* — formato vetorial escalável baseado em XML | Vetor mestre da identidade visual do South (`build/`) e componente de marca `SouthLogo` na interface |
| System Tray | Bandeja do sistema operacional (área de notificação) onde aplicativos permanecem ativos em segundo plano | Hospeda o ícone do South com menu dinâmico de conexões ativas, **Desconectar todas**, **Abrir South** e **Sair** (`REC-018`) |
| TCP | *Transmission Control Protocol* — protocolo de transporte orientado à conexão utilizado na comunicação de rede com servidores de banco de dados | Verificação rápida de disponibilidade de rede (`host:port`) na prévia de importação de conexões sem autenticação (`IDEIA-072`) |
| TSV | *Tab-Separated Values* — formato textual de dados tabulares separados por tabulação | Fallback em texto puro (`text/plain`) na cópia de células e tabelas da Grade de Resultados (`REC-046`) |
| UI | *User Interface* — interface gráfica com o usuário | Telas, componentes, árvore de objetos, editor e grade de resultados em `src/renderer/` |
| UX | *User Experience* — experiência de uso do aplicativo | Ergonomia, fluidez, atalhos de teclado e clareza visual no uso diário do South |
| Vite | Ferramenta de build e servidor de desenvolvimento rápido para aplicações web | Empacotamento e hot-reload da camada `renderer` do Electron |
| Vitest | Framework de testes unitários e de integração compatível com Vite e TypeScript | Execução da suíte de testes automatizados do South (`npm test`) |
| VPN | *Virtual Private Network* — rede privada virtual utilizada para acessar servidores corporativos restritos | Diagnóstico exibido na verificação de disponibilidade de rede quando um servidor importado exige conexão ativa à rede privada (`IDEIA-072`) |
| WCAG | *Web Content Accessibility Guidelines* — diretrizes de acessibilidade para conteúdo web | Referência de contraste mínimo AA adotada nos tokens visuais dos modos Clean, Dark e Modo Dev (`REC-003`) |
| [OBSOLETO] Zoom Factor | Fator nativo de escala do Chromium/Electron (`webContents.setZoomFactor()`) aplicado de forma vetorial à janela | Controle de zoom global da interface entre `75%` e `150%` em passos de `10%` (`REC-020`) |
| Zustand | Biblioteca leve de gerenciamento de estado para React | Gerenciamento de estado de conexões ativas, abas do editor SQL e preferências de tema |

## Siglas Dispensadas

| Categoria | Siglas |
|---|---|
| Identificadores | `AGT`, `IDEIA`, `REC`, `BUG`, `RF`, `CT`, `ID` |
| Formatos e Padrões Comuns | `CSV`, `HTML`, `JSON`, `XML`, `YAML`, `MD`, `API`, `URL`, `HTTP`, `GET`, `POST`, `INDEX`, `AA`, `TLS`, `DD`, `MM`, `YY`, `YYYY`, `HH`, `YYYYMMDD` |
| Cláusulas e Palavras-chave SQL | `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, `DROP`, `TRUNCATE`, `WHERE`, `SET`, `WITH`, `COUNT`, `IN`, `AND`, `AS`, `ASC`, `BEGIN`, `BY`, `CALL`, `CASCADE`, `CASE`, `CAST`, `CHECK`, `COALESCE`, `COLUMN`, `COMMIT`, `COPY`, `DATABASES`, `DEFAULT`, `DELIMITER`, `DESC`, `DISTINCT`, `DO`, `ELSE`, `END`, `EXCEPT`, `EXEC`, `EXECUTE`, `EXISTS`, `FETCH`, `FROM`, `GO`, `GRANT`, `GROUP`, `HAVING`, `IDENTITY`, `INNER`, `INTERSECT`, `INTO`, `JOIN`, `LEFT`, `LIMIT`, `LOCK`, `MERGE`, `MODIFY`, `NOLOCK`, `NOT`, `NULL`, `OFFSET`, `ON`, `OR`, `ORDER`, `OVER`, `PROCEDURE`, `READUNCOMMITTED`, `RENAME`, `RESET`, `REVOKE`, `ROLLBACK`, `SCHEMATA`, `SERIAL`, `SHOW`, `SUM`, `TABLE`, `THEN`, `TYPE`, `UNION`, `UNIQUE`, `USE`, `VALUES`, `VIEW`, `WHEN` |
| Web, Interface e Convenções | `APPDATA`, `BR`, `CD`, `CHANGELOG`, `CI`, `CONFIRMAR`, `DOM`, `EN`, `INB`, `INPUT`, `JSX`, `PT`, `QA`, `README`, `SEL`, `SOUTH`, `TEXTAREA`, `WI` |
