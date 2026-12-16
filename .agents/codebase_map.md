# Codebase Map (gerado — não editar; `node .agents/bin/nexus.mjs map`)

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
- **Serviços (`src/main/` / `app/Services/` / `app/services/`):** 9 arquivo(s)
- **Componentes React/Vue (`src/` / `resources/`):** 5 arquivo(s)
- **Testes (`tests/`):** 6 arquivo(s)

## Scripts npm

- `build`
- `build:electron`
- `build:renderer`
- `dev`
- `lint`
- `test`
- `test:watch`
- `typecheck`

## Estrutura

- `src/` (20 arq.)
  - `main/` (9 arq.)
    - `adapters/` (4 arq.)
      - adapterRegistry.ts
      - mssqlAdapter.ts
      - mysqlAdapter.ts
      - postgresAdapter.ts
    - `connections/` (2 arq.)
      - connectionManager.ts
      - connectionRepository.ts
    - `security/` (1 arq.)
      - secretStore.ts
    - `ssh/` (1 arq.)
      - sshTunnelManager.ts
    - index.ts
  - `preload/` (1 arq.)
    - index.ts
  - `renderer/` (8 arq.)
    - `components/` (3 arq.)
      - ConnectionModal.tsx
      - ConnectionsSidebar.tsx
      - TitleBar.tsx
    - `stores/` (2 arq.)
      - useConnectionsStore.ts
      - useThemeStore.ts
    - `styles/` (0 arq.)
    - App.tsx
    - env.d.ts
    - main.tsx
  - `shared/` (2 arq.)
    - database.ts
    - ipc.ts
- `tests/` (6 arq.)
  - connectionManager.test.ts
  - connectionRepository.test.ts
  - connectionsStore.test.ts
  - ipcContracts.test.ts
  - secretStore.test.ts
  - themeStore.test.ts
- `project_docs/` (7 arq.)
  - `correcoes/` (1 arq.)
  - `historico_harness/` (0 arq.)
  - `novas_ideias/` (1 arq.)
  - `novos_recursos/` (0 arq.)
  - `planos/` (0 arq.)
  - `recursos_implementados/` (0 arq.)
  - checklist_master.md
  - convencoes.md
  - especificacao_geral_sistema.md
  - glossario.md
  - INDEX.md
- `.agents/` (49 arq.)
  - `crachas/` (9 arq.)
  - `memory/` (2 arq.)
  - `rules/` (2 arq.)
  - `skills/` (21 arq.)
  - `skills-custom/` (0 arq.)
  - `subagentes/` (5 arq.)
  - AGENTS.md
  - AGENTS.project.md
  - codebase_map.md
  - estado.example.json
  - estado.json
  - harness.manifest.json
  - hooks.json
  - inbox.example.json
  - inbox.json
  - nexus.config.json
