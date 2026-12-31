---
tipo: plano
rec: REC-050
titulo: Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura
criado: 2026-12-29
atualizado: 2026-12-29
---
# Plano de Desenvolvimento: Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Promoção da `IDEIA-021` (`REC-050` / `RF-055`), especificação da Fase 1, contratos compartilhados (`database.ts`, `ipc.ts`, `preload`), analisador puro `gridEditability.ts` e testes unitários (`INB-010`) | Agente (`AGT-003`) | ✅ | — |
| 2 | Introspecção de chaves/metadados nos 3 adaptadores (`postgresAdapter`, `mysqlAdapter`, `mssqlAdapter`), `UPDATE` parametrizado com `affectedRows === 1`, integração transacional (`REC-014`) e handler IPC em `src/main/index.ts` (`INB-011`) | Agente (`AGT-004`) | ✅ | — |
| 3 | Camada de UI e store (`useQueryTabsStore`, `ResultsGrid`, `CellValuePanel`), destaque via tokens CSS Clean/Dark, **Definir como NULL**, reversão granular, modal **Ver SQL**, confirmação em Produção (`REC-015`) e guarda contra perda acidental (`INB-012`) | Agente (`AGT-001` / `AGT-005`) | ✅ | — |
| 4 | Validação final (`lint`, `test`, `build`), transição para `🧪 Em Testes`, roteiro `testes.md` e sincronização de documentação (`INB-013`) | Agente (`AGT-002`) | ✅ | — |
| 5 | Homologação explícita pelo usuário (`INB-014`) | Usuário / Agente | ⬜ | — |

## Dependências Técnicas
- `src/shared/database.ts`, `src/shared/ipc.ts` e `src/shared/gridEditability.ts`.
- `src/preload/index.ts` (exposição tipada com `sandbox: true`, sem imports relativos de runtime).
- Adaptadores `src/main/adapters/postgresAdapter.ts`, `mysqlAdapter.ts` e `mssqlAdapter.ts` e `src/main/index.ts`.
- Store `src/renderer/stores/useQueryTabsStore.ts` e componentes `ResultsGrid.tsx`, `CellValuePanel.tsx`, `Tooltip.tsx` e `SearchableSelect.tsx`.
- Tokens semânticos em `src/renderer/styles/tokens.css` e estilos em `src/renderer/styles/global.css`.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Atualização acidental de múltiplas linhas ou de linha incorreta por ausência de chave única | Alto | Exigir `PK` ou `UNIQUE` completo no resultado (incluindo `R_E_C_N_O_`), executar `UPDATE` parametrizado e validar `affectedRows === 1` por registro com rollback integral em erro |
| Falsos positivos na identificação de editabilidade em SQL complexo (`CTE`, `JOIN`, `UNION`, agregações, `VIEW`) | Alto | Analisador léxico/estrutural conservador em `gridEditability.ts`, ignorando strings/comentários, distinguindo nível raiz de subconsultas e exigindo validação de metadados reais da tabela base |
| Perda de alterações pendentes ao fechar aba, re-executar consulta ou trocar de base | Médio | Implementar guarda explícita com confirmação sempre que houver pendências em *staging* local |
| Vazamento de termos técnicos ou controles HTML nativos na interface | Baixo | Centralizar mensagens de motivo em português funcional no analisador, usar exclusivamente `Tooltip.tsx` e `SearchableSelect.tsx` e tokens CSS Clean/Dark |
| Regressão em `sandbox: true` no preload ao adicionar novo canal IPC | Médio | Usar apenas `import type` em `src/preload/index.ts` e manter cobertura em `tests/ipcContracts.test.ts` |

## Notas de Implementação
- Escopo restrito exclusivamente à **Fase 1** (`IDEIA-021`, Lote 4 da branch `feature/pacote-atualizacoes-v3`). Operações de inserção, duplicação e exclusão de linhas ficam isoladas na **Fase 2** (`IDEIA-061`, Lote 6).
- O analisador `src/shared/gridEditability.ts` é compartilhado e puro para ser reaproveitado diretamente pelos adaptadores em `INB-011`, pela store/UI em `INB-012` e futuramente pela `IDEIA-061` (Lote 6) e `IDEIA-022` (Aba "Dados" no Inspetor de Tabela).
- Para manter paridade com `tsconfig.electron.json` e `SouthApi` exaustivo em `src/preload/index.ts`, o canal `QUERY_APPLY_GRID_EDITS` é declarado e espelhado no preload já em `INB-010`, cabendo à `INB-011` registrar o handler `ipcMain.handle` e implementar o método nos adaptadores.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_050_edicao_inline_grade_resultados.md](../../recursos_implementados/rec_050_edicao_inline_grade_resultados.md)
- **Ideia de Origem:** [IDEIA-021: Edição Inline de Registros na Grade de Resultados com Indicador Editável/Somente Leitura](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-021)
- **Requisito Funcional:** [RF-055](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
