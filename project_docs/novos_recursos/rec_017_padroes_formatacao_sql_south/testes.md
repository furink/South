---
tipo: testes
rec: REC-017
titulo: Padrões de Formatação SQL (Clássico e South) com Integração às Configurações do Sistema
ideia:
  - IDEIA-025
rf:
  - RF-022
status_homologacao: em_testes
inicio_testes: 2026-12-18
atualizado: 2026-12-18
---
# Plano e Registro de Testes: Padrões de Formatação SQL (Clássico e South) com Integração às Configurações do Sistema

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática ESLint (`npm run lint`) — 0 erros
- [x] Verificação de Tipos TypeScript (`npm run typecheck`) — 0 erros
- [x] Suíte de Testes Unitários Vitest (`npm test`) — 23 arquivos, 121 testes aprovados (incluindo suíte REC-017 em `tests/sqlTools.test.ts`, `tests/settingsStore.test.ts` e `tests/queryTabsStore.test.ts`)
- [x] Compilação React Renderer (`npm run build:renderer`) e Electron Main (`npm run build:electron`) via `npm run build` — build limpo sem erros

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Formatação no padrão **Clássico** via editor SQL (`Ctrl+Shift+F` ou botão **Formatar**) | Palavras-chave convertidas para maiúsculas, cláusulas principais quebradas em linha compacta, parênteses sem espaço interno e comportamento anterior preservado | ⬜ Pendente |
| CT-02 | Formatação no padrão **South** com `SELECT`, `FROM`, `JOIN`, `WHERE`, `GROUP BY`, `HAVING`, `ORDER BY`, `SET` e `;` | Palavras-chave em minúsculas, cláusulas principais isoladas em linha própria, corpo indentado com tabulação, vírgula à esquerda (`\t, campo`), `and`/`or` quebrados/indentados e `;` em linha própria | ⬜ Pendente |
| CT-03 | Blindagem de vírgula à esquerda em funções/listas e espaço interno em parênteses | Argumentos de `coalesce( a, b )`, funções aninhadas e `in ( 1, 2, 3 )` mantêm vírgula inline; parênteses não vazios recebem espaço interno sem duplicar e `()` (ex.: `now()`, `count()`) permanece sem espaço | ⬜ Pendente |
| CT-04 | Blindagem de `between ... and ...` | Expressões `between X and Y` e `not between X and Y` permanecem na mesma linha, enquanto operadores `and`/`or` seguintes são quebrados normalmente | ⬜ Pendente |
| CT-05 | Preservação de strings literais e comentários (`--` e `/* */`) | Conteúdo de strings `'...'` (inclusive com palavras-chave, vírgulas, `;` e aspas escapadas `''`) e comentários de linha/bloco é preservado integralmente sem alteração de caixa ou espaçamento | ⬜ Pendente |
| CT-06 | Persistência e sincronização entre Configurações (`REC-009`) e seletor rápido no Editor SQL | Alterar entre **Clássico** e **South** no seletor rápido ao lado de **Formatar** atualiza a preferência persistida e o preview ao vivo em **Configurações → Editor SQL & Formatador** (e vice-versa), persistindo após reiniciar | ⬜ Pendente |
| CT-07 | Paridade visual (Clean, Dark e Modo Dev) e tooltips oficiais | Controles seguem tokens CSS nos 3 modos visuais, sem vazamento técnico e exibindo `<Tooltip>` oficial (sem atributo `title=` nativo) | ⬜ Pendente |

## 3. Registro de Execução e Ajustes Realizados
- **Status da Homologação:** ⬜ Aguardando aprovação explícita do usuário

| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 18-12-2026 | Pré-validação automatizada executada após implementação (`lint`, `typecheck`, `test`, `build`) | Todos os 121 testes e validações aprovados sem erros; aguardando homologação funcional | 🧪 Em Testes |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Ideia de Origem:** [IDEIA-025: Padrões de Formatação SQL (Clássico e South) com Integração às Configurações do Sistema](../../novas_ideias/registro_ideias.md#ideia-025)
- **Requisito Funcional:** [RF-022](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
