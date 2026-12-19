---
tipo: plano
rec: REC-015
titulo: Proteção Avançada contra Comandos Destrutivos e Alterações em Massa
criado: 2026-12-17
atualizado: 2026-12-18
---
# Plano de Desenvolvimento: Proteção Avançada contra Comandos Destrutivos e Alterações em Massa

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | ✅ | — |
| 2 | Expandir `detectDestructiveSql` e criar gerador seguro de prévia `SELECT COUNT(*)` em `src/renderer/utils/sqlTools.ts` | Agente | ✅ | — |
| 3 | Integrar políticas por ambiente/conexão na store (`useQueryTabsStore`), Configurações (`REC-009`) e modal de conexão | Agente | ✅ | — |
| 4 | Atualizar UI do diálogo de confirmação reforçada, bloqueio e ação "Estimar linhas afetadas" | Agente | ✅ | — |
| 5 | Expandir suíte `tests/sqlTools.test.ts` + validar `lint`, `typecheck`, `test` e `build` | Agente | ✅ | — |
| 6 | Testes funcionais e homologação | Usuário / Agente | 🧪 | — |

## Dependências Técnicas
- `src/renderer/utils/sqlTools.ts` (`detectDestructiveSql`).
- `src/renderer/store/useQueryTabsStore.ts` e `src/shared/database.ts`.
- `SettingsModal` (`REC-009`) e formulário de conexão.
- Design System em `src/renderer/styles/tokens.css` (Clean, Dark e Modo Dev).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Conversão incorreta de `UPDATE`/`DELETE` complexo (com `JOIN` ou `WITH`) para `SELECT COUNT(*)` | Médio | Restringir estimativa automática a sintaxes seguras reconhecidas pelo analisador e exibir aviso claro quando a estimativa não puder ser calculada |
| Falso positivo em strings ou comentários com palavras-chave destrutivas | Médio | Analisar exclusivamente tokens reais fora de strings e comentários, validando com casos em `tests/sqlTools.test.ts` |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-011` em 17-12-2026 e alocado na branch `feature/pacote-atualizacoes-v2`.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_015_protecao_comandos_destrutivos.md](../../recursos_implementados/rec_015_protecao_comandos_destrutivos.md)
- **Ideia de Origem:** [IDEIA-011: Proteção Avançada contra Comandos Destrutivos e Alterações em Massa](../../novas_ideias/registro_ideias.md#ideia-011)
- **Requisito Funcional:** [RF-020](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
