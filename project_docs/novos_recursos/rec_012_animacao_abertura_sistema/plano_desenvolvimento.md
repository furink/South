---
tipo: plano
rec: REC-012
titulo: Animação de Abertura do Sistema (Rumo ao Sul • 180°)
criado: 2026-12-17
atualizado: 2026-12-17
---
# Plano de Desenvolvimento: Animação de Abertura do Sistema (Rumo ao Sul • 180°)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Utilitários de máquina de estados, preferência local (`south.splash.enabled`) e interpolação azimutal (`180° S`) | Agente | ✅ | — |
| 3 | Componente `SplashScreen.tsx` (SVG inline `south-splash-*`), coreografia CSS e saída em íris losangular | Agente | ✅ | — |
| 4 | Orquestração no `App.tsx` (estado `pronto`, bloqueio de sobreposição com `REC-011` e acessibilidade) | Agente | ✅ | — |
| 5 | Testes unitários no Vitest + validação de `lint`, `typecheck`, `test` e `build` | Agente | ✅ | — |
| 6 | Testes funcionais e homologação | Usuário / Agente | ✅ | — |

## Dependências Técnicas
- `SouthLogo.tsx` (base vetorial do emblema para o traçado animado exclusivo `south-splash-*`).
- `App.tsx` (orquestração com `loadConnections()`, `hydrateTheme()` e `WhatsNewModal`).
- Design System em `src/renderer/styles/tokens.css` (Clean, Dark e Modo Dev).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Colisão de IDs `<linearGradient>` / `<clipPath>` com `<SouthLogo />` do menu lateral | Médio | Utilizar prefixo exclusivo `south-splash-*` com `useId()` no SVG da abertura |
| Flash antes da hora em animações com delay alto ou bloqueio de clique ao sair | Médio | Usar `animation-fill-mode: forwards` em elementos com delay e `pointer-events: none` na fase `.is-exiting` |
| Sobreposição entre animação de abertura e Modal de Novidades (`REC-011`) | Médio | Condicionar exibição automática de `WhatsNewModal` ao encerramento da splash (`!isSplashVisible`) |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-030` em 17-12-2026 e alocado na branch `feature/pacote-atualizacoes-v1`.
- Criado `src/renderer/utils/splashUtils.ts` com persistência em `localStorage` (`south.splash.enabled`), detecção de `prefers-reduced-motion`, atalhos para pular (`Escape`, `Enter`, `Espaço`) e interpolação azimutal travando em `180° S`.
- Criados `src/renderer/components/SplashScreen/SplashScreen.tsx` e `SplashScreen.module.css` (e habilitada tipagem `vite/client` em `src/renderer/env.d.ts`) implementando o Conceito A em 6 atos: plano cartográfico, convergência dos 6 chips (`PostgreSQL`, `MySQL`, `MSSQL`, `SELECT`, `PK`, `SSH`), rosa dos ventos com contador azimutal via `requestAnimationFrame`, gravação do emblema com prefixo `south-splash-*`, assinatura `S · O · U · T · H` e saída em íris losangular (`clip-path: polygon(evenodd, ...)`).
- Integrado no `src/renderer/App.tsx` sincronizado com `loadConnections()`, `hydrateTheme()` e `getAppInfo()`, orquestrando o `WhatsNewModal` (`REC-011`) com `isOpen={isWhatsNewOpen && !showSplash}`.
- Validado com `tests/splashScreen.test.ts` e suíte completa (`lint`, `typecheck`, `test` e `build`).

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_012_animacao_abertura_sistema.md](../../recursos_implementados/rec_012_animacao_abertura_sistema.md)
- **Ideia de Origem:** [IDEIA-030: Animação de Abertura do Sistema — Conceito A ("Rumo ao Sul • 180°")](../../novas_ideias/registro_ideias.md#ideia-030)
- **Requisito Funcional:** [RF-017](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
