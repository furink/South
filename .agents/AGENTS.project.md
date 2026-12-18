# Diretrizes Específicas do Projeto — South

Este documento concentra as regras técnicas, arquiteturais e de domínio exclusivas do repositório **South** (camada `Project`, preservada em upgrades do harness).

---

## 1. Contexto do Domínio
- O **South** é um aplicativo desktop cliente de SGBD (PostgreSQL, MySQL/MariaDB e MSSQL no MVP), construído com **Electron + React + Vite + TypeScript + Zustand** e testado com **Vitest**.
- Prioridade absoluta para **leveza**, **responsividade da UI**, **segurança de credenciais** e **qualidade visual** baseada no Design System documentado em `.agents/memory/design_system.md`.

---

## 2. Regras Arquiteturais (Electron & Drivers)
- **Separação estrita de processos:**
  - `src/main/`: processo principal do Electron, adaptadores de banco de dados, túneis SSH, gerenciamento de conexões e armazenamento seguro de credenciais (`safeStorage`).
  - `src/preload/`: exposição mínima e tipada via `contextBridge` (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` sempre que compatível).
  - `src/shared/`: tipos, DTOs e contratos de canais IPC compartilhados entre `main`, `preload` e `renderer`.
  - `src/renderer/`: interface React, stores Zustand e estilos/tokens CSS.
- **Proibido no `renderer`:** importar drivers de banco de dados, módulos nativos Node (`fs`, `net`, `tls`, `crypto`, `child_process`) ou manipular credenciais brutas.
- **Contrato único de adaptadores (`DatabaseAdapter`):** toda operação de banco (conectar, testar, desconectar, listar schemas/objetos, gerar DDL, executar e cancelar queries) deve passar pela abstração de adaptador, isolando especificidades de PostgreSQL, MySQL/MariaDB e MSSQL em módulos dedicados.

---

## 3. Segurança e Proteção de Dados
- **Credenciais:** senhas e chaves privadas SSH nunca devem ser persistidas em texto puro em arquivos JSON, `localStorage` ou logs. Utilizar `safeStorage` do Electron para cifrar segredos em repouso.
- **Consultas internas de introspecção:** sempre usar consultas parametrizadas ao consultar catálogos de sistema (`information_schema`, `pg_catalog`, `sys.*`).
- **Prevenção de operações destrutivas acidentais:** conexões marcadas como Produção devem oferecer sinalização visual clara e confirmação opcional para comandos sem cláusula `WHERE` ou DDL destrutivo (`DROP`, `TRUNCATE`).

---

## 4. Convenções de Código e Qualidade
- **TypeScript estrito:** evitar `any`; tipar explicitamente retornos de canais IPC e payloads de adaptadores.
- **Testes com Vitest:**
  - Testes unitários de adaptadores, parsers/formatadores SQL, gerenciador de conexões e stores Zustand em `tests/`.
  - Comandos oficiais: `npm run lint`, `npm test` (Vitest) e `npm run build`.
- **UI & Design System:** utilizar exclusivamente os tokens CSS definidos em `src/renderer/styles/` (sem cores hardcoded nos componentes) para garantir paridade entre os modos Clean (claro) e Dark (escuro).
- **Tooltips Estilizadas (Regra Estrita):** é proibido utilizar o atributo HTML nativo `title="..."` para tooltips na interface (`src/renderer/`). Todas as tooltips do sistema, sem exceção, devem utilizar o componente oficial de Tooltip do Design System, estilizado exclusivamente com tokens CSS e adaptado aos modos Clean e Dark.
- **Selects Estilizados e Pesquisáveis (Regra Estrita):** é proibido utilizar o elemento HTML nativo `<select>` na interface (`src/renderer/`). Todos os campos de seleção do sistema, sem exceção, devem utilizar o componente oficial `SearchableSelect` (ou `SearchableCombobox` quando houver entrada livre com atualização remota) do Design System, sempre com busca integrada, estilizado exclusivamente com tokens CSS e adaptado aos modos Clean e Dark.
- **Cancelamento e responsividade:** execuções SQL devem suportar cancelamento e limites configuráveis de linhas/paginação para nunca congelar o *renderer*.
