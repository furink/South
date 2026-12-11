# Codebase Map (gerado — não editar; `node .agents/bin/nexus.mjs map`)

## Comandos da Stack (`lint` / `test` / `build`)

- **Stack ativa:** `node-typescript`
- **lint:** `npm run lint`
- **test:** `npm test`
- **build:** `npm run build`

## Perfil Técnico (Scanner Nível 0)

### Stack & Versões
- Stack configurada: `node-typescript` (sem manifestos específicos adicionais na raiz).

### Base de UI & Design System
- **Pastas de UI / Layouts / Componentes:** `src/renderer/`

### Inventário Estrutural
- Estrutura enxuta / genérica (consulte a árvore em `## Estrutura` abaixo).

## Estrutura

- `src/` (0 arq.)
  - `renderer/` (0 arq.)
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
