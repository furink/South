---
tipo: testes
rec: REC-009
titulo: Página de Configurações do Sistema (Layout GruppeDesktop, Geral, Editor/Formatador, Segurança e Backup)
ideia:
  - IDEIA-026
rf:
  - RF-014
status_homologacao: homologado
inicio_testes: 2026-12-17
conclusao_testes: 2026-12-17
atualizado: 2026-12-17
---
# Plano e Registro de Testes: Página de Configurações do Sistema (Layout GruppeDesktop, Geral, Editor/Formatador, Segurança e Backup)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática ESLint (`npm run lint`) — 0 erros
- [x] Verificação de Tipos TypeScript (`npm run typecheck`) — 0 erros
- [x] Suíte de Testes Unitários (`npm test` — 22 arquivos, 99 testes) — 100% aprovados
- [x] Build de Produção (`npm run build`: `vite build` + `tsc -p tsconfig.electron.json`) — 0 erros

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Abertura pelo menu dropdown do rodapé | Clicar no ícone/versão do rodapé → **Configurações** abre a tela dedicada sem exibir aviso temporário | ✅ Aprovado |
| CT-02 | Atalhos globais `Ctrl+,` (`Cmd+,`) e `Escape` | Pressionar `Ctrl+,` abre/alterna a tela de Configurações e `Escape` fecha a janela (ou limpa busca se houver texto no campo focado) | ✅ Aprovado |
| CT-03 | Navegação categorizada e layout GruppeDesktop | As 4 categorias (**Geral**, **Editor SQL & Formatador**, **Segurança & Banco de Dados**, **Dados & Backup**) alternam o conteúdo com indicador lateral ativo | ✅ Aprovado |
| CT-04 | Busca em tempo real (`Ctrl+F`) com destaque | Pressionar `Ctrl+F` foca o campo de busca; digitar termos filtra categorias/cards com contagem e destaque visual dos trechos | ✅ Aprovado |
| CT-05 | Indicador *"Salvo automaticamente"* e persistência | Alterar qualquer preferência exibe o pulso de salvamento automático e mantém o valor após reiniciar o app | ✅ Aprovado |
| CT-06 | Seção Geral (Tema, Inicialização e Atualizações) | Trocar tema (`Clean`/`Dark`/`Auto`) reflete na hora; toggles de abertura/novidades/atualizações persistem normalmente | ✅ Aprovado |
| CT-07 | Seção Editor SQL & Formatador (fonte, limite e preview) | Trocar fonte, tamanho, limite padrão de linhas e estilo (**Clássico** vs **South**) atualiza o preview ao vivo, o `SqlEditorPane` e novas abas | ✅ Aprovado |
| CT-08 | Seção Segurança & Banco de Dados | Alterar política destrutiva, faixa de Produção e confirmação ao desconectar aplica o comportamento correspondente no workspace conectado | ✅ Aprovado |
| CT-09 | Seção Dados & Backup e *Restaurar Padrão* | Exportar/importar preferências funciona com feedback amigável; limpar cache e restaurar padrão por seção/global operam sem erros | ✅ Aprovado |
| CT-10 | Rodapé e paridade de temas / tooltips | Rodapé exibe versão atual e botão **Verificar atualizações** com retorno informativo; `<Tooltip>` funciona sem `title=` nativo em Clean, Dark e Dev | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 17-12-2026 | Modal com largura apertada na coluna lateral, botões de ação empilhando e rodapé sem preenchimento adequado junto ao indicador de versão | Ampliado `.south-settings-modal` (`1060px × 740px`) e coluna lateral (`268px`), ajustado alinhamento em `.south-settings-actions-row` e adicionado `padding` e fundo em `.south-settings-footer` (`src/renderer/styles/global.css`) | ✅ Ajustado |
| 17-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 10 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_009_pagina_configuracoes_sistema.md](../../recursos_implementados/rec_009_pagina_configuracoes_sistema.md)
- **Ideia de Origem:** [IDEIA-026: Página de Configurações do Sistema (Layout GruppeDesktop, Geral, Editor/Formatador, Segurança e Backup)](../../novas_ideias/registro_ideias.md#ideia-026)
- **Requisito Funcional:** [RF-014](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
