---
tipo: plano
rec: REC-030
titulo: Customização do Estilo e Cor do Cursor do Editor SQL por Ambiente da Conexão
criado: 2026-12-23
atualizado: 2026-12-23
---
# Plano de Desenvolvimento: Customização do Estilo e Cor do Cursor do Editor SQL por Ambiente da Conexão

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Tokens CSS (Clean/Dark) e preferências em `useSettingsStore.ts` | Agente | ✅ | — |
| 2 | Helper puro `src/renderer/utils/sqlEditorCursor.ts` e testes em `tests/sqlEditorCursor.test.ts` | Agente | ✅ | — |
| 3 | Camada de cursor customizado e destaque da linha ativa no `SqlEditorPane.tsx` | Agente | ✅ | — |
| 4 | Controles `SearchableSelect`, switches e preview ao vivo em `SettingsModal.tsx` e busca em `settingsSearch.ts` | Agente | ✅ | — |
| 5 | Validação técnica (`lint`, `test`, `build`) e registro do roteiro de homologação | Agente / Usuário | 🔄 | — |

## Dependências Técnicas
- Componentes oficiais existentes no Design System do **South**: `SearchableSelect` e Tooltip oficial.
- Tokens semânticos de ambiente (Dev/Homolog/Prod) em `src/renderer/styles/tokens.css` e animações em `src/renderer/styles/global.css`.
- Store de conexões/abas para leitura do ambiente da conexão vinculada à aba ativa e `src/renderer/components/SqlEditorPane.tsx` (`REC-028`).
- Vitest para testes unitários em `tests/sqlEditorCursor.test.ts`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Descompasso de posição do cursor customizado com rolagem, quebra de linha ou composição IME | Alto | Derivar coordenadas com as mesmas métricas de fonte monoespaçada e offsets de rolagem da camada de texto do editor; manter fallback seguro para cursor nativo (`caret-color`) no modo **Linha** quando aplicável e testar cenários de navegação |
| Ilegibilidade do caractere sob o cursor no estilo **Bloco** | Médio | Aplicar cor de texto contrastante sobre o bloco ou transparência calibrada por tema (Clean e Dark) para preservar leitura imediata do caractere |
| Duplicidade visual entre cursor nativo e cursor customizado | Médio | Ocultar o cursor nativo (`caret-color: transparent`) apenas enquanto a camada customizada estiver ativa e visível; restaurar comportamento limpo ao perder foco ou durante seleção de intervalo |
| Conflito visual com o destaque semântico (`REC-028`) ou faixas do Indent-Rainbow (`REC-029`) | Baixo | Ordenar corretamente as camadas (`z-index`) com `pointer-events: none` e manter destaque da linha ativa com opacidade bem suave |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-045` em 23-12-2026 (Lote 3 — branch `feature/pacote-atualizacoes-v8`).
- A implementação será executada na próxima etapa do fluxo (via `/goal`) em conjunto com o `REC-029`.
- Respeitar integralmente as regras estritas do **South**: zero cores hardcoded, zero `title="..."` nativo e zero `<select>` nativo em `src/renderer/`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_030_customizacao_estilo_cor_cursor_editor_sql.md](../../recursos_implementados/rec_030_customizacao_estilo_cor_cursor_editor_sql.md)
- **Ideia de Origem:** [IDEIA-045: Customização do Estilo e Cor do Cursor do Editor SQL por Ambiente da Conexão](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-045)
- **Requisito Funcional:** [RF-035](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
