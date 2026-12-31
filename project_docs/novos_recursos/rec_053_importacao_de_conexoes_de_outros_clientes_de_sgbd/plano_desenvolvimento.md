---
tipo: plano
rec: REC-053
titulo: Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo e Connection String)
criado: 2026-12-30
atualizado: 2026-12-30
---
# Plano de Desenvolvimento: Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo e Connection String)

## Estratégia de Execução
Execução Multi-Agente Paralela (`max_depth: 1`, 2 workers com write-set 100% disjunto, revisão cruzada `Autor ≠ Revisor`):
- **Fase 0 (Coordenador):** promoção, documentação, reunião virtual e congelamento do contrato em `src/shared/`.
- **Fase 1 (Paralelo):**
  - **Worker 1 (`AGT-001`):** backend em `src/main/connections/importers/**`, `src/main/connections/connectionManager.ts`, `src/main/index.ts`, `src/preload/index.ts`, `tests/connectionImporters.test.ts`.
  - **Worker 2 (`AGT-005`):** frontend em `src/renderer/utils/connectionImportUtils.ts`, `src/renderer/components/ImportConnectionsModal.tsx`, `src/renderer/components/ConnectionModal.tsx`, `src/renderer/components/ConnectionsSidebar.tsx`, `src/renderer/components/SettingsModal.tsx`, `src/renderer/stores/useConnectionsStore.ts`, `src/renderer/App.tsx`, `src/renderer/styles/global.css`, `tests/connectionImportUtils.test.ts`.
- **Fase 2 (Integração & Auditoria):** mesclagem segura, revisão independente (`AGT-002`), validação (`lint`, `typecheck`, `test`, `build`), auditoria de regras estritas e transição para `🧪 Em Testes`.

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Abertura do lote, promoção da IDEIA-072 e documentação | Coordenador | ✅ | — |
| 2 | Congelamento de contrato em `src/shared/` | Coordenador | ✅ | — |
| 3 | Importers `main`, probe TCP, IPC e testes | AGT-001 | ✅ | — |
| 4 | Modal de importação, Connection String, prompt de senha e testes | AGT-005 | ✅ | — |
| 5 | Integração, revisão cruzada e validação técnica | AGT-002 | ✅ | — |
| 6 | Transição para Em Testes e homologação | Usuário / Agente | 🧪 | — |

## Dependências Técnicas
- Módulo nativo `net` do Node.js (exclusivamente em `src/main/connections/importers/tcpProbe.ts`).
- `dialog` do Electron para seleção de arquivo ou pasta (`CONNECTIONS_IMPORT_PICK_SOURCE`).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Variações de formato em arquivos de clientes de terceiros | Médio | Parsers defensivos com avisos claros e testes unitários por formato |
| Tentativa de importação de cofres de senha externos | Alto | Nunca ler/descriptografar cofres externos; usar prompt de senha sob demanda |
| Travamento da UI por hosts inacessíveis no probe TCP | Médio | Timeout curto (~2s) e concorrência limitada (5) no processo `main` |
| Conflito de escrita entre workers paralelos | Médio | Write-set 100% disjunto com contrato congelado em `src/shared/` |

## Notas de Implementação
- Recurso iniciado a partir da IDEIA-072 (Lote 7 do pacote v3).

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_053_importacao_de_conexoes_de_outros_clientes_de_sgbd.md](../../recursos_implementados/rec_053_importacao_de_conexoes_de_outros_clientes_de_sgbd.md)
- **Ideia de Origem:** [IDEIA-072: Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo e Connection String)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-072)
- **Requisito Funcional:** [RF-058](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
