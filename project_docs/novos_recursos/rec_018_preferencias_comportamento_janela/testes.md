---
tipo: testes
rec: REC-018
titulo: Preferências de Comportamento da Janela (Iniciar Maximizado e Minimizar para a Bandeja)
ideia:
  - IDEIA-031
rf:
  - RF-023
status_homologacao: homologado
inicio_testes: 2026-12-19
conclusao_testes: 2026-12-19
atualizado: 2026-12-19
---
# Plano e Registro de Testes: Preferências de Comportamento da Janela (Iniciar Maximizado e Minimizar para a Bandeja)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática / Lint (`npm run lint`)
- [x] Suíte de Testes (`npm test` — 30 arquivos, 200 testes aprovados, incluindo `tests/windowPreferences.test.ts`)
- [x] Build / Compilação (`npm run build` — renderer Vite e processo principal TypeScript)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Abrir **Configurações → Geral** e conferir o card **Comportamento da Janela**. | As opções **Iniciar com janela maximizada** e **Minimizar para a bandeja ao fechar** aparecem desativadas por padrão e são encontradas na busca interna por termos como `maximizado`, `bandeja`, `janela`, `fechar` e `monitor`. | ✅ Aprovado |
| CT-02 | Ativar **Iniciar com janela maximizada**, fechar e reabrir o South. | A janela principal abre ocupando toda a área útil da tela (maximizada). | ✅ Aprovado |
| CT-03 | Desativar **Iniciar com janela maximizada**, redimensionar e mover a janela para outra posição (ou monitor secundário), fechar e reabrir o South. | A última posição e dimensão válidas são restauradas corretamente; se o monitor anterior não estiver mais conectado, a janela abre centralizada no tamanho padrão (`1360×860`). | ✅ Aprovado |
| CT-04 | Ativar **Minimizar para a bandeja ao fechar** e clicar no botão de fechar (X) da janela principal. | A janela é ocultada sem encerrar o aplicativo nem derrubar conexões/abas abertas; clicar no ícone da bandeja ou em **Abrir South** restaura a janela imediatamente. | ✅ Aprovado |
| CT-05 | Sem conexões ativas, abrir o menu de contexto do ícone na bandeja do sistema. | Exibe o item desabilitado **Nenhuma conexão ativa**, separador, **Abrir South** e **Sair**. | ✅ Aprovado |
| CT-06 | Conectar em uma ou mais bases (ex.: Produção e Desenvolvimento) e abrir o menu da bandeja. | Exibe **Conexões ativas (N)**, cada conexão com nome e ambiente (ex.: `• App Principal · Produção`) e o item habilitado **Desconectar todas**. | ✅ Aprovado |
| CT-07 | Clicar em **Desconectar todas** na bandeja sem transações abertas. | Todas as sessões ativas são encerradas, o menu da bandeja volta para **Nenhuma conexão ativa** e a interface atualiza os status, exploradores e abas imediatamente. | ✅ Aprovado |
| CT-08 | Com transação pendente aberta, clicar em **Desconectar todas** na bandeja. | O aplicativo não encerra as sessões silenciosamente: restaura e foca a janela principal para revisão das operações pendentes. | ✅ Aprovado |
| CT-09 | Clicar em **Sair** no menu da bandeja com **Minimizar para a bandeja ao fechar** ativado. | O aplicativo encerra definitivamente (exibindo confirmação caso existam transações pendentes). | ✅ Aprovado |
| CT-10 | Inspecionar textos da tela de Configurações e menu da bandeja nos modos **Clean** e **Dark**. | Nenhum termo técnico interno vaza na UI; cores seguem os tokens do Design System; não há atributo `title` nativo nem `<select>` nativo. | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 19-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 10 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_018_preferencias_comportamento_janela.md](../../recursos_implementados/rec_018_preferencias_comportamento_janela.md)
- **Ideia de Origem:** [IDEIA-031: Preferências de Comportamento da Janela (Iniciar Maximizado e Minimizar para a Bandeja)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-031)
- **Requisito Funcional:** [RF-023](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
