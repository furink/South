---
tipo: testes
rec: REC-007
titulo: Explorador de Objetos no Painel Lateral Direito Ocultável
ideia:
  - IDEIA-006
rf:
  - RF-012
status_homologacao: homologado
inicio_testes: 2026-12-17
conclusao_testes: 2026-12-17
atualizado: 2026-12-17
---
# Plano e Registro de Testes: Explorador de Objetos no Painel Lateral Direito Ocultável

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática ESLint (`npm run lint`) — 0 erros
- [x] Verificação de Tipos TypeScript (`npm run typecheck`) — 0 erros
- [x] Suíte de Testes Unitários (`npm test` — 19 arquivos, 80 testes passando, incluindo `tests/explorerLayout.test.ts`)
- [x] Build de Produção (`npm run build` — `vite build` e `tsc -p tsconfig.electron.json`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|---|
| CT-01 | Conectar a um banco de dados e observar a disposição das colunas | O workspace conectado exibe o Menu Lateral de Conexões à esquerda, o Editor SQL + Grade de Resultados (ou Inspetor de Objetos) ao centro e o painel **Objetos** no lado direito, separado por borda esquerda limpa | ✅ Aprovado |
| CT-02 | Clicar no botão de ocultar no cabeçalho de **Objetos** ou na barra superior da sessão | O painel direito recolhe suavemente e o Editor SQL + Grade de Resultados expandem automaticamente para ocupar toda a largura central disponível; o ícone na barra superior alterna para exibir (`PanelRightOpen`) com `<Tooltip>` estilizada | ✅ Aprovado |
| CT-03 | Acionar o atalho de teclado `Ctrl+Shift+O` (ou `Cmd+Shift+O` no macOS) com foco fora de campos editáveis | O painel **Objetos** alterna entre oculto e visível sem recarregar os dados já carregados | ✅ Aprovado |
| CT-04 | Pressionar `Ctrl+Shift+O` enquanto o cursor estiver no Editor SQL, no campo de filtro ou em qualquer input | O atalho global é ignorado e não oculta/exibe o painel acidentalmente durante a digitação | ✅ Aprovado |
| CT-05 | Ocultar o painel **Objetos**, fechar e reabrir a aplicação (ou recarregar a sessão) | A preferência de visibilidade (`south.explorer.collapsed`) permanece salva e o painel inicia recolhido conforme a última escolha | ✅ Aprovado |
| CT-06 | Alternar entre os modos Clean, Dark e Dev com o painel aberto e recolhido | Todos os elementos, bordas e `<Tooltip>` preservam contraste, tokens CSS semânticos e alinhamento sem cores fixas ou tooltips nativas | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 17-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 6 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_007_explorador_objetos_direita_ocultavel.md](../../recursos_implementados/rec_007_explorador_objetos_direita_ocultavel.md)
- **Ideia de Origem:** [IDEIA-006: Explorador de Objetos no Painel Lateral Direito Ocultável](../../novas_ideias/registro_ideias.md#ideia-006)
- **Requisito Funcional:** [RF-012](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
