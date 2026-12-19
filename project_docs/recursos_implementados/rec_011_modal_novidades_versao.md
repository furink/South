---
tipo: implementado
rec: REC-011
titulo: Modal de Novidades da Versão (WhatsNewModal)
ideia:
  - IDEIA-029
rf:
  - RF-016
inicio: 2026-12-17
conclusao: 2026-12-17
---
# Recurso Implementado: Modal de Novidades da Versão (WhatsNewModal)

> **Especificação original:** `project_docs/novos_recursos/rec_011_modal_novidades_versao/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_011_modal_novidades_versao/testes.md`  

---

## O que foi desenvolvido
Implementação do **Modal de Novidades da Versão** (`WhatsNewModal`) do South seguindo arquitetura offline em 4 camadas (contratos e dados estáticos empacotados, componente visual em Portal React, gatilho automático no boot com persistência e automação de sincronização/auditoria), derivado da `IDEIA-029`.

## Decisões Técnicas
- **Contratos e fonte de dados offline (`src/shared/releases.ts`, `src/renderer/components/WhatsNewModal/releasesData.ts` e `src/renderer/utils/whatsNewUtils.ts`):** definidos os contratos `TipoItemRelease`, `ItemRelease` e `VersaoRelease`, exportados `VERSAO_ATUAL` e `RELEASES_DATA` empacotados estaticamente e implementados os helpers de detecção no startup (`south.last_seen_version` no `localStorage`), filtragem e contagem por categoria.
- **Componente visual acessível (`src/renderer/components/WhatsNewModal/WhatsNewModal.tsx` e `src/renderer/styles/global.css`):** montado via `createPortal(..., document.body)` com `role="dialog"`, `aria-modal="true"`, fechamento por `Escape` e backdrop, barra de abas de histórico com destaque **Atual**, card de destaque executivo, filtros com contadores (ocultando **Correções** quando zerado), rodapé com versão instalada e estilização exclusiva por tokens CSS para os modos Clean, Dark e Dev.
- **Orquestração e abertura manual (`src/renderer/components/ConnectionsSidebar.tsx` e `src/renderer/App.tsx`):** conectado o item **Novidades da Versão** do menu dropdown do rodapé (`REC-005`) via `onOpenWhatsNew`, substituindo o aviso provisório, e configurada a abertura automática no boot condicionada à versão vista e orquestrada para evitar sobreposição com outros modais de inicialização.
- **Automação de sincronização e Quality Gate (`.agents/bin/sync_whats_new.mjs`, `package.json`, `scripts/release_check.mjs` e `.agents/nexus.config.json`):** ajustada a resolução de raiz e cutoff `0.0.0` do parser, adicionados os scripts `sync:whats-new` e `audit:whats-new` ao `package.json` e ao `release:check`, e ativada a verificação `V8` na auditoria de documentação (`audit:docs`).

## Resultado Final
Modal de Novidades totalmente offline, acessível e aderente aos modos Clean, Dark e Dev, abrindo automaticamente apenas em novas versões e sob demanda pelo menu do rodapé, com integridade validada continuamente contra `package.json`, `CHANGELOG.md` e `project_docs/releases/vX.Y.Z.md`.

## Arquivos Principais
- `src/shared/releases.ts`
- `src/renderer/components/WhatsNewModal/releasesData.ts`
- `src/renderer/components/WhatsNewModal/WhatsNewModal.tsx`
- `src/renderer/utils/whatsNewUtils.ts`
- `src/renderer/components/ConnectionsSidebar.tsx`
- `src/renderer/App.tsx`
- `src/renderer/styles/global.css`
- `package.json`
- `.agents/bin/sync_whats_new.mjs`
- `.agents/nexus.config.json`
- `tests/whatsNew.test.ts`

## Testes
- Validação técnica (`npm run audit:whats-new`, `npm run lint`, `npm run typecheck`, `npm test` — 20 arquivos, 85 testes incluindo `tests/whatsNew.test.ts` — e `npm run build`) aprovada com 0 erros.
- Homologação funcional (`CT-01` a `CT-07`) aprovada pelo usuário via Prancheta QA em 17-12-2026 ([testes.md](../novos_recursos/rec_011_modal_novidades_versao/testes.md)).

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_011_modal_novidades_versao/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_011_modal_novidades_versao/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_011_modal_novidades_versao/testes.md)
- **Ideia de Origem:** [IDEIA-029: Modal de Novidades da Versão (WhatsNewModal) com Automação de Sincronização](../novas_ideias/registro_ideias.md#ideia-029)
- **Requisito Funcional:** [RF-016](../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
