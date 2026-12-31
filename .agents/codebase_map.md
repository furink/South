# Codebase Map (gerado — não editar; `npm run harness:map`)

## Comandos da Stack (`lint` / `test` / `build`)

- **Stack ativa:** `node-typescript`
- **lint:** `npm run lint`
- **test:** `npm test`
- **build:** `npm run build`

## Perfil Técnico (Scanner Nível 0)

### Stack & Versões
- **Ecossistema JS/TS (`package.json`):** Electron `43.4.0`, React `^19.2.8`, TypeScript `^5.9.3`
- **Bundler / Assets:** Vite `^5.4.21`
- **Dados & Persistência:** PostgreSQL/DBAL, MySQL

### Base de UI & Design System
- **Frameworks UI/CSS:** React
- **Configurações & Tokens Visuais:** `src/renderer/styles/tokens.css`, `vite.config.ts`
- **Pastas de UI / Layouts / Componentes:** `src/renderer/`, `src/renderer/components/`

### Inventário Estrutural
- **Serviços (`src/main/` / `app/Services/` / `app/services/`):** 30 arquivo(s)
- **Componentes React/Vue (`src/` / `resources/`):** 28 arquivo(s)
- **Testes (`tests/`):** 61 arquivo(s)

## Scripts npm

- `agt:status`
- `audit:docs`
- `audit:frontmatter`
- `audit:harness`
- `audit:links`
- `audit:whats-new`
- `build`
- `build:electron`
- `build:renderer`
- `dev`
- `dist`
- `escritorio`
- `harness:estrategia`
- `harness:guard`
- `harness:loop`
- `harness:lotes`
- `harness:map`
- `harness:outline`
- `harness:safepoint`
- `harness:search`
- `harness:snapshot`
- `icons:generate`
- `lint`
- `migrar:titulo`
- `nexus`
- `nexus:ralph`
- `pre-commit`
- `pre-push`
- `pre:release`
- `prepare`
- `proximo-id`
- `ralph:progress`
- `rec:concluir`
- `rec:esforco`
- `rec:promover`
- `rec:testar`
- `rec:testes`
- `release:check`
- `sync:correcoes`
- `sync:harness`
- `sync:ideias`
- `sync:links-recursos`
- `sync:links-releases`
- `sync:status`
- `sync:whats-new`
- `test`
- `test:frontmatter`
- `test:watch`
- `typecheck`

## Estrutura

- `src/` (106 arq.)
  - `main/` (30 arq.)
    - `adapters/` (8 arq.)
      - adapterRegistry.ts
      - ddlBuilder.ts
      - gridUpdateBuilder.ts
      - mssqlAdapter.ts
      - mysqlAdapter.ts
      - postgresAdapter.ts
      - querySerializer.ts
      - transactionUtils.ts
    - `connections/` (12 arq.)
      - `importers/` (10 arq.)
      - connectionManager.ts
      - connectionRepository.ts
    - `security/` (1 arq.)
      - secretStore.ts
    - `ssh/` (1 arq.)
      - sshTunnelManager.ts
    - appEnvironment.ts
    - autoUpdater.ts
    - calcWidgetManager.ts
    - index.ts
    - singleInstance.ts
    - transactionAlerts.ts
    - valueWidgetManager.ts
    - windowPreferences.ts
  - `preload/` (1 arq.)
    - index.ts
  - `renderer/` (69 arq.)
    - `components/` (27 arq.)
      - `SplashScreen/` (1 arq.)
      - `WhatsNewModal/` (2 arq.)
      - (24 arquivos)
    - `stores/` (5 arq.)
      - useConnectionsStore.ts
      - useObjectExplorerStore.ts
      - useQueryTabsStore.ts
      - useSettingsStore.ts
      - useThemeStore.ts
    - `styles/` (0 arq.)
    - `utils/` (34 arq.)
      - (34 arquivos)
    - App.tsx
    - env.d.ts
    - main.tsx
  - `shared/` (6 arq.)
    - connectionStringParser.ts
    - database.ts
    - gridEditability.ts
    - ipc.ts
    - releases.ts
    - zoom.ts
- `tests/` (61 arq.)
  - (61 arquivos)
- `project_docs/` (245 arq.)
  - `correcoes/` (1 arq.)
  - `historico_harness/` (4 arq.)
  - `novas_ideias/` (4 arq.)
  - `novos_recursos/` (167 arq.)
  - `planos/` (2 arq.)
  - `recursos_implementados/` (55 arq.)
  - `releases/` (7 arq.)
  - checklist_master.md
  - convencoes.md
  - especificacao_geral_sistema.md
  - glossario.md
  - INDEX.md
- `.agents/` (53 arq.)
  - `crachas/` (9 arq.)
  - `logs/` (0 arq.)
  - `memory/` (2 arq.)
  - `rules/` (2 arq.)
  - `skills/` (23 arq.)
  - `skills-custom/` (0 arq.)
  - `subagentes/` (5 arq.)
  - AGENTS.md
  - AGENTS.project.md
  - codebase_map.md
  - estado.example.json
  - estado.json
  - handoff.json
  - harness.manifest.json
  - hooks.json
  - inbox.example.json
  - inbox.json
  - nexus.config.json
  - ralph_prompt.md
