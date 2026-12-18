---
tipo: implementado
rec: REC-006
titulo: Modo de Tema Automático por Horário do Dia (Clean/Dark)
ideia:
  - IDEIA-005
rf:
  - RF-011
inicio: 2026-12-17
conclusao: 2026-12-17
---
# Recurso Implementado: Modo de Tema Automático por Horário do Dia (Clean/Dark)

> **Especificação original:** `project_docs/novos_recursos/rec_006_tema_automatico_horario/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_006_tema_automatico_horario/testes.md`  

---

## O que foi desenvolvido
Extensão do gerenciamento de temas do South (`useThemeStore.ts` e `src/shared/ipc.ts`) para suportar a preferência **Auto** além de **Clean** e **Dark** (derivado da `IDEIA-005`), alternando automaticamente entre Clean (`08:00` às `17:59`) e Dark (`18:00` às `07:59`) com atualização em tempo real na virada de horário e ao retornar de suspensão.

## Decisões Técnicas
- **Separação entre preferência e tema efetivo (`src/shared/ipc.ts` e `src/renderer/stores/useThemeStore.ts`):** criado `ThemePreference = ThemeMode | 'auto'` mantendo `preference` distinto do tema resolvido (`theme: 'clean' | 'dark'`), preservando retrocompatibilidade com consumidores de `theme`, `setTheme` e `toggleTheme`.
- **Funções puras determinísticas:** `resolveThemeForDate(date)` e `resolveEffectiveTheme(preference, date)` isolam a regra de faixa horária (`hours >= 8 && hours < 18` → `'clean'`, senão `'dark'`), facilitando testes exatos de borda.
- **Sincronização em tempo real (`src/renderer/App.tsx`):** quando `preference === 'auto'`, um `setInterval` leve (`AUTO_THEME_CHECK_INTERVAL_MS = 60_000`) aliado aos eventos `visibilitychange` e `focus` recalcula imediatamente o tema via `syncAutoTheme()`, com limpeza completa no cleanup.
- **Migração transparente:** preferências salvas anteriormente (`'clean'` ou `'dark'`) continuam válidas sob a chave `south-theme-mode` sem perda de configuração do usuário.

## Resultado Final
Tema automático integrado diretamente ao seletor segmentado `Clean | Dark | Auto` do `REC-005`, reagindo de forma imediata às transições horárias e ao retorno de hibernação/foco.

## Arquivos Principais
- `src/shared/ipc.ts`
- `src/renderer/stores/useThemeStore.ts`
- `src/renderer/App.tsx`
- `tests/themeStore.test.ts`

## Testes
- Validação técnica (`npm run lint`, `npm run typecheck`, `npm test` — 17 arquivos, 69/69 testes incluindo bordas `07:59`, `08:00`, `17:59` e `18:00` — e `npm run build`) aprovada sem erros.
- Homologação funcional (`CT-01` a `CT-05`) aprovada pelo usuário via Escritório Virtual (QA) em 17-12-2026 ([testes.md](../novos_recursos/rec_006_tema_automatico_horario/testes.md)).

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_006_tema_automatico_horario/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_006_tema_automatico_horario/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_006_tema_automatico_horario/testes.md)
- **Ideia de Origem:** [IDEIA-005: Modo de Tema Automático por Horário do Dia (Clean/Dark)](../novas_ideias/registro_ideias.md#ideia-005)
- **Requisito Funcional:** [RF-011](../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
