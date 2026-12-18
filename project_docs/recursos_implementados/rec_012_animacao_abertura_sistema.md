---
tipo: implementado
rec: REC-012
titulo: Animação de Abertura do Sistema (Rumo ao Sul • 180°)
ideia:
  - IDEIA-030
rf:
  - RF-017
inicio: 2026-12-17
conclusao: 2026-12-17
---
# Recurso Implementado: Animação de Abertura do Sistema (Rumo ao Sul • 180°)

> **Especificação original:** `project_docs/novos_recursos/rec_012_animacao_abertura_sistema/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_012_animacao_abertura_sistema/testes.md`  

---

## O que foi desenvolvido
Implementação da animação de abertura autoral do South (**Conceito A — "Rumo ao Sul • 180°"**), construída integralmente com React, CSS e SVG inline + um único `requestAnimationFrame` (zero bibliotecas externas de animação), unindo bússola apontada para o Sul e anéis curvos de banco de dados com encerramento em íris losangular (derivado da `IDEIA-030`).

## Decisões Técnicas
- **Máquina de estados e utilitários (`src/renderer/utils/splashUtils.ts`):** implementadas as transições (`aguardando` → `animando` → `saindo`), persistência da preferência em `localStorage` (`south.splash.enabled`), detecção de `prefers-reduced-motion`, atalhos para pular (`Escape`, `Enter`, `Espaço`) e interpolação azimutal travando exatamente em `180° S`.
- **Coreografia visual e blindagem SVG (`src/renderer/components/SplashScreen/SplashScreen.tsx`, `SplashScreen.module.css` e `src/renderer/env.d.ts`):** estruturada a coreografia em 6 atos (plano cartográfico, convergência dos 6 chips `PostgreSQL`, `MySQL`, `MSSQL`, `SELECT`, `PK`, `SSH`, rosa dos ventos com 36 marcações e contador azimutal `tabular-nums`, gravação do emblema com prefixo exclusivo `south-splash-*` via `useId()` evitando colisão com `<SouthLogo />`, assinatura `S · O · U · T · H` e saída em íris losangular via `clip-path: polygon(evenodd, ...)` com `pointer-events: none` e `animation-fill-mode: forwards`).
- **Orquestração na inicialização (`src/renderer/App.tsx`):** sincronização com o carregamento inicial (`loadConnections()`, `hydrateTheme()` e `getAppInfo()`), guarda de visibilidade (`document.visibilityState`) e bloqueio de sobreposição com o Modal de Novidades (`REC-011`) via `isOpen={isWhatsNewOpen && !showSplash}`.

## Resultado Final
Abertura fluida (~3,4 s) e acessível com suporte a `prefers-reduced-motion`, salto imediato por clique ou teclado, preferência desativável (`south.splash.enabled`) preparada para a página de Configurações (`REC-009`) e paridade visual nos modos Clean, Dark e Dev via tokens CSS.

## Arquivos Principais
- `src/renderer/utils/splashUtils.ts`
- `src/renderer/components/SplashScreen/SplashScreen.tsx`
- `src/renderer/components/SplashScreen/SplashScreen.module.css`
- `src/renderer/env.d.ts`
- `src/renderer/App.tsx`
- `tests/splashScreen.test.ts`

## Testes
- Validação técnica (`npm run lint`, `npm run typecheck`, `npm test` — 21 arquivos, 89 testes incluindo `tests/splashScreen.test.ts` — e `npm run build`) aprovada com 0 erros.
- Homologação funcional (`CT-01` a `CT-07`) aprovada pelo usuário via Prancheta QA em 17-12-2026 ([testes.md](../novos_recursos/rec_012_animacao_abertura_sistema/testes.md)).

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_012_animacao_abertura_sistema/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_012_animacao_abertura_sistema/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_012_animacao_abertura_sistema/testes.md)
- **Ideia de Origem:** [IDEIA-030: Animação de Abertura do Sistema — Conceito A ("Rumo ao Sul • 180°")](../novas_ideias/registro_ideias.md#ideia-030)
- **Requisito Funcional:** [RF-017](../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
