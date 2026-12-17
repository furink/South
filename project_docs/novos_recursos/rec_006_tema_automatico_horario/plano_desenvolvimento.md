---
tipo: plano
rec: REC-006
titulo: Modo de Tema Automático por Horário do Dia (Clean/Dark)
criado: 2026-12-17
atualizado: 2026-12-17
---
# Plano de Desenvolvimento: Modo de Tema Automático por Horário do Dia (Clean/Dark)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e definição das regras de horário | Agente | ✅ | — |
| 2 | Extensão de `src/shared/ipc.ts` e `src/renderer/stores/useThemeStore.ts` para `ThemePreference` (`clean \| dark \| auto`) e `resolveThemeForDate` | Agente | ✅ | — |
| 3 | Monitoramento leve em tempo real (`setInterval` + `visibilitychange`) no ciclo de vida da aplicação | Agente | ✅ | — |
| 4 | Atualização de `tests/themeStore.test.ts` com casos de borda + validação de `lint`, `test` e `build` | Agente | ✅ | — |
| 5 | Testes funcionais e homologação | Usuário / Agente | ✅ | — |

## Dependências Técnicas
- `useThemeStore.ts` existente em `src/renderer/stores/`.
- Suíte Vitest existente em `tests/themeStore.test.ts`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Regressão em consumidores que leem `theme` ou `toggleTheme` | Médio | Manter `theme` como tema efetivo (`'clean' \| 'dark'`) e `setThemePreference` explícito |
| Timer ativo sem limpeza ou atraso após suspensão | Baixo | Limpar intervalo no cleanup e também recalcular no evento `visibilitychange` |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-005` em 17-12-2026.
- Estendido `src/shared/ipc.ts` (`ThemePreference = ThemeMode | 'auto'`) e `src/renderer/stores/useThemeStore.ts` com `resolveThemeForDate`, `resolveEffectiveTheme`, `setThemePreference`, `syncAutoTheme` e migração segura do `localStorage`.
- Integrado monitoramento periódico leve (60s) e listeners de `visibilitychange` e `focus` em `src/renderer/App.tsx` quando `preference === 'auto'`.
- Expandida a suíte `tests/themeStore.test.ts` cobrindo bordas (`07:59`, `08:00`, `17:59`, `18:00`), separação `preference` vs `theme` e migração; validações (`lint`, `typecheck`, `test` 69/69 e `build`) e homologação via Escritório Virtual (QA) concluídas em 17-12-2026.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_006_tema_automatico_horario.md](../../recursos_implementados/rec_006_tema_automatico_horario.md)
- **Ideia de Origem:** [IDEIA-005: Modo de Tema Automático por Horário do Dia (Clean/Dark)](../../novas_ideias/registro_ideias.md#ideia-005)
- **Requisito Funcional:** [RF-011](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
