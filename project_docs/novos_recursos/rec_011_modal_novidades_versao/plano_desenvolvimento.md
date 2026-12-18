---
tipo: plano
rec: REC-011
titulo: Modal de Novidades da Versão (WhatsNewModal)
criado: 2026-12-17
atualizado: 2026-12-17
---
# Plano de Desenvolvimento: Modal de Novidades da Versão (WhatsNewModal)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Contratos TypeScript e estrutura inicial de `releasesData.ts` | Agente | ✅ | — |
| 3 | Componente visual `WhatsNewModal.tsx` (Portal, abas, filtros, tokens CSS Clean/Dark/Dev) | Agente | ✅ | — |
| 4 | Gatilho automático no boot, persistência `last_seen_version` e integração com menu do rodapé (`REC-005`) | Agente | ✅ | — |
| 5 | Integração dos scripts `sync:whats-new` e `audit:whats-new` no `package.json` e `release:check` | Agente | ✅ | — |
| 6 | Testes unitários no Vitest + validação de `lint`, `typecheck`, `test` e `build` | Agente | ✅ | — |
| 7 | Testes funcionais e homologação | Usuário / Agente | ✅ | — |

## Dependências Técnicas
- `ConnectionsSidebar.tsx` (`REC-005` — item **Novidades da Versão** no menu dropdown do sistema).
- `App.tsx`, `tokens.css`, `global.css` e `.agents/bin/sync_whats_new.mjs`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Descompasso entre `package.json`, `CHANGELOG.md` e `releasesData.ts` | Médio | Integrar `npm run audit:whats-new` ao `release:check` e à auditoria `V8` de `audit:docs` |
| Sobreposição de modais automáticos durante a inicialização | Baixo | Orquestrar abertura de outros modais de boot condicionando-os a `!isWhatsNewOpen` |
| Vazamento de termos técnicos internos nas notas de versão exibidas ao usuário | Médio | Aplicar filtro de seções públicas no parser e validação pelos padrões de escopo interno do `sync_whats_new.mjs` |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-029` em 17-12-2026 e alocado na branch `feature/pacote-atualizacoes-v1`.
- Criados `src/shared/releases.ts`, `src/renderer/components/WhatsNewModal/releasesData.ts` e `src/renderer/utils/whatsNewUtils.ts` com persistência em `localStorage` (`south.last_seen_version`), detecção automática na inicialização e helpers de filtragem/contagem.
- Implementado `src/renderer/components/WhatsNewModal/WhatsNewModal.tsx` via `createPortal(..., document.body)` com acessibilidade (`role="dialog"`, `aria-modal="true"`, `Escape`, backdrop), abas de histórico, card de destaque executivo, filtros por categoria com contadores, rodapé com versão instalada e estilos via tokens CSS em `src/renderer/styles/global.css`.
- Integrado ao menu dropdown do rodapé em `ConnectionsSidebar.tsx` (`onOpenWhatsNew`) substituindo o aviso provisório e montado no `App.tsx` com abertura automática controlada.
- Ajustado `.agents/bin/sync_whats_new.mjs` (resolução da raiz e cutoff `0.0.0`), adicionados `sync:whats-new` e `audit:whats-new` no `package.json` e ativada a auditoria `V8` via `whatsNewFile` em `.agents/nexus.config.json`.
- Validado com `tests/whatsNew.test.ts`, `npm run audit:whats-new`, `npm run lint`, `npm run typecheck`, `npm test` e `npm run build`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_011_modal_novidades_versao.md](../../recursos_implementados/rec_011_modal_novidades_versao.md)
- **Ideia de Origem:** [IDEIA-029: Modal de Novidades da Versão (WhatsNewModal) com Automação de Sincronização](../../novas_ideias/registro_ideias.md#ideia-029)
- **Requisito Funcional:** [RF-016](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
