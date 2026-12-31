# Changelog

Todas as mudanças notáveis do projeto **South** serão documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/),
e este projeto adere ao [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [1.6.0] - 2026-12-30

### Adicionado
- **Modos de Operação do Cursor na Grade de Resultados (`REC-046`):** Controle segmentado `[Padrão | Pan | Seleção]`, seleção múltipla, rolagem por arraste (incluindo Pan temporário) e cópia inteligente em Tabela HTML/TSV, `IN (...)`, CSV, JSON, Markdown e `INSERT`.
- **Destaque de Valores Iguais na Grade de Resultados (`REC-047`):** Realce automático de todas as células visíveis iguais à célula selecionada em qualquer coluna, com contador de ocorrências.
- **Painel de Cálculo de Células Selecionadas (`REC-048`):** Painel auxiliar acoplado e destacável com detecção automática de tipo e estatísticas em tempo real (Contagem, Distintos, Soma, Média, Mínimo, Máximo, Mediana, Moda e Nulos).
- **Painel de Visualização e Formatação de Valor de Célula (`REC-049`):** Aba **Valor** no painel auxiliar para inspecionar, formatar, pesquisar e copiar o conteúdo da célula ativa.
- **Edição Inline de Registros na Grade de Resultados (`REC-050`):** Edição direta de células com indicador Editável/Somente Leitura, alterações pendentes antes da gravação, prévia SQL, integração com transações e proteção de Produção.
- **Comparador Visual de Resultados entre Duas Abas (`REC-051`):** Comparação lado a lado de resultados de duas abas com destaque de diferenças, pareamento por índice ou chave, filtro *Somente diferenças* e exportação de resumo.
- **Inserção, Duplicação e Exclusão de Linhas na Grade (`REC-052`):** Manutenção completa de registros diretamente na grade com confirmação em lote e prévia SQL unificada (`DELETE`, `UPDATE` e `INSERT`).
- **Importação de Conexões de Outros Clientes de SGBD (`REC-053`):** Detecção local (como DBeaver), importação de arquivos, `.env`, `docker-compose.yml` e *Connection Strings* com armazenamento seguro de segredos.
- **Exibir o Grupo da Conexão na Tela Principal (`REC-054`):** Selo do grupo no resumo e na sessão ativa, alternância rápida entre conexões do mesmo grupo, cópia de metadados e teste rápido de conectividade.
- **Grupos de Conexões Colapsáveis no Menu Lateral (`REC-055`):** Expansão/recolhimento individual com persistência, indicador de conexões ativas, recolher/expandir todos, auto-expansão na busca, Foco de Grupo (`Alt+Clique`) e Modo Compacto.

### Infraestrutura e Documentação
- Melhorias de usabilidade no painel de lotes do escritório virtual (`GruppeNexus`), adição da skill `auditar-releases`, evolução de `sugerir-versao`/`gerar-changelog` e fluxos guiados por seleção de opções.

## [1.5.0] - 2026-12-29

### Adicionado
- **Criação Automática de Alias de Tabela no Autocomplete (`REC-036`):** Geração automática de aliases em `FROM`/`JOIN` evitando palavras reservadas e colisões, com seleção imediata para edição e formato configurável.
- **Sugestão Automática da Condição `ON` em `JOIN` (`REC-037`):** Sugestão da cláusula `ON` com base nos aliases da instrução, chaves estrangeiras ou heurística de colunas correspondentes.
- **Execução Sequencial de Instruções — Modo Script (`REC-038`):** Execução sequencial (`Ctrl+Shift+Enter`) com suporte a `$$` (PostgreSQL) e `GO` (MSSQL), propagação de `USE <banco>`, resumo clicável, salto para erro, modo Tudo-ou-Nada, Prévia Segura (*Dry-Run*) e retomada.
- **Clonar, Mover e Excluir Linhas por Atalhos (`REC-039`):** Atalhos para clonar (`Ctrl+Alt+↑/↓` / `Shift+Alt+↑/↓`), mover (`Alt+↑/↓`) e excluir (`Ctrl+D` / `Cmd+D`) linhas ou blocos no Editor SQL com histórico atômico.
- **Formatação Automática ao Executar (`REC-040`):** Opção nas Configurações do Editor para formatar automaticamente a seleção ou o script completo em execuções manuais.
- **Limpar ou Fechar Grade de Resultados (`REC-041`):** Botão e atalho (`Ctrl+Shift+L`) para limpar resultados sem afetar o SQL ou transações pendentes, com modo *Foco Total no Editor* e auto-revelação.
- **Atualização Automática de Consultas — Auto-Refresh (`REC-042`):** Monitoramento periódico com trava *allowlist* somente leitura, *backpressure*, pausa automática e destaque visual de alterações (*Live Diff*).
- **Aviso de Transação Pendente no SO (`REC-043`):** Notificações nativas ao perder foco/minimizar com transação aberta, foco direto na aba ao clicar, reforço na bandeja e *badge* persistente na barra de tarefas/dock.
- **Modos de Efeito Visual do Live Diff (`REC-044`):** Cinco modos configuráveis (Fixo, Piscar suave, Flash gradual, Borda discreta e Desativado), pré-visualização ao vivo, alternância rápida, `prefers-reduced-motion` e tooltip **Antes → Depois** com delta numérico.
- **Avançar/Recuar Indentação e Smart Backspace (`REC-045`):** Atalhos `Ctrl+]`/`Ctrl+[` (com fallback ABNT2), `Tab` em blocos multi-linha e `Shift+Tab` usando `indentRainbowStep`, *Snap to Indent Grid*, preservação de linhas vazias em bloco, remoção de `\t` e *Smart Backspace*.

### Infraestrutura e Documentação
- Melhoria no acompanhamento visual do escritório virtual (`GruppeNexus`) durante envios de alterações e atualizações documentais da especificação geral do sistema.

## [1.4.0] - 2026-12-28

### Adicionado
- **Campo Banco de Dados Vazio por Padrão (`REC-026`):** Novas conexões passam a ser criadas sem exigir um banco fixo pré-definido.
- **Autocomplete Contextual de Aliases (`REC-027`):** Reconhecimento de aliases declarados em `FROM`, `JOIN`, subconsultas e CTEs, inserindo `<alias>.` e reabrindo sugestões de colunas.
- **Destaque de Sintaxe Semântico no Editor SQL (`REC-028`):** Realce visual diferenciado para palavras-chave, tabelas, aliases, colunas, ocorrências sob o cursor e aliases não declarados.
- **Coloração de Níveis de Indentação — Indent-Rainbow (`REC-029`):** Faixas suaves em sequência de arco-íris a partir da coluna 0, com passo configurável, controle de intensidade e alerta de desalinhamento.
- **Customização do Estilo e Cor do Cursor por Ambiente (`REC-030`):** Seis estilos de cursor, três modos de piscar, destaque da linha ativa e cor dinâmica por ambiente (Dev, Homolog e Prod).
- **Desfazer (`Ctrl+Z`) e Refazer (`Ctrl+Y`) por Aba (`REC-031`):** Pilha de histórico independente por aba com coalescência de digitação, restauração do cursor/seleção e botões discretos na toolbar.
- **Layout Configurável do Editor SQL e Grade de Resultados (`REC-032`):** Modos Vertical, Horizontal e Horizontal Invertido com proporções independentes, *presets* rápidos, compactação responsiva, *Auto-Stack* e atalho `Ctrl+Alt+L`.
- **Atalho de Comentários no Editor SQL (`REC-033`):** `Ctrl+/` (`Cmd+/`) alterna comentários de linha (`-- `) com suporte ABNT2 e `Ctrl+Shift+/` alterna comentários de bloco (`/* ... */`).
- **Fechamento Automático de Delimitadores e Aspas (`REC-034`):** *Auto-Close* sincronizado com os modos **South** e **Clássico**, crase condicional apenas em MySQL/MariaDB, `Enter` inteligente, *wrap*, *overtype* e `Backspace` pareado.
- **Aviso Orientativo e Seleção Inline de Base no Autocomplete (`REC-035`):** Sinalização **"Selecionar base"** na toolbar, seleção inline da base com recarga automática, sugestões *cross-database* em `FROM`/`JOIN`, supressão com `USE <banco>;` ou qualificador explícito e estados vazios orientativos.

### Corrigido
- **Erro de Banco Inexistente no MSSQL (`BUG-003`):** Correção da mensagem quando o banco informado não existe no servidor, evitando exibi-lo como usuário ou senha inválidos.
- **Ordenação de Conexões no Menu Lateral (`BUG-004`):** Correção da divergência na ordenação entre o modo expandido e o modo recolhido da barra lateral.

### Infraestrutura e Documentação
- Registro formal e painel de acompanhamento de lotes no escritório virtual (`GruppeNexus`), evolução das ferramentas internas de busca/segurança/automação e encerramento documental do pacote v8.

## [1.3.0] - 2026-12-21

### Adicionado
- **Preferências de Comportamento da Janela (`REC-018`):** Opções para iniciar o aplicativo maximizado e minimizar para a bandeja do sistema com persistência.
- **Instância Única com Foco na Janela Principal (`REC-019`):** Garante apenas uma instância em execução, restaurando e focando a janela ativa em novas aberturas.
- **Controle de Zoom Geral da Aplicação (`REC-020`):** Ajuste de zoom por atalhos e pelas Configurações com limites seguros e persistência automática.
- **Adaptação da Caixa de Palavras-Chave no Autocomplete (`REC-021`):** Sugestões de palavras-chave alinhadas ao padrão de formatação SQL configurado (Clássico ou South).
- **Busca Parcial e Difusa no Autocomplete SQL (`REC-022`):** Suporte a *fuzzy matching* nas sugestões do editor SQL para localizar objetos e comandos com menos digitação.
- **Indentação Automática Contextual no Editor SQL (`REC-023`):** Indentação inteligente ao quebrar linhas no editor SQL, configurável nas preferências.
- **Indicador de Ambiente e Tooltip Enriquecida na Barra Recolhida (`REC-024`):** Sinalização visual do ambiente e tooltip completa nas conexões do modo compacto.
- **Redimensionamento de Painéis por Arraste (`REC-025`):** Divisores arrastáveis entre os principais painéis da interface com limites e persistência.

## [1.2.1] - 2026-12-19

### Modificado
- **Pacote de Melhorias do Editor:** Restauração dos recursos e aprimoramentos do editor SQL.

### Corrigido
- **Atualização Automática:** Correção no fluxo de verificação e aplicação de atualizações automáticas.

## [1.2.0] - 2026-12-18

### Adicionado
- **Seletor de Base de Dados Ativa por Aba (`REC-013`):** Alternância independente da base de dados ativa diretamente em cada aba de consulta.
- **Controle de Transações por Aba (`REC-014`):** Controles explícitos de transação por aba para confirmar ou reverter alterações com segurança.
- **Proteção contra Comandos Destrutivos (`REC-015`):** Modal de confirmação dedicado para instruções sensíveis ou potencialmente destrutivas.
- **Autocomplete Contextual Inteligente (`REC-016`):** Sugestões aprimoradas no editor SQL conforme o contexto da consulta e da base ativa.
- **Padrões de Formatação SQL South (`REC-017`):** Regras padronizadas de indentação e legibilidade para formatação automática de SQL.

### Modificado
- **Campos de Seleção Pesquisáveis:** Melhoria na busca e seleção em listas suspensas de configurações e conexões.
- **Estabilidade Geral:** Ajustes de estabilidade no gerenciamento de abas, configurações e execução de consultas.

### Infraestrutura e Documentação
- Ajustes no workflow de build e release multiplataforma e revisão/padronização integral da documentação (`REC-001` a `REC-017`).

## [1.1.0] - 2026-12-17

### Adicionado
- **Tooltips Estilizadas (`REC-001`):** Componente oficial de tooltip estilizado com tokens CSS para os modos Clean e Dark.
- **Identidade Visual e Ícones (`REC-002`):** Novo logotipo e ícones para janela, instalador e bandeja do sistema.
- **Indicadores de Ambiente de Desenvolvimento (`REC-003`):** Sinalização visual dedicada para instâncias em desenvolvimento.
- **Menu Lateral Colapsável (`REC-004`):** Barra lateral de conexões recolhível para ampliar a área de trabalho.
- **Seletor de Tema no Rodapé (`REC-005`):** Dropdown de tema no rodapé com suporte a seguir o sistema operacional.
- **Tema Automático por Horário (`REC-006`):** Alternância automática entre Clean e Dark conforme o horário.
- **Explorador de Objetos Ocultável à Direita (`REC-007`):** Explorador reposicionado à direita com opção de ocultar e exibir.
- **Combobox Pesquisável de Bancos de Dados (`REC-008`):** Seletor pesquisável de bancos no cadastro de conexões.
- **Página de Configurações do Sistema (`REC-009`):** Tela de preferências com busca integrada e aplicação imediata.
- **Atualização Automática (`REC-010`):** Verificação, download e instalação automática via GitHub Releases.
- **Modal de Novidades da Versão (`REC-011`):** Apresentação automática das novidades após atualizações.
- **Animação de Abertura (`REC-012`):** Tela de boas-vindas animada na inicialização do aplicativo.

### Infraestrutura e Documentação
- Workflows de CI/CD no GitHub Actions, hooks de validação (`pre-commit` / `pre-push`) e `README.md` completo.

## [1.0.0] - 2026-12-16

### Adicionado
- **Gerenciador de Conexões (`RF-001`):** Suporte completo a PostgreSQL, MySQL/MariaDB e MSSQL com agrupamento por ambiente, SSL/TLS, túnel SSH, teste de conexão e armazenamento cifrado de credenciais.
- **Navegador de Objetos e DDL (`RF-002`):** Árvore hierárquica sob demanda (*lazy loading*) de esquemas, tabelas, *views*, colunas, índices e *triggers*, com painel de inspeção estrutural e cópia de DDL.
- **Editor SQL (`RF-003`):** Múltiplas abas por conexão, destaque de sintaxe, formatação automática, autocomplete contextual, execução da instrução no cursor ou seleção e cancelamento em andamento.
- **Grade de Resultados (`RF-004`):** Tabela com limite de linhas aplicado diretamente no servidor, métricas de tempo e contagem de registros e mensagens amigáveis de erro.
- **Temas Clean e Dark (`RF-005`):** Alternância instantânea entre tema claro e escuro com tokens CSS semânticos, detecção automática do sistema operacional e persistência local.

### Segurança
- Criptografia nativa de senhas e chaves SSH em repouso via `safeStorage`.
- Isolamento completo entre processos Electron (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`).
- Confirmação adicional em ambiente de Produção para comandos destrutivos (`DROP`, `TRUNCATE` e `DELETE`/`UPDATE` sem `WHERE`).

[1.6.0]: https://github.com/furink/South/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/furink/South/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/furink/South/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/furink/South/compare/v1.2.1...v1.3.0
[1.2.1]: https://github.com/furink/South/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/furink/South/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/furink/South/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/furink/South/releases/tag/v1.0.0
