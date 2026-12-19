---
tipo: especificacao
rec: REC-006
titulo: Modo de Tema Automático por Horário do Dia (Clean/Dark)
ideia:
  - IDEIA-005
rf:
  - RF-011
status: concluido
criado: 2026-12-17
atualizado: 2026-12-17
---
# Especificação: Modo de Tema Automático por Horário do Dia (Clean/Dark)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-005`  
> **Requisito Funcional:** `RF-011`

## Visão Geral
Estender o gerenciamento de tema do South (`src/renderer/stores/useThemeStore.ts`) para suportar o modo **Auto** além de **Clean** e **Dark**, alternando automaticamente o tema efetivo com base na hora local do dispositivo (`08:00` às `17:59` → **Clean**; `18:00` às `07:59` → **Dark**) e reagindo em tempo real à virada de horário e ao retorno de suspensão do sistema.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-011 | Modo de Tema Automático por Horário do Dia (Clean/Dark) | Média |

## Requisitos Técnicos
- **Tipos e Store (`src/shared/ipc.ts` e `src/renderer/stores/useThemeStore.ts`):**
  - Definir `ThemeMode = 'clean' | 'dark'` (tema efetivo aplicado no DOM) e `ThemePreference = 'clean' | 'dark' | 'auto'` (escolha persistida do usuário).
  - Separar na store `preference: ThemePreference` e `theme: ThemeMode` (tema efetivamente resolvido e aplicado ao atributo `data-theme="dark"` no `documentElement`).
  - Exportar função pura `resolveThemeForDate(date?: Date): ThemeMode`:
    - `hours >= 8 && hours < 18` → `'clean'`
    - `hours < 8 || hours >= 18` → `'dark'`
  - Exportar `resolveEffectiveTheme(preference: ThemePreference, date?: Date): ThemeMode`.
- **Atualização em Tempo Real e Retorno de Suspensão (`App.tsx` / `useThemeStore.ts`):**
  - Quando `preference === 'auto'`, iniciar verificação periódica leve (a cada `60_000` ms) e escutar `visibilitychange` (e `focus` da janela) para recalcular o tema efetivo imediatamente quando o relógio cruzar `08:00`/`18:00` ou após retorno de suspensão/hibernação.
  - Garantir limpeza completa de intervalos e listeners quando o modo sair de `'auto'` ou no unmount.
- **Compatibilidade e Persistência:**
  - Migrar de forma transparente preferências antigas (`'clean'` ou `'dark'`) já salvas no `localStorage`.
- **Testes Automatizados (`tests/themeStore.test.ts`):**
  - Cobrir todas as transições de borda (`07:59`, `08:00`, `17:59`, `18:00`), alternância entre `'clean'`, `'dark'` e `'auto'` e persistência.

## Interface / UX
- Integra-se diretamente ao seletor segmentado `Clean | Dark | Auto` do `REC-005` no rodapé da barra lateral.

## Critérios de Aceite
- [x] `useThemeStore` suporta `'clean' | 'dark' | 'auto'` mantendo separação clara entre `preference` e `theme` resolvido.
- [x] Regra de horário `08:00–17:59` (`clean`) e `18:00–07:59` (`dark`) aplicada com atualização automática em tempo real e retorno de suspensão.
- [x] Testes unitários no Vitest cobrindo bordas (`07:59`, `08:00`, `17:59`, `18:00`) e persistência.
- [x] Validações de `npm run lint`, `npm test` e `npm run build` com 0 erros.
- [x] Homologação aprovada pelo usuário.

## Dependências
- Alimenta o seletor segmentado de tema do `REC-005`.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_006_tema_automatico_horario.md](../../recursos_implementados/rec_006_tema_automatico_horario.md)
- **Ideia de Origem:** [IDEIA-005: Modo de Tema Automático por Horário do Dia (Clean/Dark)](../../novas_ideias/registro_ideias.md#ideia-005)
- **Requisito Funcional:** [RF-011](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
