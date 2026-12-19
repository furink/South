---
tipo: plano
rec: REC-009
titulo: Página de Configurações do Sistema (Layout GruppeDesktop, Geral, Editor/Formatador, Segurança e Backup)
criado: 2026-12-17
atualizado: 2026-12-17
---
# Plano de Desenvolvimento: Página de Configurações do Sistema (Layout GruppeDesktop, Geral, Editor/Formatador, Segurança e Backup)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e arquitetura das categorias e preferências | Agente | ✅ | — |
| 2 | Criação da store `useSettingsStore.ts` com persistência, validação e reset | Agente | ✅ | — |
| 3 | Implementação da tela de Configurações (layout GruppeDesktop, busca `Ctrl+F`, cards e preview ao vivo) e estilos com tokens CSS | Agente | ✅ | — |
| 4 | Integração com menu do rodapé (`ConnectionsSidebar.tsx`), atalho `Ctrl+,`, `App.tsx`, `SqlEditorPane.tsx` e `useThemeStore` | Agente | ✅ | — |
| 5 | Testes unitários (`tests/settingsStore.test.ts`) + validação de `lint`, `typecheck`, `test` e `build` | Agente | ✅ | — |
| 6 | Testes funcionais e homologação | Usuário / Agente | ✅ | — |

## Dependências Técnicas
- `useThemeStore.ts` (`REC-006`), `ConnectionsSidebar.tsx` (`REC-005`), `SqlEditorPane.tsx` e `queryTabsStore.ts`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Preferências corrompidas no `localStorage` quebrarem inicialização | Médio | Validar schema/valores na hidratação aplicando fallback seguro para padrões |
| Acoplamento excessivo antes da entrega do `REC-010` (Auto-Update) | Baixo | Isolar bloco **Atualizações do Aplicativo** com props/callbacks opcionais prontos para `REC-010` |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-026` em 17-12-2026.
- Store `useSettingsStore.ts` criada com envelope versionado (`south.settings.v1`), sanitização defensiva contra payloads corrompidos, reset por seção/global e exportação/importação segura de preferências (sem segredos ou conexões).
- Criado catálogo e busca em `settingsSearch.ts` com normalização sem acentos e realce de trechos (`splitHighlightSegments`), consumido por `SettingsModal.tsx` via atalho `Ctrl+F` e `Ctrl+,`.
- Formatador SQL estendido em `sqlTools.ts` com estilos `classic` e `south` e pré-visualização ao vivo no card do formatador, além de aplicação dinâmica da tipografia via tokens CSS (`--editor-font-family`, `--editor-font-size`, `--grid-font-size`).
- Aviso temporário removido de `ConnectionsSidebar.tsx` e substituído pela abertura real da tela de Configurações.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_009_pagina_configuracoes_sistema.md](../../recursos_implementados/rec_009_pagina_configuracoes_sistema.md)
- **Ideia de Origem:** [IDEIA-026: Página de Configurações do Sistema (Layout GruppeDesktop, Geral, Editor/Formatador, Segurança e Backup)](../../novas_ideias/registro_ideias.md#ideia-026)
- **Requisito Funcional:** [RF-014](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
