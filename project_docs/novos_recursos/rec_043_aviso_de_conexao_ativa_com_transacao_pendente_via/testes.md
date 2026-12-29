---
tipo: testes
rec: REC-043
titulo: Aviso de Conexão Ativa com Transação Pendente via Notificação do SO
ideia:
  - IDEIA-057
rf:
  - RF-048
status_homologacao: homologado
inicio_testes: 2026-12-28
conclusao_testes: 2026-12-28
atualizado: 2026-12-28
---
# Plano e Registro de Testes: Aviso de Conexão Ativa com Transação Pendente via Notificação do SO

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron`)
- [x] Compilação React Renderer (`npm run build:renderer`)
- [x] Análise Estática ESLint (`npm run lint`)
- [x] Testes Unitários Vitest (`npm test` — 47 arquivos, 420 testes aprovados)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Executar alteração em modo autocommit e minimizar/alternar janela | Nenhuma notificação do SO, nenhum badge na barra de tarefas e nenhum alerta na bandeja | ✅ Aprovado |
| CT-02 | Executar alteração com transação manual pendente e sair do foco por > 6s | Exibe notificação nativa do SO em linguagem clara (sem jargões técnicos) e badge na barra de tarefas/dock | ✅ Aprovado |
| CT-03 | Retornar o foco ao aplicativo antes de 6s após minimizar/alternar | Notificação é cancelada e não há disparo indevido (anti-spam) | ✅ Aprovado |
| CT-04 | Repetir CT-02 com conexão de **Produção** | Notificação prioriza a aba de Produção com destaque visual e badge vermelho | ✅ Aprovado |
| CT-05 | Clicar na notificação nativa do SO | Janela volta ao foco, ativa a aba com transação pendente e pulsa os botões **Commit** e **Rollback** por ~2s | ✅ Aprovado |
| CT-06 | Abrir menu da bandeja com transação pendente | Exibe alerta com a quantidade de transações pendentes (indicando quando inclui Produção) | ✅ Aprovado |
| CT-07 | Confirmar ou reverter a transação pendente | Badge na barra de tarefas/dock desaparece e o alerta sai do menu da bandeja | ✅ Aprovado |
| CT-08 | Configurar lembrete periódico (5/15/30 min) e desativar notificação em **Configurações → Segurança & Banco de Dados** | Preferências são persistidas e respeitadas ao sair do foco | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 28-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 8 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_043_aviso_de_conexao_ativa_com_transacao_pendente_via.md](../../recursos_implementados/rec_043_aviso_de_conexao_ativa_com_transacao_pendente_via.md)
- **Ideia de Origem:** [IDEIA-057: Aviso de Conexão Ativa com Transação Pendente via Notificação do SO](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-057)
- **Requisito Funcional:** [RF-048](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
