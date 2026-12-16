# Changelog

Todas as mudanças notáveis do projeto **South** serão documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/),
e este projeto adere ao [Versionamento Semântico](https://semver.org/lang/pt-BR/).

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

[1.0.0]: https://github.com/furink/South/releases/tag/v1.0.0
