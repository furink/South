<div align="center">

<img src="build/icon.svg" alt="Logotipo do South" width="96" height="96" />

# South

**Aplicativo desktop cliente de SGBD leve, rápido e moderno para PostgreSQL, MySQL/MariaDB e SQL Server (MSSQL).**

[![CI — Quality Gates](https://github.com/furink/South/actions/workflows/ci.yml/badge.svg)](https://github.com/furink/South/actions/workflows/ci.yml)
[![Versão](https://img.shields.io/badge/versão-v1.0.0-2563eb.svg)](https://github.com/furink/South/releases)
[![Licença](https://img.shields.io/badge/licença-MIT-10b981.svg)](package.json)
[![Electron](https://img.shields.io/badge/Electron-43.4-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vitest](https://img.shields.io/badge/Vitest-3.1-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev/)
[![Plataformas](https://img.shields.io/badge/plataformas-Windows%20%7C%20macOS%20%7C%20Linux-64748b.svg)](#download-e-instalação)

<p>
  <a href="#sobre-o-south">Sobre</a> •
  <a href="#motores-de-banco-de-dados-suportados">Motores</a> •
  <a href="#principais-recursos">Recursos</a> •
  <a href="#segurança-e-isolamento">Segurança</a> •
  <a href="#arquitetura-e-stack-tecnológica">Arquitetura</a> •
  <a href="#download-e-instalação">Instalação</a> •
  <a href="#executando-localmente-desenvolvimento">Desenvolvimento</a> •
  <a href="#atalhos-de-teclado">Atalhos</a> •
  <a href="#roadmap">Roadmap</a> •
  <a href="#documentação-do-projeto">Documentação</a>
</p>

</div>

---

## Sobre o South

O **South** é um cliente desktop de **Sistema Gerenciador de Banco de Dados (SGBD)** construído com **Electron, React, TypeScript e Zustand**, projetado para entregar os recursos essenciais do dia a dia de desenvolvedores, engenheiros de dados e analistas com foco em **leveza, inicialização ágil e interface polida**.

### Princípios do Produto

- **Leveza e fluidez:** arquitetura nativa em Node.js/Electron sem sobrecarga de JVM, com carregamento sob demanda (*lazy loading*) de objetos e execução assíncrona de consultas.
- **Experiência visual de primeira classe:** Design System consistente com suporte nativo aos modos **Clean** (claro), **Dark** (escuro) e **Auto** (baseado no horário), tipografia `Inter` para interface e `JetBrains Mono` / `Fira Code` para SQL e dados tabulares.
- **Segurança por padrão:** credenciais criptografadas com a API nativa do sistema operacional (`safeStorage`), isolamento rigoroso entre processos Electron e comunicação restrita via `contextBridge`.
- **Linguagem clara e amigável:** mensagens de erro, confirmações e diagnósticos traduzidos para feedback acionável, evitando vazamento de detalhes internos de implementação na interface.

---

## Motores de Banco de Dados Suportados

Toda a comunicação com os SGBDs passa pelo contrato único `DatabaseAdapter`, isolando particularidades de cada dialeto e preparando a base para novos motores em entregas futuras (como SQLite e Oracle) sem reescrever a interface.

| Motor | Driver | SSL/TLS | Túnel SSH | Introspecção Lazy & DDL | Status |
|---|---|:---:|:---:|:---:|:---:|
| **PostgreSQL** | `pg` | ✅ | ✅ | ✅ | Suportado |
| **MySQL / MariaDB** | `mysql2` | ✅ | ✅ | ✅ | Suportado |
| **SQL Server (MSSQL)** | `mssql` | ✅ | ✅ | ✅ | Suportado |

---

## Principais Recursos

### Gerenciador de Conexões
- **Cadastro completo e ágil:** criação, edição, duplicação, remoção, busca e agrupamento visual de conexões por ambiente (**Desenvolvimento**, **Homologação** e **Produção**).
- **Conexões seguras:** suporte nativo a **SSL/TLS** e **Túnel SSH** (`ssh2`) com senha ou chave privada.
- **Diagnóstico de conexão:** botão de teste dedicado com retorno imediato de latência e versão do servidor.
- **Seletor pesquisável de banco de dados:** *combobox* híbrido que lista as bases disponíveis sob demanda diretamente do servidor durante o cadastro ou edição.

### Navegador de Objetos & Inspetor de DDL
- **Painel lateral direito ocultável:** layout em 3 colunas com alternância rápida via botão ou atalho `Ctrl+Shift+O` e estado persistido localmente.
- **Árvore hierárquica sob demanda (*lazy loading*):** exploração de bancos de dados, *schemas*, tabelas, *views*, colunas, chaves, índices e *triggers* com filtro rápido.
- **Inspeção estrutural e DDL:** visualização detalhada dos metadados dos objetos selecionados e geração/cópia do script **DDL** correspondente.

### Editor SQL & Grade de Resultados
- **Múltiplas abas independentes:** abas vinculadas a conexões específicas para consultas paralelas.
- **Produtividade na escrita:** destaque de sintaxe SQL, *autocomplete* contextual (palavras-chave, *schemas*, tabelas e colunas) e formatação automática.
- **Execução flexível e segura:** execute o trecho selecionado, a instrução sob o cursor ou o script completo (`Ctrl+Enter`), com **cancelamento assíncrono** para evitar travamentos no *renderer*.
- **Trava de Produção:** confirmação explícita adicional em conexões marcadas como **Produção** ao executar comandos potencialmente destrutivos (`DROP`, `TRUNCATE` e `DELETE`/`UPDATE` sem cláusula `WHERE`).
- **Grade tabular otimizada:** exibição de resultados com limite de linhas aplicado diretamente no servidor, tempo de execução, contagem de registros e mensagens amigáveis de sucesso ou erro.

### Experiência Visual & Personalização
- **Seletor de tema (`Clean | Dark | Auto`):** alternância instantânea no rodapé da barra lateral, incluindo modo **Auto** por horário do dia (`08:00–17:59` Clean e `18:00–07:59` Dark) com atualização em tempo real.
- **Menu lateral colapsável:** modo compacto em *rail* de ícones com indicadores de status de conexão e atalho `Ctrl+B`.
- **Tooltips unificadas:** sistema próprio de tooltips estilizadas renderizadas via portal (`createPortal`) com ajuste automático à *viewport* nos modos Clean e Dark.
- **Configurações do sistema:** página dedicada com categorias **Geral**, **Editor/Formatador**, **Segurança** e **Backup**, além de busca instantânea via `Ctrl+F`.
- **Modal de Novidades da Versão (`WhatsNewModal`):** histórico offline das releases organizado por abas e filtros por categoria, com abertura automática a cada nova atualização.
- **Animação de abertura (*Splash Screen*):** tela autoral *"Rumo ao Sul • 180°"* em React + CSS + SVG com saída em íris losangular e respeito a `prefers-reduced-motion`.
- **Indicadores de Modo Dev:** em ambiente de desenvolvimento, o aplicativo adota tokens âmbar, badge `Dev`, sufixo `[Dev]` no título e diretório `userData` isolado (`South-Dev`).

### Atualização Automática Multiplataforma
- Verificação e instalação automática de novas versões publicadas no **GitHub Releases** via `electron-updater` no **Windows** e **Linux**, além de fluxo híbrido dedicado no **macOS**.

---

## Segurança e Isolamento

A arquitetura do South separa estritamente interface e acesso a dados sensíveis:

- **Cofre de credenciais (`SecretStore`):** senhas de banco, senhas de túnel SSH e *passphrases* de chaves privadas são cifradas em repouso usando a API `safeStorage` do Electron — nunca gravadas em texto puro em JSON, `localStorage` ou logs.
- **Isolamento de processos Electron:** o *renderer* executa com `contextIsolation: true`, `nodeIntegration: false` e `sandbox: true`, sem acesso a módulos Node nativos (`fs`, `net`, `tls`, `crypto`, `child_process`) nem aos drivers de banco.
- **Ponte IPC tipada (`preload`):** toda comunicação entre interface e núcleo passa por canais explícitos e tipados expostos via `contextBridge`.
- **Introspecção parametrizada:** consultas internas aos catálogos de sistema (`information_schema`, `pg_catalog`, `sys.*`) utilizam parâmetros seguros.

---

## Arquitetura e Stack Tecnológica

```mermaid
flowchart LR
    Renderer["Renderer (React + Vite + Zustand)"]
    Preload["Preload (contextBridge / IPC Tipado)"]
    Main["Main Process (Electron)"]
    Services["ConnectionManager • SecretStore • SshTunnelManager • AutoUpdater"]
    Adapters["DatabaseAdapter Registry"]
    PG["PostgreSQL (pg)"]
    MY["MySQL / MariaDB (mysql2)"]
    MS["SQL Server (mssql)"]

    Renderer <-->|"Canais IPC"| Preload
    Preload <-->|"ipcMain / ipcRenderer"| Main
    Main --> Services
    Services --> Adapters
    Adapters --> PG
    Adapters --> MY
    Adapters --> MS
```

### Tecnologias Principais

| Camada | Tecnologias |
|---|---|
| **Shell Desktop & Build** | Electron `43.4`, `electron-builder` `26.18`, `electron-updater` `6.8` |
| **Interface (UI)** | React `19.2`, Vite `5.4`, Lucide React `0.511`, Tokens CSS (`Clean` / `Dark`) |
| **Gerenciamento de Estado** | Zustand `5.0` (`useConnectionsStore`, `useObjectExplorerStore`, `useQueryTabsStore`, `useSettingsStore`, `useThemeStore`) |
| **Linguagem & Qualidade** | TypeScript `5.9` (modo estrito), ESLint `9.25`, Vitest `3.1` |
| **Drivers & Rede** | `pg` `8.14`, `mysql2` `3.14`, `mssql` `11.0`, `ssh2` `1.16` |

### Estrutura de Diretórios

```text
South/
├── src/
│   ├── main/                 # Processo principal Electron, adaptadores SGBD, SSH, cofre safeStorage e auto-update
│   │   ├── adapters/         # Registry, DDL Builder, Query Serializer, PostgreSQL, MySQL e MSSQL
│   │   ├── connections/      # Gerenciador e repositório de conexões
│   │   ├── security/         # Cofre criptografado de segredos (safeStorage)
│   │   └── ssh/              # Gerenciador de túneis SSH
│   ├── preload/              # Exposição segura e tipada via contextBridge
│   ├── shared/               # Contratos IPC, tipos de banco de dados e dados de releases
│   └── renderer/             # Aplicação React + Vite (componentes, stores Zustand, tokens CSS e utilitários)
├── tests/                    # 23 suítes de testes automatizados com Vitest
├── build/                    # Ícones multiplataforma (.svg, .ico, .icns, .png) e entitlements macOS
├── scripts/                  # Hooks Git, geração de ícones e scripts de validação pré-commit/release
├── project_docs/             # Especificação geral, checklist master, convenções, glossário e releases
└── .github/workflows/        # Pipelines CI (Quality Gates) e Release Multiplataforma
```

---

## Download e Instalação

Os instaladores oficiais para uso final estão disponíveis na página de [GitHub Releases](https://github.com/furink/South/releases):

| Plataforma | Formatos Gerados | Observações |
|---|---|---|
| **Windows** (`x64`) | Instalador NSIS (`.exe`) | Suporte a escolha de diretório de instalação e atualização automática |
| **Linux** (`x64`) | `.AppImage`, `.deb`, `.rpm` | Categoria `Development` com atualização automática via AppImage |
| **macOS** | `.dmg`, `.zip` | Fluxo híbrido de notificação e atualização via GitHub Releases |

---

## Executando Localmente (Desenvolvimento)

### Pré-requisitos
- **Node.js `22+`** e **npm** instalados.

### Passo a passo

```bash
# 1. Clonar o repositório
git clone https://github.com/furink/South.git
cd South

# 2. Instalar as dependências (também configura os hooks locais via prepare)
npm install

# 3. Iniciar em modo de desenvolvimento (Vite na porta 5174 + Electron em Modo Dev)
npm run dev
```

### Scripts Disponíveis

| Script | Finalidade |
|---|---|
| `npm run dev` | Compila o processo Electron e inicia Vite + Electron em modo de desenvolvimento |
| `npm run build` | Gera o bundle de produção do *renderer* (`vite build`) e compila o Electron (`tsc`) |
| `npm run dist` | Executa o build completo e empacota o instalador via `electron-builder` |
| `npm run typecheck` | Valida tipagem TypeScript de *renderer*, *preload*, *main* e testes sem emitir arquivos |
| `npm run lint` | Executa ESLint em `src/` e `tests/` |
| `npm test` | Executa todas as suítes unitárias e de contrato com Vitest (`vitest run`) |
| `npm run test:watch` | Executa o Vitest em modo interativo (*watch*) |
| `npm run audit:docs` | Audita integridade e consistência da documentação em `project_docs/` |
| `npm run audit:links` | Valida links Markdown internos no repositório |
| `npm run audit:frontmatter` | Verifica metadados dos arquivos de recursos |
| `npm run audit:whats-new` | Confere sincronização entre `package.json`, releases e `WhatsNewModal` |
| `npm run release:check` | Executa a bateria de checagem pré-release |

---

## Atalhos de Teclado

> No **macOS**, utilize `Cmd` no lugar de `Ctrl`.

| Atalho | Contexto | Ação |
|---|---|---|
| `Ctrl + Enter` | Editor SQL | Executa a instrução no cursor ou o trecho selecionado |
| `Ctrl + Shift + F` | Editor SQL | Formata a consulta SQL ativa |
| `Ctrl + Espaço` | Editor SQL | Abre as sugestões de *autocomplete* contextual |
| `Ctrl + B` | Janela principal | Recolhe ou expande o menu lateral de conexões |
| `Ctrl + Shift + O` | Janela principal | Oculta ou exibe o Explorador de Objetos à direita |
| `Ctrl + F` | Configurações | Foca o campo de busca instantânea de configurações |

---

## Qualidade, Testes e CI/CD

- **Suítes de Testes (`tests/`):** 23 arquivos de testes cobrindo adaptadores SQL, construtor de DDL, serialização de consultas, gerenciador e repositório de conexões, cofre de credenciais (`safeStorage`), contratos IPC, stores Zustand, atalhos de layout, tooltips, combobox de bancos, *splash screen*, `WhatsNewModal` e `autoUpdater`.
- **Pipeline de CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)):** executado em todos os *pushes* e *pull requests*, validando `lint`, `typecheck`, `test`, `build`, além das auditorias de harness, documentação, *frontmatter* e links.
- **Pipeline de Release ([`.github/workflows/release.yml`](.github/workflows/release.yml)):** acionado por tags `v*`, executa os *quality gates* e gera os artefatos de produção em matriz multiplataforma (`windows-latest`, `ubuntu-latest`, `macos-latest`), criando um *draft release* no GitHub com as notas de `project_docs/releases/`.

---

## Roadmap

Os próximos pacotes de evolução já estruturados no planejamento do projeto incluem:

| Pacote | Foco Principal |
|---|---|
| **`pacote-atualizacoes-v2`** | **Editor SQL Pro:** seletor de base ativa por aba, controle de transações (`Commit`/`Rollback`), proteção avançada contra comandos destrutivos, *autocomplete* contextual inteligente e padrão de formatação South |
| **`pacote-atualizacoes-v3`** | **Grade de Resultados Pro:** painel de cálculo de células selecionadas, modos de cursor (*Padrão*, *Pan* e *Seleção*), destaque de valores iguais, visualizador/formatador de célula (JSON/Data/XML), *diff* entre abas e edição *inline* |
| **`pacote-atualizacoes-v4`** | **Inspetor de Objetos Avançado:** aba *Dados* com filtros híbridos e paginação, aba *Chaves* unificada com navegação por relacionamentos e criação/edição visual de colunas e chaves com *preview* DDL |
| **`pacote-atualizacoes-v5`** | **Produtividade & Personalização:** Paleta de Comandos (`Ctrl+K`), histórico automático de consultas e favoritos (*snippets*), customização visual (*Accent Color*, tipografia, densidade) e atalhos customizáveis |

---

## Documentação do Projeto

Toda a documentação técnica e de produto é mantida em português brasileiro em `project_docs/`:

- [Índice da Documentação](project_docs/INDEX.md)
- [Especificação Geral do Sistema](project_docs/especificacao_geral_sistema.md)
- [Checklist Master (Recursos, Ideias e Correções)](project_docs/checklist_master.md)
- [Convenções do Projeto](project_docs/convencoes.md)
- [Glossário de Termos e Siglas](project_docs/glossario.md)
- [Changelog](CHANGELOG.md)

---

## Contribuição

1. Faça um *fork* do repositório e crie uma *branch* descritiva a partir de `dev`.
2. Implemente suas alterações respeitando o isolamento entre `src/main/`, `src/preload/`, `src/shared/` e `src/renderer/`, bem como os tokens CSS de tema (`Clean`/`Dark`) e o componente oficial `<Tooltip>`.
3. Garanta que todas as validações locais passem antes de abrir o Pull Request:
   ```bash
   npm run lint && npm run typecheck && npm test && npm run build
   ```
4. Abra o Pull Request descrevendo o contexto, as mudanças realizadas e como validar.

---

## Licença

Este projeto é distribuído sob a licença **MIT**. Consulte o campo `"license"` em [`package.json`](package.json) para mais informações.
