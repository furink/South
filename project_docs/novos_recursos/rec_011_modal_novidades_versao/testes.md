---
tipo: testes
rec: REC-011
titulo: Modal de Novidades da Versão (WhatsNewModal)
ideia:
  - IDEIA-029
rf:
  - RF-016
status_homologacao: homologado
inicio_testes: 2026-12-17
conclusao_testes: 2026-12-17
atualizado: 2026-12-17
---
# Plano e Registro de Testes: Modal de Novidades da Versão (WhatsNewModal)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Auditoria do Modal de Novidades (`npm run audit:whats-new`) — 0 erros
- [x] Análise Estática ESLint (`npm run lint`) — 0 erros
- [x] Verificação de Tipos TypeScript (`npm run typecheck`) — 0 erros
- [x] Suíte de Testes Unitários (`npm test` — 20 arquivos, 85 testes passando, incluindo `tests/whatsNew.test.ts`)
- [x] Build de Produção (`npm run build` — `vite build` e `tsc -p tsconfig.electron.json`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|---|
| CT-01 | Abrir o South pela primeira vez (ou com `south.last_seen_version` diferente de `1.0.0`) | O Modal de Novidades da Versão abre automaticamente exibindo a aba `v1.0.0` marcada como **Atual**, card de destaque executivo, filtros com contadores e rodapé `Versão instalada: v1.0.0` | ✅ Aprovado |
| CT-02 | Fechar o modal pelo botão **Entendido**, **Fechar**, tecla `Escape` ou clique fora do modal | O modal fecha suavemente, grava `south.last_seen_version = "1.0.0"` no `localStorage` e não reabre automaticamente ao recarregar/reabrir o aplicativo na mesma versão | ✅ Aprovado |
| CT-03 | Abrir o menu dropdown do rodapé lateral (`South v1.0.0`) e clicar em **Novidades da Versão** | O Modal de Novidades abre imediatamente sob demanda (sem aviso provisório "Em breve") com o filtro reiniciado em **Todos** | ✅ Aprovado |
| CT-04 | Alternar entre os filtros **Todos**, **Recursos** e **Melhorias** (e conferir ocultação de **Correções** quando zerado) | A listagem e os badges respondem instantaneamente exibindo apenas os itens da categoria selecionada; o botão **Correções** não aparece na `v1.0.0` por não possuir correções | ✅ Aprovado |
| CT-05 | Conferir a linguagem dos cards e o comportamento offline | Todos os textos estão em português corporativo claro, sem vazamento de termos internos ou código, funcionando instantaneamente sem conexão de rede | ✅ Aprovado |
| CT-06 | Validar o Modal nos temas **Clean**, **Dark** e **Modo Dev** (e com menu lateral expandido/recolhido) | Contraste, bordas, tags, badges e `<Tooltip>` no botão de fechar usam exclusivamente tokens CSS sem cores fixas nem `title=` nativo | ✅ Aprovado |
| CT-07 | Executar `npm run audit:whats-new` e `npm run audit:docs` | Auditoria `V8` aprova alinhamento entre `package.json`, `releasesData.ts`, `project_docs/releases/v1.0.0.md` e `CHANGELOG.md` com 0 erros | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 17-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 7 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_011_modal_novidades_versao.md](../../recursos_implementados/rec_011_modal_novidades_versao.md)
- **Ideia de Origem:** [IDEIA-029: Modal de Novidades da Versão (WhatsNewModal) com Automação de Sincronização](../../novas_ideias/registro_ideias.md#ideia-029)
- **Requisito Funcional:** [RF-016](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
