---
tipo: especificacao
rec: REC-011
titulo: Modal de Novidades da Versão (WhatsNewModal)
ideia:
  - IDEIA-029
rf:
  - RF-016
status: concluido
criado: 2026-12-17
atualizado: 2026-12-17
---
# Especificação: Modal de Novidades da Versão (WhatsNewModal)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-029`  
> **Requisito Funcional:** `RF-016`

## Visão Geral
Implementar o **Modal de Novidades da Versão** (`WhatsNewModal`) do South seguindo arquitetura offline em 4 camadas, sem depender de chamadas externas e com sincronização automatizada junto ao lançamento de novas versões:

```text
project_docs/releases/vX.Y.Z.md (ou CHANGELOG.md)
        │
        ▼  [npm run sync:whats-new] (parser automático + filtro de escopo)
src/renderer/components/WhatsNewModal/releasesData.ts  (VERSAO_ATUAL + RELEASES_DATA)
        │
        ├──► [npm run audit:whats-new] (Quality Gate: valida vs package.json + sem vazamento interno)
        │
        ▼
App.tsx  ──► compara VERSAO_ATUAL com last_seen_version (configuração persistida + localStorage)
        │
        ▼
WhatsNewModal.tsx (React Portal + histórico de versões + filtros por categoria)
```

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-016 | Modal de Novidades da Versão (`WhatsNewModal`) offline com histórico, filtros, abertura automática por versão e automação de sincronização | Média |

## Requisitos Técnicos
- **Camada 1 — Contratos TypeScript e Fonte de Dados Offline:**
  - Definir os tipos `TipoItemRelease` (`'recurso' | 'melhoria' | 'correcao'`), `ItemRelease` (`tipo`, `titulo`, `descricao`, `detalhe?`) e `VersaoRelease` (`versao`, `data` em `DD-MM-YYYY`, `titulo`, `destaque`, `itens`) em `src/shared/releases.ts` (ou módulo de tipos compartilhado).
  - Criar `src/renderer/components/WhatsNewModal/releasesData.ts` exportando `VERSAO_ATUAL` (sincronizada com `package.json`) e `RELEASES_DATA: VersaoRelease[]` (ordenado da versão mais recente para a mais antiga), empacotados estaticamente no bundle.
- **Camada 2 — Componente Visual (`src/renderer/components/WhatsNewModal/WhatsNewModal.tsx`):**
  - Montar via `createPortal(..., document.body)` para escapar de contextos de `overflow`/`z-index`.
  - Acessibilidade completa: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, fechamento por tecla `Escape` e clique no backdrop.
  - **Navegação de histórico:** barra horizontal com abas para todas as versões de `RELEASES_DATA`, destacando a versão vigente com a tag **"Atual"** (`rel.versao === VERSAO_ATUAL`), suporte à prop opcional `initialVersion` e reset automático do filtro para `'todos'` ao abrir ou trocar de versão.
  - **Conteúdo estruturado:**
    1. Card de destaque executivo exibindo `titulo` e `destaque` da versão selecionada.
    2. Filtros por categoria com contadores: `Todos`, `Recursos`, `Melhorias` e `Correções` (exibir `Correções` apenas quando a versão possuir ao menos 1 item `'correcao'`).
    3. Lista de cards com badge colorido por tipo (`Novo Recurso`, `Melhoria`, `Correção`), `titulo`, `descricao` e `detalhe` opcional.
    4. Rodapé exibindo `Versão instalada: v{VERSAO_ATUAL}` e ações de fechamento (**Fechar** / **Entendido**).
- **Camada 3 — Gatilho Automático, Persistência e Orquestração (`src/renderer/App.tsx` e `ConnectionsSidebar.tsx`):**
  - **Detecção no startup:** consultar a última versão visualizada persistida (configuração persistida do aplicativo via IPC quando disponível, com fallback para `localStorage` sob chave `south.last_seen_version`), abrindo o modal automaticamente apenas quando `!lastSeen || lastSeen !== VERSAO_ATUAL`.
  - **Persistência ao dispensar (`handleDismiss`):** ao fechar pelo botão, `Escape` ou clique no backdrop, gravar `VERSAO_ATUAL` simultaneamente em `localStorage` e na persistência de configurações do aplicativo (quando disponível).
  - **Abertura manual sob demanda:** conectar o item **Novidades da Versão** no menu dropdown do sistema em `ConnectionsSidebar.tsx` (`REC-005`) ao callback de abertura do modal, removendo o aviso provisório `"Em breve: Novidades da versão"`.
  - **Orquestração de modais no boot:** condicionar eventuais modais automáticos de inicialização a `!isWhatsNewOpen` para evitar sobreposição.
- **Camada 4 — Automação de Sincronização e Quality Gate (`package.json` e `.agents/bin/sync_whats_new.mjs`):**
  - Integrar os scripts `sync:whats-new` (`node .agents/bin/sync_whats_new.mjs --sync`) e `audit:whats-new` (`node .agents/bin/sync_whats_new.mjs --check`) ao `package.json`, `scripts/release_check.mjs` e fluxos de integração contínua.
  - Garantir aderência à regra `V8` de `audit:docs`: `VERSAO_ATUAL` idêntica à `version` de `package.json`, versão vigente como primeiro item de `RELEASES_DATA`, ordenação decrescente, correspondência com `project_docs/releases/vX.Y.Z.md` / `CHANGELOG.md` e bloqueio de termos técnicos internos na UI.
- **Testes (`tests/`):**
  - Cobrir contratos/helpers de filtragem por categoria, comparação de `last_seen_version`, lógica de exibição condicional de abas/filtros e verificações do script de sincronização/auditoria no Vitest.

## Interface / UX
- Estilizado exclusivamente com tokens CSS em `src/renderer/styles/tokens.css` e `src/renderer/styles/global.css`, garantindo paridade total entre os modos Clean, Dark e Dev (`REC-003`) sem cores hardcoded.
- Proibido o uso do atributo HTML nativo `title=`; utilizar exclusivamente `<Tooltip>` (`REC-001`) quando necessário.
- Blindagem estrita de detalhes técnicos na UI: todos os textos exibidos no modal devem ser redigidos em linguagem corporativa e funcional voltada ao usuário final.

## Critérios de Aceite
- [x] Tipos e dados offline em `src/renderer/components/WhatsNewModal/releasesData.ts` criados e alinhados ao `package.json`.
- [x] Componente `WhatsNewModal.tsx` renderizado via `createPortal` com abas de histórico, destaque executivo, filtros com contadores, acessibilidade e tokens CSS.
- [x] Abertura automática apenas quando `last_seen_version !== VERSAO_ATUAL`, com persistência ao dispensar e orquestração `!isWhatsNewOpen` no boot.
- [x] Item **Novidades da Versão** no menu dropdown do rodapé (`REC-005`) abrindo o modal manualmente.
- [x] Scripts `npm run sync:whats-new` e `npm run audit:whats-new` operacionais e passando na auditoria `V8`.
- [x] Validações de `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` com 0 erros.
- [x] Homologação aprovada pelo usuário.

## Dependências
- `REC-001` (`Tooltip`), `REC-003` (Modo Dev), `REC-005` (Menu dropdown do rodapé em `ConnectionsSidebar.tsx`) e `REC-010` (Auto-Update, complementar para fechamento do fluxo de atualização).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_011_modal_novidades_versao.md](../../recursos_implementados/rec_011_modal_novidades_versao.md)
- **Ideia de Origem:** [IDEIA-029: Modal de Novidades da Versão (WhatsNewModal) com Automação de Sincronização](../../novas_ideias/registro_ideias.md#ideia-029)
- **Requisito Funcional:** [RF-016](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
