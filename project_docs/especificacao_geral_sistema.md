# Especificação Geral do Sistema — South

**Versão do Documento:** 1.3  
**Última atualização:** 02-01-2027  
**Status:** MVP Concluído

---

## 1. Visão Geral e Objetivo

O **South** é um aplicativo desktop cliente de SGBD (Sistema Gerenciador de Banco de Dados), projetado para oferecer os recursos mais úteis de ferramentas consolidadas como o DBeaver com foco em **leveza, rapidez de inicialização e uma experiência visual moderna e extremamente agradável**.

### 1.1 Público-Alvo
- Desenvolvedores de software, engenheiros de dados e analistas que consultam e administram bancos de dados relacionais no dia a dia.
- Usuários que buscam uma alternativa mais leve, responsiva e com interface polida frente a clientes baseados em JVM.

### 1.2 Princípios do Produto
- **Leveza e fluidez:** inicialização rápida, consumo controlado de memória e resposta imediata na navegação e execução de consultas.
- **Experiência visual de primeira classe:** interface inspirada e adaptada do Design System do GruppeDesktop, com suporte nativo a tema claro (*Clean*) e tema escuro (*Dark*).
- **Segurança por padrão:** credenciais de conexão armazenadas de forma criptografada no sistema operacional e comunicação isolada entre processos do Electron.
- **Linguagem amigável:** erros de conexão e feedback ao usuário apresentados de forma clara e acionável, sem vazamento de detalhes internos de implementação na interface.

---

## 2. Escopo do MVP

### 2.1 Motores de Banco de Dados Suportados no MVP
1. **PostgreSQL**
2. **MySQL / MariaDB**
3. **MSSQL (SQL Server)**

A arquitetura de conectores deve usar uma interface de adaptador unificada, permitindo adicionar novos motores (ex.: SQLite, Oracle) em entregas futuras sem reescrever a interface.

### 2.2 Pilares Funcionais do MVP
1. **Gerenciador de Conexões:**
   - Cadastro, edição, duplicação, remoção e agrupamento de conexões por ambiente/cor.
   - Armazenamento seguro de senhas com criptografia nativa do sistema operacional (`safeStorage` do Electron).
   - Suporte a conexões seguras via SSL e túnel SSH.
   - Botão de teste de conexão com diagnóstico claro de latência e versão do servidor.
2. **Navegador de Objetos (Árvore do Banco):**
   - Exploração hierárquica sob demanda (*lazy loading*) de bancos de dados, *schemas*, tabelas, *views*, colunas, chaves, índices e *triggers*.
   - Visualização de metadados estruturais e geração/inspeção de DDL de objetos selecionados.
   - Busca rápida de objetos na árvore ativa.
3. **Editor SQL e Visualização de Resultados:**
   - Múltiplas abas independentes vinculadas a conexões/bancos específicos.
   - Destaque de sintaxe SQL, *autocomplete* contextual (palavras-chave, *schemas*, tabelas e colunas), formatação de consultas e execução parcial (trecho selecionado) ou integral.
   - Grade de visualização dos resultados retornados, com tempo de execução, contagem de registros e mensagens de erro ou sucesso.

### 2.3 Evolução Pós-MVP (Fora do Escopo Inicial)
- Edição *inline* de células na grade de resultados e exportação avançada (CSV, JSON, inserts SQL).
- Histórico persistente de consultas executadas e biblioteca de *snippets* salvos.
- Visualizador gráfico de ERD (diagrama de entidade-relacionamento).
- Suporte a motores adicionais (SQLite, Oracle).

---

## 3. Arquitetura Técnica e Stack

| Camada | Tecnologia / Padrão | Responsabilidade |
|---|---|---|
| Shell Desktop | **Electron** (TypeScript) | Ciclo de vida da janela, processo principal (`main`), ponte segura (`preload`) e criptografia de credenciais |
| Interface (UI) | **React + Vite + TypeScript** (`src/renderer`) | Interface reativa, editor SQL, navegador de objetos, grade de resultados e temas |
| Estado | **Zustand** | Gerenciamento de estado leve para abas, conexões ativas, árvore de objetos e preferências de tema |
| Drivers de Banco | Adaptadores isolados no processo `main` | Pool de conexões, introspecção de metadados, túnel SSH e execução de consultas SQL fora do *renderer* |
| Testes | **Vitest** | Testes unitários e de integração dos adaptadores, serviços e componentes |
| Qualidade | **ESLint + TypeScript** | Validação estática de código e tipagem estrita |

### 3.1 Isolamento e Segurança (Electron)
- Toda comunicação com drivers de banco de dados, sistema de arquivos, túneis SSH e cofre de credenciais ocorre **exclusivamente no processo `main`**.
- O *renderer* comunica-se via canais IPC tipados e expostos de forma restrita pelo `preload` (`contextIsolation: true`, `nodeIntegration: false`).

### 3.2 Comandos Padrão da Stack
- **Lint:** `npm run lint`
- **Testes:** `npm test`
- **Build:** `npm run build`

---

## 4. Design System e Experiência de Uso (UX)

A identidade visual do **South** é baseada na adaptação dos tokens e padrões do Design System do GruppeDesktop, documentada integralmente em `.agents/memory/design_system.md`:
- Suporte nativo a **Modo Clean (claro)** e **Modo Dark (escuro)** via `[data-theme="dark"]`.
- Tipografia principal em **Inter** e tipografia monoespaçada em **JetBrains Mono / Fira Code** para o Editor SQL, DDL e dados tabulares.
- Foco em ergonomia para sessões longas de consulta: atalhos de teclado padronizados, barra lateral redimensionável, abas leves e contraste acessível.

---

## 5. Estrutura Inicial de Diretórios Planejada

```text
src/
  main/             # Processo principal Electron, drivers SGBD, IPC handlers, cofre de credenciais
  preload/          # Ponte tipada contextBridge entre main e renderer
  shared/           # Tipos TypeScript e contratos IPC compartilhados
  renderer/         # Aplicação React + Vite (componentes, telas, stores Zustand, estilos/tokens CSS)
tests/              # Suítes Vitest (unitários e integração)
project_docs/       # Documentação canônica do projeto
```

---

## 6. Requisitos Funcionais

| ID | Requisito | Prioridade | Status | Módulo |
|---|---|---|---|---|
| RF-001 | Cadastro, edição, remoção e teste de conexões para PostgreSQL, MySQL/MariaDB e MSSQL com credenciais criptografadas, SSL e SSH | Alta | ✅ Concluído | Gerenciador de Conexões |
| RF-002 | Navegador hierárquico de objetos (bancos, schemas, tabelas, views, colunas, índices) com inspeção de DDL | Alta | ✅ Concluído | Navegador de Objetos |
| RF-003 | Editor SQL com múltiplas abas, destaque de sintaxe, autocomplete contextual, formatação e execução parcial/total | Alta | ✅ Concluído | Editor SQL |
| RF-004 | Visualização tabular dos resultados de consultas com tempo de execução, contagem de linhas e feedback de erros | Alta | ✅ Concluído | Editor SQL |
| RF-005 | Alternância de tema Claro (Clean) e Escuro (Dark) baseada no Design System adaptado do GruppeDesktop | Média | ✅ Concluído | Interface & UX |
| RF-006 | Sistema Unificado de Tooltips Estilizadas (Clean/Dark) substituindo integralmente o atributo nativo `title` (`REC-001`) | Alta | ✅ Concluído | Interface & UX |
| RF-007 | Identidade visual oficial (Conceito A) e conjunto completo de ícones multiplataforma e de marca na interface (`REC-002`) | Alta | ✅ Concluído | Identidade Visual |
| RF-008 | Indicadores visuais de ambiente de desenvolvimento (Modo Dev), tokens âmbar, sufixo `[Dev]` e isolamento de `userData` (`REC-003`) | Alta | ✅ Concluído | Interface & UX |
| RF-009 | Menu lateral de conexões colapsável em modo compacto (rail de ícones, atalho `Ctrl+B` e persistência local) (`REC-004`) | Média | ✅ Concluído | Interface & UX |
| RF-010 | Rodapé do menu lateral com seletor segmentado de tema (`Clean \| Dark \| Auto`) e menu dropdown do sistema (`REC-005`) | Média | ✅ Concluído | Interface & UX |
| RF-011 | Modo de tema automático por horário do dia (`08:00–17:59` Clean e `18:00–07:59` Dark) com atualização em tempo real (`REC-006`) | Média | ✅ Concluído | Interface & UX |
| RF-012 | Explorador de Objetos posicionado no painel lateral direito com opção de ocultar/exibir e persistência local (`REC-007`) | Média | ✅ Concluído | Navegador de Objetos |
| RF-013 | Seletor pesquisável (Combobox) híbrido de banco de dados no cadastro/edição de conexão (`REC-008`) | Média | ✅ Concluído | Gerenciador de Conexões |
| RF-014 | Página dedicada de Configurações do sistema (Geral, Editor/Formatador, Segurança e Backup) com busca `Ctrl+F` (`REC-009`) | Alta | ✅ Concluído | Interface & UX |
| RF-015 | Atualização automática multiplataforma via GitHub Releases com fluxo híbrido macOS (`REC-010`) | Média | ✅ Concluído | Infraestrutura |
| RF-016 | Modal de Novidades da Versão (`WhatsNewModal`) offline com histórico, filtros, abertura automática por versão e automação de sincronização (`REC-011`) | Média | ✅ Concluído | Interface & UX |
| RF-017 | Animação de abertura autoral do sistema ("Rumo ao Sul • 180°") com saída em íris losangular, acessibilidade e sincronização de inicialização (`REC-012`) | Média | ✅ Concluído | Identidade Visual |
| RF-018 | Seletor de base de dados (ou esquema) ativa isolada por aba do Editor SQL, com execução contextual por motor de banco e integração ao autocomplete (`REC-013`) | Alta | 🔄 Em Andamento | Editor SQL |
| RF-019 | Controle transacional isolado por aba do Editor SQL com Commit, Rollback, modos Auto/Manual/Inteligente, níveis de isolamento, contador de pendências e log de transações (`REC-014`) | Alta | 🔄 Em Andamento | Editor SQL |
| RF-020 | Proteção avançada contra comandos destrutivos e alterações em massa com políticas configuráveis por ambiente/conexão e prévia de linhas afetadas (`REC-015`) | Alta | 🔄 Em Andamento | Editor SQL |
| RF-021 | Autocomplete contextual sensível à posição do cursor no Editor SQL, resolução de aliases, carregamento sob demanda de colunas e blindagem estrutural (`REC-016`) | Alta | 🔄 Em Andamento | Editor SQL |
| RF-022 | Suporte aos padrões de formatação SQL Clássico e South no formatador do Editor SQL com preferência persistida e integrada à página de Configurações (`REC-017`) | Média | 🔄 Em Andamento | Editor SQL |
| RF-023 | Preferências de comportamento da janela: iniciar maximizado, minimizar para a bandeja com menu inteligente de conexões ativas + "Desconectar todas" e memória de geometria/monitor (`REC-018`) | Alta | 🧪 Em Testes | Interface & UX |
| RF-024 | Instância única do aplicativo por ambiente (`userData`) com restauração e foco da janela principal existente (`REC-019`) | Alta | 🧪 Em Testes | Infraestrutura |
| RF-025 | Controle de zoom global da aplicação (75%–150%, passo 10%) via `webContents.setZoomFactor()` com atalhos, Configurações, persistência e `Ctrl + Scroll` independente na fonte do Editor SQL (`REC-020`) | Alta | 🧪 Em Testes | Interface & UX |
| RF-026 | Adaptação da caixa de palavras-chave e funções SQL nativas no autocomplete ao padrão de formatação ativo (**South** = minúsculas; **Clássico** = maiúsculas), preservando identificadores (`REC-021`) | Média | 🧪 Em Testes | Editor SQL |
| RF-027 | Busca parcial e difusa (*fuzzy matching*) com 5 níveis de pontuação em identificadores, busca estrita para palavras-chave/funções SQL e destaque visual dos caracteres casados (`REC-022`) | Alta | 🧪 Em Testes | Editor SQL |
| RF-028 | Indentação automática contextual ao pressionar `Enter` no Editor SQL (3 cenários canônicos) com opção persistida nas Configurações (`REC-023`) | Média | 🧪 Em Testes | Editor SQL |
| RF-041 | Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL | Alta | Concluído | Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL (REC-036) |
| RF-042 | Sugestão Automática da Condição `ON` em `JOIN` no Autocomplete SQL | Alta | Concluído | Sugestão Automática da Condição `ON` em `JOIN` no Autocomplete SQL (REC-037) |
| RF-043 | Execução Sequencial de Instruções (Modo Script no Editor SQL) | Alta | Concluído | Execução Sequencial de Instruções (Modo Script no Editor SQL) (REC-038) |
| RF-044 | Clonar e Mover Linhas por Atalhos de Teclado no Editor SQL | Alta | Concluído | Clonar e Mover Linhas por Atalhos de Teclado no Editor SQL (REC-039) |
| RF-045 | Formatação Automática de Consulta SQL ao Executar (com Opção nas Configurações) | Alta | Concluído | Formatação Automática de Consulta SQL ao Executar (com Opção nas Configurações) (REC-040) |
| RF-046 | Botão para Limpar ou Fechar a Grade de Resultados da Aba no Editor SQL | Alta | Concluído | Botão para Limpar ou Fechar a Grade de Resultados da Aba no Editor SQL (REC-041) |
| RF-047 | Atualização Automática Configurável de Consultas (Auto-Refresh) com Trava Somente Leitura | Alta | Concluído | Atualização Automática Configurável de Consultas (Auto-Refresh) com Trava Somente Leitura (REC-042) |
| RF-048 | Aviso de Conexão Ativa com Transação Pendente via Notificação do SO | Alta | Concluído | Aviso de Conexão Ativa com Transação Pendente via Notificação do SO (REC-043) |
| RF-049 | Modos de Efeito Visual do Live Diff no Auto-Refresh (Realce Fixo, Piscar Suave e Variantes) | Alta | Concluído | Modos de Efeito Visual do Live Diff no Auto-Refresh (Realce Fixo, Piscar Suave e Variantes) (REC-044) |
| RF-050 | Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL | Alta | Concluído | Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL (REC-045) |
| RF-051 | Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção) | Alta | Concluído | Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção) (REC-046) |
| RF-052 | Destaque de Valores Iguais na Grade de Resultados | Alta | Concluído | Destaque de Valores Iguais na Grade de Resultados (REC-047) |
| RF-053 | Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável) | Alta | Concluído | Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável) (REC-048) |
| RF-054 | Painel de Visualização e Formatação de Valor de Célula | Alta | Concluído | Painel de Visualização e Formatação de Valor de Célula (REC-049) |
| RF-055 | Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura | Alta | Concluído | Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura (REC-050) |
| RF-056 | Comparador Visual de Resultados entre Duas Abas (Diff de Dados) | Alta | Concluído | Comparador Visual de Resultados entre Duas Abas (Diff de Dados) (REC-051) |
| RF-057 | Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados | Alta | Concluído | Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados (REC-052) |
| RF-058 | Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo e Connection String) | Alta | Concluído | Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo e Connection String) (REC-053) |
| RF-059 | Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão) | Alta | Concluído | Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão) (REC-054) |
| RF-060 | Grupos de Conexões Colapsáveis no Menu Lateral | Alta | Concluído | Grupos de Conexões Colapsáveis no Menu Lateral (REC-055) |
| RF-061 | Navegação nas Células da Grade de Resultados pelas Setas do Teclado | Alta | Concluído | Navegação nas Células da Grade de Resultados pelas Setas do Teclado (REC-056) |
| RF-062 | Configuração do Estilo Padrão de Cópia na Grade de Resultados | Alta | Concluído | Configuração do Estilo Padrão de Cópia na Grade de Resultados (REC-057) |
| RF-063 | Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais (Inline ou Modal) | Alta | Concluído | Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais (Inline ou Modal) (REC-058) |
| RF-064 | Modos de Efeito Visual no Destaque de Valores Iguais (Paridade com o Auto-Refresh) | Alta | Concluído | Modos de Efeito Visual no Destaque de Valores Iguais (Paridade com o Auto-Refresh) (REC-059) |

---

## 7. Restrições e Requisitos Não Funcionais

- **Desempenho:** consultas grandes não podem travar a interface (execução assíncrona no processo `main`, cancelamento de query em andamento e paginação/virtualização na grade de resultados).
- **Segurança:** nenhuma senha em texto puro em disco ou logs; validação estrita de contratos IPC.
- **Manutenibilidade:** adaptadores de banco implementando um contrato único (`DatabaseAdapter`) para isolar particularidades de dialeto SQL de PostgreSQL, MySQL/MariaDB e MSSQL.

---

## 8. Recursos do Sistema

### 8.1 Recursos Implementados

| Recurso | Descrição | Concluído em | Documentação |
|---|---|---|---|
| Atualização Automática Multiplataforma (Auto-Update via GitHub Releases) | Implementação de Atualização Automática Multiplataforma (Auto-Update via GitHub Releases). | 17-12-2026 | `recursos_implementados/rec_010_auto_update_github_releases.md` |
| Seletor de Base de Dados Ativa por Aba do Editor SQL | Implementação de Seletor de Base de Dados Ativa por Aba do Editor SQL. | 18-12-2026 | `recursos_implementados/rec_013_seletor_base_dados_ativa_aba.md` |
| Controle de Transações por Aba do Editor SQL (Commit, Rollback, Modos e Log) | Implementação de Controle de Transações por Aba do Editor SQL (Commit, Rollback, Modos e Log). | 18-12-2026 | `recursos_implementados/rec_014_controle_transacoes_por_aba.md` |
| Proteção Avançada contra Comandos Destrutivos e Alterações em Massa | Implementação de Proteção Avançada contra Comandos Destrutivos e Alterações em Massa. | 18-12-2026 | `recursos_implementados/rec_015_protecao_comandos_destrutivos.md` |
| Autocomplete Contextual Inteligente no Editor SQL (Cláusula, Aliases e Blindagem de Cursor) | Implementação de Autocomplete Contextual Inteligente no Editor SQL (Cláusula, Aliases e Blindagem de Cursor). | 18-12-2026 | `recursos_implementados/rec_016_autocomplete_contextual_inteligente.md` |
| Padrões de Formatação SQL (Clássico e South) com Integração às Configurações do Sistema | Implementação de Padrões de Formatação SQL (Clássico e South) com Integração às Configurações do Sistema. | 18-12-2026 | `recursos_implementados/rec_017_padroes_formatacao_sql_south.md` |
| Preferências de Comportamento da Janela (Iniciar Maximizado e Minimizar para a Bandeja) | Implementação de Preferências de Comportamento da Janela (Iniciar Maximizado e Minimizar para a Bandeja). | 19-12-2026 | `recursos_implementados/rec_018_preferencias_comportamento_janela.md` |
| Instância Única do Aplicativo com Foco na Janela Principal | Implementação de Instância Única do Aplicativo com Foco na Janela Principal. | 19-12-2026 | `recursos_implementados/rec_019_instancia_unica_foco_janela.md` |
| Controle de Zoom Geral da Aplicação (Atalhos, Configurações e Persistência) | Implementação de Controle de Zoom Geral da Aplicação (Atalhos, Configurações e Persistência). | 19-12-2026 | `recursos_implementados/rec_020_controle_zoom_geral_aplicacao.md` |
| Adaptação da Caixa de Palavras-Chave no Autocomplete ao Padrão de Formatação SQL (Modo South) | Implementação de Adaptação da Caixa de Palavras-Chave no Autocomplete ao Padrão de Formatação SQL (Modo South). | 21-12-2026 | `recursos_implementados/rec_021_autocomplete_caixa_palavras_chave_south.md` |
| Busca Parcial e Difusa (Fuzzy Matching) nas Sugestões do Autocomplete SQL | Implementação de Busca Parcial e Difusa (Fuzzy Matching) nas Sugestões do Autocomplete SQL. | 21-12-2026 | `recursos_implementados/rec_022_autocomplete_fuzzy_matching.md` |
| Indentação Automática Contextual no Editor SQL com Opção nas Configurações | Implementação de Indentação Automática Contextual no Editor SQL com Opção nas Configurações. | 21-12-2026 | `recursos_implementados/rec_023_editor_indentacao_automatica_contextual.md` |
| Indicador de Ambiente e Tooltip Enriquecida nas Conexões da Barra Lateral Recolhida | Implementação de Indicador de Ambiente e Tooltip Enriquecida nas Conexões da Barra Lateral Recolhida. | 21-12-2026 | `recursos_implementados/rec_024_indicador_ambiente_tooltip_barra_recolhida.md` |
| Redimensionamento de Painéis da Interface por Arraste do Mouse | Implementação de Redimensionamento de Painéis da Interface por Arraste do Mouse. | 21-12-2026 | `recursos_implementados/rec_025_redimensionamento_paineis_arraste.md` |
| Campo "Banco de dados" em branco por padrão ao criar nova conexão | Implementação de Campo "Banco de dados" em branco por padrão ao criar nova conexão. | 21-12-2026 | `recursos_implementados/rec_026_banco_dados_vazio_padrao.md` |
| Sugestão Contextual de Aliases Declarados na Instrução no Autocomplete SQL | Implementação de Sugestão Contextual de Aliases Declarados na Instrução no Autocomplete SQL. | 21-12-2026 | `recursos_implementados/rec_027_autocomplete_aliases_contextuais.md` |
| Destaque de Sintaxe Semântico e Contextual no Editor SQL | Implementação de Destaque de Sintaxe Semântico e Contextual no Editor SQL. | 21-12-2026 | `recursos_implementados/rec_028_destaque_sintaxe_semantico_sql.md` |
| Coloração de Níveis de Indentação no Editor SQL (Indent-Rainbow) | Implementação de Coloração de Níveis de Indentação no Editor SQL (Indent-Rainbow). | 23-12-2026 | `recursos_implementados/rec_029_coloracao_niveis_indentacao_indent_rainbow.md` |
| Customização do Estilo e Cor do Cursor do Editor SQL por Ambiente da Conexão | Implementação de Customização do Estilo e Cor do Cursor do Editor SQL por Ambiente da Conexão. | 23-12-2026 | `recursos_implementados/rec_030_customizacao_estilo_cor_cursor_editor_sql.md` |
| Suporte a Desfazer (Ctrl+Z) e Refazer (Ctrl+Y) no Editor SQL | Implementação de Suporte a Desfazer (Ctrl+Z) e Refazer (Ctrl+Y) no Editor SQL. | 23-12-2026 | `recursos_implementados/rec_031_suporte_a_desfazer_ctrl_z_e_refazer_ctrl_y_no_edit.md` |
| Layout Configurável do Editor SQL e Grade de Resultados (Vertical, Horizontal e Inversão de Painéis) | Implementação de Layout Configurável do Editor SQL e Grade de Resultados (Vertical, Horizontal e Inversão de Painéis). | 28-12-2026 | `recursos_implementados/rec_032_layout_configuravel_do_editor_sql_e_grade_de_resul.md` |
| Atalho Ctrl+/ para Comentar e Descomentar Linhas no Editor SQL | Implementação de Atalho Ctrl+/ para Comentar e Descomentar Linhas no Editor SQL. | 28-12-2026 | `recursos_implementados/rec_033_atalho_ctrl_para_comentar_e_descomentar_linhas_no.md` |
| Fechamento Automático de Delimitadores e Aspas no Editor SQL (Auto-Close) | Implementação de Fechamento Automático de Delimitadores e Aspas no Editor SQL (Auto-Close). | 28-12-2026 | `recursos_implementados/rec_034_fechamento_automatico_de_delimitadores_e_aspas_no.md` |
| Aviso no Autocomplete SQL quando nenhuma base de dados estiver selecionada | Implementação de Aviso no Autocomplete SQL quando nenhuma base de dados estiver selecionada. | 28-12-2026 | `recursos_implementados/rec_035_aviso_no_autocomplete_sql_quando_nenhuma_base_de_d.md` |
| Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL | Implementação de Criação Automática de Alias de Tabela ao Selecionar Sugestão no Autocomplete SQL. | 28-12-2026 | `recursos_implementados/rec_036_criacao_automatica_de_alias_de_tabela_ao_seleciona.md` |
| Sugestão Automática da Condição `ON` em `JOIN` no Autocomplete SQL | Implementação de Sugestão Automática da Condição `ON` em `JOIN` no Autocomplete SQL. | 28-12-2026 | `recursos_implementados/rec_037_sugestao_automatica_da_condicao_on_em_join_no_auto.md` |
| Execução Sequencial de Instruções (Modo Script no Editor SQL) | Implementação de Execução Sequencial de Instruções (Modo Script no Editor SQL). | 28-12-2026 | `recursos_implementados/rec_038_execucao_sequencial_de_instrucoes_modo_script_no_e.md` |
| Clonar e Mover Linhas por Atalhos de Teclado no Editor SQL | Implementação de Clonar e Mover Linhas por Atalhos de Teclado no Editor SQL. | 28-12-2026 | `recursos_implementados/rec_039_clonar_e_mover_linhas_por_atalhos_de_teclado_no_ed.md` |
| Formatação Automática de Consulta SQL ao Executar (com Opção nas Configurações) | Implementação de Formatação Automática de Consulta SQL ao Executar (com Opção nas Configurações). | 28-12-2026 | `recursos_implementados/rec_040_formatacao_automatica_de_consulta_sql_ao_executar.md` |
| Botão para Limpar ou Fechar a Grade de Resultados da Aba no Editor SQL | Implementação de Botão para Limpar ou Fechar a Grade de Resultados da Aba no Editor SQL. | 28-12-2026 | `recursos_implementados/rec_041_botao_para_limpar_ou_fechar_a_grade_de_resultados.md` |
| Atualização Automática Configurável de Consultas (Auto-Refresh) com Trava Somente Leitura | Implementação de Atualização Automática Configurável de Consultas (Auto-Refresh) com Trava Somente Leitura. | 28-12-2026 | `recursos_implementados/rec_042_atualizacao_automatica_configuravel_de_consultas_a.md` |
| Aviso de Conexão Ativa com Transação Pendente via Notificação do SO | Implementação de Aviso de Conexão Ativa com Transação Pendente via Notificação do SO. | 28-12-2026 | `recursos_implementados/rec_043_aviso_de_conexao_ativa_com_transacao_pendente_via.md` |
| Modos de Efeito Visual do Live Diff no Auto-Refresh (Realce Fixo, Piscar Suave e Variantes) | Implementação de Modos de Efeito Visual do Live Diff no Auto-Refresh (Realce Fixo, Piscar Suave e Variantes). | 28-12-2026 | `recursos_implementados/rec_044_modos_de_efeito_visual_do_live_diff_no_auto_refres.md` |
| Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL | Implementação de Avançar e Recuar Indentação de Linhas por Atalhos de Teclado no Editor SQL. | 29-12-2026 | `recursos_implementados/rec_045_indentacao_linhas_editor_sql.md` |
| Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção) | Implementação de Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção). | 29-12-2026 | `recursos_implementados/rec_046_modos_cursor_grade_resultados.md` |
| Destaque de Valores Iguais na Grade de Resultados | Implementação de Destaque de Valores Iguais na Grade de Resultados. | 29-12-2026 | `recursos_implementados/rec_047_destaque_valores_iguais_grade.md` |
| Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável) | Implementação de Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável). | 29-12-2026 | `recursos_implementados/rec_048_painel_calculo_widget_destacavel.md` |
| Painel de Visualização e Formatação de Valor de Célula | Implementação de Painel de Visualização e Formatação de Valor de Célula. | 29-12-2026 | `recursos_implementados/rec_049_painel_valor_celula.md` |
| Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura | Implementação de Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura. | 29-12-2026 | `recursos_implementados/rec_050_edicao_inline_grade_resultados.md` |
| Comparador Visual de Resultados entre Duas Abas (Diff de Dados) | Implementação de Comparador Visual de Resultados entre Duas Abas (Diff de Dados). | 30-12-2026 | `recursos_implementados/rec_051_comparador_resultados_abas.md` |
| Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados | Implementação de Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados. | 30-12-2026 | `recursos_implementados/rec_052_insercao_duplicacao_exclusao_linhas_grade.md` |
| Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo e Connection String) | Implementação de Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo e Connection String). | 30-12-2026 | `recursos_implementados/rec_053_importacao_de_conexoes_de_outros_clientes_de_sgbd.md` |
| Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão) | Implementação de Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão). | 30-12-2026 | `recursos_implementados/rec_054_exibir_grupo_conexao_tela_principal.md` |
| Grupos de Conexões Colapsáveis no Menu Lateral | Implementação de Grupos de Conexões Colapsáveis no Menu Lateral. | 30-12-2026 | `recursos_implementados/rec_055_grupos_conexoes_colapsaveis_menu_lateral.md` |
| Navegação nas Células da Grade de Resultados pelas Setas do Teclado | Implementação de Navegação nas Células da Grade de Resultados pelas Setas do Teclado. | 31-12-2026 | `recursos_implementados/rec_056_navegacao_teclado_grade_resultados.md` |
| Configuração do Estilo Padrão de Cópia na Grade de Resultados | Implementação de Configuração do Estilo Padrão de Cópia na Grade de Resultados. | 31-12-2026 | `recursos_implementados/rec_057_configuracao_estilo_padrao_copia_grade.md` |
| Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais (Inline ou Modal) | Implementação de Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais (Inline ou Modal). | 02-01-2027 | `recursos_implementados/rec_058_filtragem_rapida_badge_destaque_valores_iguais.md` |
| Modos de Efeito Visual no Destaque de Valores Iguais (Paridade com o Auto-Refresh) | Implementação de Modos de Efeito Visual no Destaque de Valores Iguais (Paridade com o Auto-Refresh). | 02-01-2027 | `recursos_implementados/rec_059_modos_efeito_visual_destaque_valores_iguais.md` |
| [REC-010](recursos_implementados/rec_010_auto_update_github_releases.md) (`RF-015`) | Atualização Automática Multiplataforma (Auto-Update via GitHub Releases): `electron-updater` em Windows/Linux e fluxo híbrido no macOS | 17-12-2026 | [rec_010_auto_update_github_releases.md](recursos_implementados/rec_010_auto_update_github_releases.md) |
| [REC-009](recursos_implementados/rec_009_pagina_configuracoes_sistema.md) (`RF-014`) | Página de Configurações do Sistema: layout GruppeDesktop com busca `Ctrl+F`, categorias Geral, Editor/Formatador, Segurança e Backup | 17-12-2026 | [rec_009_pagina_configuracoes_sistema.md](recursos_implementados/rec_009_pagina_configuracoes_sistema.md) |
| [REC-012](recursos_implementados/rec_012_animacao_abertura_sistema.md) (`RF-017`) | Animação de Abertura do Sistema (Rumo ao Sul • 180°): coreografia 100% React + CSS + SVG, íris losangular, acessibilidade e orquestração no startup | 17-12-2026 | [rec_012_animacao_abertura_sistema.md](recursos_implementados/rec_012_animacao_abertura_sistema.md) |
| [REC-011](recursos_implementados/rec_011_modal_novidades_versao.md) (`RF-016`) | Modal de Novidades da Versão (`WhatsNewModal`): portal offline, histórico por abas, filtros por categoria, detecção automática no startup e automação `sync:whats-new` | 17-12-2026 | [rec_011_modal_novidades_versao.md](recursos_implementados/rec_011_modal_novidades_versao.md) |
| [REC-008](recursos_implementados/rec_008_combobox_banco_dados_conexao.md) (`RF-013`) | Seletor Pesquisável (Combobox) de Banco de Dados no Cadastro de Conexão: campo híbrido com listagem sob demanda para PostgreSQL, MySQL/MariaDB e MSSQL | 17-12-2026 | [rec_008_combobox_banco_dados_conexao.md](recursos_implementados/rec_008_combobox_banco_dados_conexao.md) |
| [REC-007](recursos_implementados/rec_007_explorador_objetos_direita_ocultavel.md) (`RF-012`) | Explorador de Objetos no Painel Lateral Direito Ocultável: layout em 3 colunas, botão e atalho `Ctrl+Shift+O` para ocultar/exibir e persistência local | 17-12-2026 | [rec_007_explorador_objetos_direita_ocultavel.md](recursos_implementados/rec_007_explorador_objetos_direita_ocultavel.md) |
| [REC-004](recursos_implementados/rec_004_menu_lateral_colapsavel.md) (`RF-009`) | Menu Lateral de Conexões Colapsável (Modo Compacto): rail de ícones com indicador de status, `<Tooltip>` informativa, botão recolher/expandir e atalho `Ctrl+B` | 17-12-2026 | [rec_004_menu_lateral_colapsavel.md](recursos_implementados/rec_004_menu_lateral_colapsavel.md) |
| [REC-005](recursos_implementados/rec_005_rodape_tema_dropdown_sistema.md) (`RF-010`) | Rodapé do Menu Lateral com Seletor de Tema (`Clean \| Dark \| Auto`) e Menu Dropdown do Sistema (`Configurações` e `Novidades da Versão`) | 17-12-2026 | [rec_005_rodape_tema_dropdown_sistema.md](recursos_implementados/rec_005_rodape_tema_dropdown_sistema.md) |
| [REC-006](recursos_implementados/rec_006_tema_automatico_horario.md) (`RF-011`) | Modo de Tema Automático por Horário do Dia (`08:00–17:59` Clean e `18:00–07:59` Dark) integrado ao `useThemeStore` com atualização em tempo real | 17-12-2026 | [rec_006_tema_automatico_horario.md](recursos_implementados/rec_006_tema_automatico_horario.md) |
| [REC-001](recursos_implementados/rec_001_tooltips_estilizadas.md) (`RF-006`) | Sistema Unificado de Tooltips Estilizadas (Clean/Dark) com `createPortal`, ajuste automático à viewport, acessibilidade e bloqueio de regressão de `title=` | 17-12-2026 | [rec_001_tooltips_estilizadas.md](recursos_implementados/rec_001_tooltips_estilizadas.md) |
| [REC-002](recursos_implementados/rec_002_identidade_visual_icones.md) (`RF-007`) | Identidade Visual e Conjunto Completo de Ícones do South (Conceito A: SVG, `.ico`, `.icns`, `.png`, System Tray e `SouthLogo`) | 17-12-2026 | [rec_002_identidade_visual_icones.md](recursos_implementados/rec_002_identidade_visual_icones.md) |
| [REC-003](recursos_implementados/rec_003_modo_dev_indicadores.md) (`RF-008`) | Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev): `AppInfo.isDev`, isolamento `South-Dev`, tokens `[data-env="dev"]`, badge `Dev` e sufixo `[Dev]` | 17-12-2026 | [rec_003_modo_dev_indicadores.md](recursos_implementados/rec_003_modo_dev_indicadores.md) |
| RF-001 | Gerenciador de conexões (PostgreSQL, MySQL/MariaDB e MSSQL) com criptografia nativa (safeStorage), SSL/TLS, túnel SSH e teste de conexão | 16-12-2026 | [especificacao_geral_sistema.md](especificacao_geral_sistema.md) |
| RF-002 | Navegador hierárquico de objetos (árvore lazy de schemas, tabelas, views, colunas, índices e triggers) e inspeção de estrutura/DDL para PostgreSQL, MySQL/MariaDB e MSSQL | 16-12-2026 | [especificacao_geral_sistema.md](especificacao_geral_sistema.md) |
| RF-003 | Editor SQL com múltiplas abas, destaque de sintaxe, autocomplete contextual, formatação, trava de Produção, execução por instrução no cursor e cancelamento assíncrono | 16-12-2026 | [especificacao_geral_sistema.md](especificacao_geral_sistema.md) |
| RF-004 | Grade tabular de resultados de consultas com limite de linhas no servidor, tempo de execução, contagem de registros e feedback amigável de erros | 16-12-2026 | [especificacao_geral_sistema.md](especificacao_geral_sistema.md) |
| RF-005 | Alternância entre modo Claro (Clean) e Escuro (Dark) com tokens CSS semânticos, detecção automática do sistema e persistência local | 16-12-2026 | [especificacao_geral_sistema.md](especificacao_geral_sistema.md) |
| REC-013 (`RF-018`) | Seletor de Base de Dados Ativa por Aba do Editor SQL: dropdown por aba com execução isolada em PostgreSQL, MySQL/MariaDB e MSSQL | 18-12-2026 | [rec_013_seletor_base_dados_ativa_aba.md](recursos_implementados/rec_013_seletor_base_dados_ativa_aba.md) |
| REC-014 (`RF-019`) | Controle de Transações por Aba do Editor SQL: Commit/Rollback, modos Auto/Manual/Inteligente, níveis de isolamento, contador e Log de Transações | 18-12-2026 | [rec_014_controle_transacoes_por_aba.md](recursos_implementados/rec_014_controle_transacoes_por_aba.md) |
| REC-015 (`RF-020`) | Proteção Avançada contra Comandos Destrutivos: cobertura por ambiente, `WHERE` tautológico, `WITH`, política configurável e prévia `SELECT COUNT(*)` | 18-12-2026 | [rec_015_protecao_comandos_destrutivos.md](recursos_implementados/rec_015_protecao_comandos_destrutivos.md) |
| REC-016 (`RF-021`) | Autocomplete Contextual Inteligente no Editor SQL: sugestões por cláusula, resolução de aliases, cache sob demanda e blindagem de cursor | 18-12-2026 | [rec_016_autocomplete_contextual_inteligente.md](recursos_implementados/rec_016_autocomplete_contextual_inteligente.md) |
| REC-017 (`RF-022`) | Padrões de Formatação SQL (Clássico e South): estilo South (minúsculas, vírgula à esquerda e espaço em parênteses) integrado a `REC-009` | 18-12-2026 | [rec_017_padroes_formatacao_sql_south.md](recursos_implementados/rec_017_padroes_formatacao_sql_south.md) |
| REC-018 (`RF-023`) | Preferências de Comportamento da Janela: iniciar maximizado, minimizar para a bandeja com menu inteligente de conexões ativas + "Desconectar todas" e memória de geometria/monitor | 19-12-2026 | [rec_018_preferencias_comportamento_janela.md](recursos_implementados/rec_018_preferencias_comportamento_janela.md) |
| REC-019 (`RF-024`) | Instância Única do Aplicativo com Foco na Janela Principal (sem abertura de `.sql` via CLI) | 19-12-2026 | [rec_019_instancia_unica_foco_janela.md](recursos_implementados/rec_019_instancia_unica_foco_janela.md) |
| REC-020 (`RF-025`) | Controle de Zoom Geral da Aplicação (75%–150%, passo 10%) com atalhos, Configurações, persistência e `Ctrl + Scroll` independente na fonte do Editor SQL | 19-12-2026 | [rec_020_controle_zoom_geral_aplicacao.md](recursos_implementados/rec_020_controle_zoom_geral_aplicacao.md) |
| REC-021 (`RF-026`) | Adaptação da Caixa de Palavras-Chave no Autocomplete ao Padrão de Formatação SQL (Modo South) | 21-12-2026 | [rec_021_autocomplete_caixa_palavras_chave_south.md](recursos_implementados/rec_021_autocomplete_caixa_palavras_chave_south.md) |
| REC-022 (`RF-027`) | Busca Parcial e Difusa (Fuzzy Matching) nas Sugestões do Autocomplete SQL | 21-12-2026 | [rec_022_autocomplete_fuzzy_matching.md](recursos_implementados/rec_022_autocomplete_fuzzy_matching.md) |
| REC-023 (`RF-028`) | Indentação Automática Contextual no Editor SQL com Opção nas Configurações | 21-12-2026 | [rec_023_editor_indentacao_automatica_contextual.md](recursos_implementados/rec_023_editor_indentacao_automatica_contextual.md) |

### 8.2 Recursos em Desenvolvimento

| Recurso | Descrição | Status |
|---|---|---|
| — | Nenhum recurso em desenvolvimento no momento | — | — | — |

### 8.3 Recursos Planejados em Pacotes de Atualização

| Branch | Ideias Planejadas | Foco Principal | Status |
|---|---|---|---|
| `feature/pacote-atualizacoes-v1` | `REC-001` a `REC-012` (pacote integral concluído) | Shell do Sistema, Identidade Visual, Auto-Update, Modal de Novidades e Animação de Abertura | ✅ Concluído |
| `feature/pacote-atualizacoes-v2` | `REC-013` a `REC-017` (`IDEIA-008`, `IDEIA-010`, `IDEIA-011`, `IDEIA-020`, `IDEIA-025`) | Editor SQL Pro, Base Ativa por Aba, Transações, Proteção Destrutiva, Autocomplete Contextual e Formatador South | ✅ Concluído |
| `feature/pacote-atualizacoes-v3` | IDEIA-012 (`REC-048`), IDEIA-013 (`REC-046`), IDEIA-014 (`REC-047`), IDEIA-015 (`REC-049`), IDEIA-018 (`REC-051`), IDEIA-021 (`REC-050`), IDEIA-061 (`REC-052`), IDEIA-072 (`REC-053`), IDEIA-073 (`REC-054`), IDEIA-074 (`REC-055`) | Grade de Resultados Pro, Painel de Cálculo/Valor, Modos de Cursor, Highlight, Diff entre Abas, Edição Inline, CRUD de Linhas, Importação de Conexões de Outros SGBDs, Grupo na Tela Principal e Grupos Colapsáveis na Barra Lateral | 🔄 Em Andamento |
| `feature/pacote-atualizacoes-v4` | IDEIA-022, IDEIA-023, IDEIA-024 | Inspetor de Objetos Avançado (Aba Dados, Aba Chaves Unificada e Criação/Edição de Colunas e Chaves com Preview DDL) | 📋 Planejada |
| `feature/pacote-atualizacoes-v5` | IDEIA-016, IDEIA-017, IDEIA-027, IDEIA-028, IDEIA-038 | Produtividade, Paleta de Comandos (Ctrl+K), Histórico/Favoritos, Gerenciador de Scripts SQLite, Customização Visual e Atalhos Customizáveis | 📋 Planejada |
| `feature/pacote-atualizacoes-v6` | `REC-018` a `REC-025` (`IDEIA-031` a `IDEIA-037`, `IDEIA-039`) | Ergonomia Desktop, Shell & Refinamento do Editor SQL (Barra Recolhida, Splitters, Autocomplete South/Fuzzy e Auto-Indent) | ✅ Concluído |
| `feature/pacote-atualizacoes-v7` | IDEIA-040 | Assistente Construtor de Comandos CLI para Bancos de Dados (Shell, Dump, Restore, SSH e base para integração futura com North/Compass) | 📋 Planejada |
| `feature/pacote-atualizacoes-v8` | `REC-026` a `REC-035` (`IDEIA-041` a `IDEIA-050`) | Experiência Avançada do Editor SQL, Layout Configurável e Ergonomia de Conexão (Desfazer/Refazer, Aliases no Autocomplete, Aviso e Seleção Inline de Base no Autocomplete, Destaque Semântico, Indent-Rainbow, Cursor por Ambiente, Layout Vertical/Horizontal, Banco em Branco, Comentário por Atalho (Ctrl+/) e Auto-Close de Delimitadores) | ✅ Concluído |
| `feature/pacote-atualizacoes-v9` | IDEIA-051, IDEIA-052, IDEIA-053, IDEIA-054, IDEIA-055, IDEIA-056, IDEIA-057, IDEIA-058, IDEIA-059, IDEIA-060 | Execução Sequencial de Instruções (Modo Script no Editor SQL), Autocomplete Assistido de `JOIN` (Alias Automático e Condição `ON`), Atalhos de Linha (Clonar/Mover/Excluir), Formatação Automática ao Executar, Auto-Refresh Somente Leitura, Aviso de Transação Pendente via Notificação do SO, Botão Limpar/Recolher Grade de Resultados, Modos de Efeito Visual do Live Diff e Avançar/Recuar Indentação por Atalhos | 🔄 Em Andamento |
| `feature/pacote-atualizacoes-v10` | IDEIA-062, IDEIA-064 (`REC-056`), IDEIA-065 (`REC-058`), IDEIA-066 (`REC-059`), IDEIA-067 (`REC-057`), IDEIA-071 | Grade de Resultados Pro (Fase 2) — Visualização de Registro em Lista Vertical em Widget Destacável, Navegação por Setas e Salto Rápido, Filtragem por Clique na Badge de Valores Iguais, Efeitos Visuais do Destaque de Valores Iguais, Estilo Padrão de Cópia Ctrl+C e Preservação e Decodificação de Campos Binários no Painel de Valor | 🔄 Em Andamento |
| `feature/pacote-atualizacoes-v11` | IDEIA-063, IDEIA-068, IDEIA-069, IDEIA-070 | Editor SQL Pro (Fase 2) & Fluidez Visual — Localizar/Substituir Ctrl+F/Ctrl+H, Ajuste Automático de Alias Linked Rename com Detecção de Colisão, Efeito Gaveta Suave na Grade/Painel Auxiliar e Transições de Tela Customizáveis | 📋 Planejada |
