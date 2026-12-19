---
tipo: testes
rec: REC-015
titulo: Proteção Avançada contra Comandos Destrutivos e Alterações em Massa
ideia:
  - IDEIA-011
rf:
  - RF-020
status_homologacao: homologado
inicio_testes: 2026-12-18
conclusao_testes: 2026-12-18
atualizado: 2026-12-18
---
# Plano e Registro de Testes: Proteção Avançada contra Comandos Destrutivos e Alterações em Massa

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática ESLint (`npm run lint`) — 0 erros
- [x] Verificação de Tipos TypeScript (`npm run typecheck`) — 0 erros
- [x] Suíte de Testes Unitários Vitest (`npm test`) — 23 arquivos, 130 testes aprovados (incluindo suíte REC-015 em `tests/sqlTools.test.ts`, `tests/queryTabsStore.test.ts`, `tests/settingsStore.test.ts` e `tests/connectionRepository.test.ts`)
- [x] Compilação React Renderer (`npm run build:renderer`) e Electron Main (`npm run build:electron`) via `npm run build` — build limpo sem erros

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|---|
| CT-01 | Executar `UPDATE` e `DELETE` sem cláusula `WHERE` (incluindo comentários intercalados tentando mascarar filtro) | O diálogo de proteção identifica o risco, classifica a severidade e exibe resumo legível antes de executar | ✅ Aprovado |
| CT-02 | Executar `UPDATE`/`DELETE` com `WHERE` tautológico (`1 = 1`, `true`, `1`, `'a' = 'a'`, `status = 'X' OR 1 = 1`, `NOT false`) e comparar com filtro real (`1 = 1 AND id = 10`) | Condições sempre verdadeiras são interceptadas pela política ativa; filtros reais combinados e literais em strings/comentários executam normalmente sem falso positivo | ✅ Aprovado |
| CT-03 | Executar comandos destrutivos precedidos por `WITH` (CTEs) e scripts com múltiplas instruções (`;` no mesmo bloco) | Todas as instruções do bloco (inclusive dentro de CTEs graváveis ou após `WITH`) são inspecionadas e listadas individualmente no diálogo de segurança | ✅ Aprovado |
| CT-04 | Configurar políticas por ambiente (**Desenvolvimento**, **Homologação**, **Produção**) em **Configurações → Segurança & Banco de Dados** | Cada ambiente respeita independentemente a política escolhida (*Desativado*, *Confirmar execução*, *Confirmação reforçada* ou *Bloquear execução*) e persiste após reiniciar | ✅ Aprovado |
| CT-05 | Sobrescrever a política diretamente na janela de **Nova/Editar Conexão** | Conexão com política individual sobrescrita ignora a regra padrão do ambiente; ao selecionar "Seguir padrão do ambiente", retorna à regra global do ambiente | ✅ Aprovado |
| CT-06 | Acionar **"Estimar linhas afetadas"** no diálogo de confirmação para `DELETE`/`UPDATE` elegível e para comando com `WITH`/`JOIN` | Para comandos elegíveis, executa contagem somente leitura (`SELECT COUNT(*)`) e exibe a quantidade estimada formatada; para sintaxes não elegíveis, informa claramente o motivo | ✅ Aprovado |
| CT-07 | Validar **Confirmação reforçada** (digitar `CONFIRMAR`) e **Bloquear execução** | Em *Confirmação reforçada*, o botão só habilita após digitar `CONFIRMAR`; em *Bloquear execução*, não há opção de confirmar e nenhuma alteração é enviada ao banco | ✅ Aprovado |
| CT-08 | Paridade visual (Clean, Dark e Modo Dev) e tooltips oficiais | Diálogo de proteção, campos de Configurações e modal de conexão utilizam apenas tokens CSS nos três modos visuais, sem vazamento de termos técnicos e com `<Tooltip>` oficial | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
- **Status da Homologação:** ⬜ Aguardando aprovação explícita do usuário

| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 18-12-2026 | Pré-validação automatizada executada após implementação (`lint`, `typecheck`, `test`, `build`) | Todos os 130 testes e validações aprovados sem erros; aguardando homologação funcional | 🧪 Em Testes |
| 18-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 8 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_015_protecao_comandos_destrutivos.md](../../recursos_implementados/rec_015_protecao_comandos_destrutivos.md)
- **Ideia de Origem:** [IDEIA-011: Proteção Avançada contra Comandos Destrutivos e Alterações em Massa](../../novas_ideias/registro_ideias.md#ideia-011)
- **Requisito Funcional:** [RF-020](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
