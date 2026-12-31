---
tipo: testes
rec: REC-023
titulo: Indentação Automática Contextual no Editor SQL com Opção nas Configurações
ideia:
  - IDEIA-037
rf:
  - RF-028
status_homologacao: homologado
inicio_testes: 2026-12-21
conclusao_testes: 2026-12-21
atualizado: 2026-12-21
---
# Plano e Registro de Testes: Indentação Automática Contextual no Editor SQL com Opção nas Configurações

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática / Lint (`npm run lint`) — 0 erros
- [x] Verificação de Tipos (`npm run typecheck`) — 0 erros
- [x] Suíte de Testes Unitários (`npm test` — Vitest: 30 arquivos, 209 testes aprovados)
- [x] Compilação Completa (`npm run build` — `build:renderer` + `build:electron`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Em linha indentada sem `;` ao final (ex.: `    and u.ativo = 1`), pressionar `Enter` | Nova linha inicia com exatamente os mesmos espaços/tabulações da linha superior | ✅ Aprovado |
| CT-02 | Em linha indentada encerrada com `;` (ex.: `    limit 100;` ou `    limit 100;   ` com espaços finais), pressionar `Enter` | Nova linha inicia na coluna `0` (sem herdar indentação anterior) | ✅ Aprovado |
| CT-03 | Em linha sem indentação (com ou sem `;`), pressionar `Enter` | Nova linha inicia na coluna `0` | ✅ Aprovado |
| CT-04 | Com o menu de autocomplete aberto, selecionar uma sugestão e pressionar `Enter` | Confirma a sugestão do autocomplete normalmente, sem inserir quebra de linha indevida | ✅ Aprovado |
| CT-05 | Após inserir quebra de linha indentada com `Enter`, pressionar `Ctrl+Z` e `Ctrl+Y` | Histórico de desfazer e refazer funciona normalmente | ✅ Aprovado |
| CT-06 | Abrir **Configurações → Editor SQL & Formatador** e verificar a opção *"Manter indentação automática ao quebrar linha"* | Nasce ativada por padrão, localizável pela busca (`Ctrl+F`) e com tooltip estilizada (Clean/Dark) | ✅ Aprovado |
| CT-07 | Desativar a opção, recarregar o aplicativo e pressionar `Enter` em uma linha indentada | Preferência persiste desativada e `Enter` volta ao comportamento padrão (coluna `0`) | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 21-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 7 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_023_editor_indentacao_automatica_contextual.md](../../recursos_implementados/rec_023_editor_indentacao_automatica_contextual.md)
- **Ideia de Origem:** [IDEIA-037: Indentação Automática Contextual no Editor SQL com Opção nas Configurações](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-037)
- **Requisito Funcional:** [RF-028](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
