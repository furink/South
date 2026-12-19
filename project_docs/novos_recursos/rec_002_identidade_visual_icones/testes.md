---
tipo: testes
rec: REC-002
titulo: Identidade Visual e Conjunto Completo de Ícones do South
ideia:
  - IDEIA-004
rf:
  - RF-007
status_homologacao: homologado
inicio_testes: 2026-12-17
conclusao_testes: 2026-12-17
atualizado: 2026-12-17
---
# Plano e Registro de Testes: Identidade Visual e Conjunto Completo de Ícones do South

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática ESLint (`npm run lint` — 0 erros)
- [x] Verificação de Tipos TypeScript (`npm run typecheck` — 0 erros)
- [x] Suíte de Testes Vitest (`npm test` — 16 arquivos, 60/60 testes aprovados, incluindo integridade de ícones)
- [x] Build Completo (`npm run build` — renderer Vite + Electron main)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|---|
| CT-01 | Abrir o aplicativo em modo Dev (`npm run dev`) e observar a `TitleBar` nos modos Clean e Dark | Logotipo oficial do South (Conceito A: azul royal + ponta Sul ciano) exibido nitidamente sem serrilhado | ✅ Aprovado |
| CT-02 | Conferir o ícone da janela na Barra de Tarefas e na alternância `Alt+Tab` | Ícone oficial do South aplicado à janela principal | ✅ Aprovado |
| CT-03 | Conferir a bandeja do sistema (System Tray) e clicar com o botão direito no ícone | Variante simplificada (`16px`/`32px`) nítida na bandeja com menu **Abrir South** e **Sair** funcional | ✅ Aprovado |
| CT-04 | Conferir arquivos gerados em `build/` (`icon.svg`, `icon-tray.svg`, `icon.ico`, `icon.icns`, `icon.png`, `tray-icon*.png`) | Todos os formatos multiplataforma presentes e válidos para empacotamento | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 17-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 4 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_002_identidade_visual_icones.md](../../recursos_implementados/rec_002_identidade_visual_icones.md)
- **Ideia de Origem:** [IDEIA-004: Identidade Visual e Conjunto Completo de Ícones do South](../../novas_ideias/registro_ideias.md#ideia-004)
- **Requisito Funcional:** [RF-007](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
