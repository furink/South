---
tipo: testes
rec: REC-020
titulo: Controle de Zoom Geral da Aplicação (Atalhos, Configurações e Persistência)
ideia:
  - IDEIA-039
rf:
  - RF-025
status_homologacao: homologado
inicio_testes: 2026-12-19
conclusao_testes: 2026-12-19
atualizado: 2026-12-19
---
# Plano e Registro de Testes: Controle de Zoom Geral da Aplicação (Atalhos, Configurações e Persistência)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática / Lint (`npm run lint`)
- [x] Suíte de Testes (`npm test` — 30 arquivos, 200 testes aprovados, incluindo `tests/zoomUtils.test.ts`)
- [x] Build / Compilação (`npm run build` — renderer Vite e processo principal TypeScript)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Pressionar `Ctrl + +` / `Ctrl + =` (e `Cmd` no macOS) repetidamente. | O zoom global aumenta em passos de `10%` até o limite máximo de `150%`, exibindo o indicador flutuante discreto (`Zoom: 110%`, ..., `Zoom: 150%`) com fade-out automático (~1,4 s). | ✅ Aprovado |
| CT-02 | Pressionar `Ctrl + -` (e `Cmd` no macOS) repetidamente. | O zoom global reduz em passos de `10%` até o limite mínimo de `75%`, exibindo o indicador discreto (`Zoom: 75%`). | ✅ Aprovado |
| CT-03 | Pressionar `Ctrl + 0` (e `Cmd` no macOS). | O zoom global retorna imediatamente para `100%` com indicador `Zoom: 100%`. | ✅ Aprovado |
| CT-04 | Abrir **Configurações → Geral → Zoom da Interface**. | Os botões `−`, leitura percentual, `+` e **Restaurar 100%** funcionam, respeitam os limites `75%`–`150%` e o card é localizado pela busca interna por `zoom`, `escala`, `tamanho`, `interface` e `atalho`. | ✅ Aprovado |
| CT-05 | Definir o zoom para um valor diferente de `100%` (ex.: `120%`), fechar e reabrir o South. | O nível de zoom é restaurado automaticamente logo na abertura da janela, sem salto visual perceptível. | ✅ Aprovado |
| CT-06 | Testar `Tooltip` (`REC-001`), modais e popup de autocomplete (`REC-016`) em `75%` e `150%`. | Elementos permanecem nítidos, alinhados e posicionados corretamente sobre os alvos nos extremos de zoom. | ✅ Aprovado |
| CT-07 | Dentro do Editor SQL, segurar `Ctrl` (ou `Cmd`) e girar a roda do mouse para cima e para baixo. | Apenas o tamanho da fonte do editor varia entre `11 px` e `20 px` (com indicador `Fonte do editor: N px`), sem alterar o zoom global da janela; o novo tamanho é persistido ao reabrir o app. | ✅ Aprovado |
| CT-08 | Em **Configurações → Editor SQL & Formatador → Tipografia do Editor**, verificar o botão de restauração `13 px` e a dica de `Ctrl + rolagem`. | Botão fica desabilitado em `13 px` e restaura o tamanho padrão quando alterado. | ✅ Aprovado |
| CT-09 | Conferir aparência dos controles e do indicador flutuante nos temas **Clean** e **Dark**. | Estilização exclusiva por tokens CSS, sem vazamento de termos técnicos e sem bloquear cliques (`pointer-events: none`). | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 19-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 9 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_020_controle_zoom_geral_aplicacao.md](../../recursos_implementados/rec_020_controle_zoom_geral_aplicacao.md)
- **Ideia de Origem:** [IDEIA-039: Controle de Zoom Geral da Aplicação (Atalhos, Configurações e Persistência)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-039)
- **Requisito Funcional:** [RF-025](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
