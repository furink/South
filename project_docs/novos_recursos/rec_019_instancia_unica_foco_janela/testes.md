---
tipo: testes
rec: REC-019
titulo: Instância Única do Aplicativo com Foco na Janela Principal
ideia:
  - IDEIA-032
rf:
  - RF-024
status_homologacao: homologado
inicio_testes: 2026-12-19
conclusao_testes: 2026-12-19
atualizado: 2026-12-19
---
# Plano e Registro de Testes: Instância Única do Aplicativo com Foco na Janela Principal

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática / Lint (`npm run lint`)
- [x] Suíte de Testes (`npm test` — 30 arquivos, 200 testes aprovados, incluindo `tests/singleInstance.test.ts`)
- [x] Build / Compilação (`npm run build` — renderer Vite e processo principal TypeScript)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Com o South já aberto, acionar novamente o atalho ou executável do aplicativo no mesmo ambiente. | O novo processo encerra imediatamente sem abrir segunda janela, sem duplicar ícone na bandeja e sem criar novas conexões; a janela existente recebe foco. | ✅ Aprovado |
| CT-02 | Minimizar a janela principal do South e acionar novamente o atalho/executável. | A janela minimizada é restaurada e trazida para o primeiro plano. | ✅ Aprovado |
| CT-03 | Com **Minimizar para a bandeja ao fechar** (`REC-018`) ativado, fechar a janela para ocultá-la na bandeja e acionar novamente o atalho/executável. | A janela oculta na bandeja é reexibida e focada preservando conexões e abas abertas. | ✅ Aprovado |
| CT-04 | Executar uma instância de **Modo Dev** (`REC-003`) simultaneamente com a versão instalada de produção (ou verificar diretórios `userData` distintos). | Ambas as instâncias coexistem isoladas sem bloquear uma à outra. | ✅ Aprovado |
| CT-05 | Confirmar ausência de abertura de `.sql` via CLI neste escopo. | Argumentos de linha de comando contendo caminhos `.sql` são ignorados e não abrem abas (escopo reservado para `IDEIA-038`). | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 19-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 5 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_019_instancia_unica_foco_janela.md](../../recursos_implementados/rec_019_instancia_unica_foco_janela.md)
- **Ideia de Origem:** [IDEIA-032: Instância Única do Aplicativo com Foco na Janela Principal](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-032)
- **Requisito Funcional:** [RF-024](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
