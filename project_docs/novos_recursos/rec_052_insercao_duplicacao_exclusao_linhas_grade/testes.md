---
tipo: testes
rec: REC-052
titulo: Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados
ideia:
  - IDEIA-061
rf:
  - RF-057
status_homologacao: homologado
inicio_testes: 2026-12-30
conclusao_testes: 2026-12-30
atualizado: 2026-12-30
---
# Plano e Registro de Testes: Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron`)
- [x] Compilação React Renderer (`npm run build:renderer`)
- [x] Suíte de Testes Unitários e Anti-Regressão (`npm test` — 56 arquivos / 540 testes aprovados, incluindo `tests/gridRowLifecycle.test.ts` e `tests/gridEditability.test.ts`)
- [x] Análise Estática ESLint (`npm run lint` — 0 erros)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Inserir nova linha pelo botão **+** na barra da grade em consulta editável | Cria linha rascunho com selo `NOVA` e destaque verde (Clean e Dark). Colunas autoincrementais ou com `DEFAULT` iniciam marcadas como `DEFAULT` e ficam omitidas no comando `INSERT`. | ✅ Aprovado |
| CT-02 | Alternar célula de linha rascunho entre valor digitado, `DEFAULT` (`DEF`) e `NULL` | A célula reflete imediatamente a pílula `DEFAULT`, a pílula `NULL` ou o texto informado; no modal **Ver SQL**, colunas `DEFAULT` são omitidas do `INSERT` e colunas `NULL` são enviadas como `NULL`. | ✅ Aprovado |
| CT-03 | Inserir linha deixando todas as colunas em `DEFAULT` | No modal **Ver SQL**, exibe `DEFAULT VALUES` (PostgreSQL/MSSQL) ou `() VALUES ()` (MySQL/MariaDB) e persiste corretamente respeitando geração nativa do SGBD. | ✅ Aprovado |
| CT-04 | Duplicar linha existente (botão na barra ou menu de contexto) | Cria linha rascunho com selo `DUP` clonando os valores efetivos (inclusive edições pendentes em *staging*) e limpando automaticamente `PK`, autoincremento, `UNIQUE` e `R_E_C_N_O_`. | ✅ Aprovado |
| CT-05 | Descartar linha rascunho individualmente | Clicar no ícone de lixeira na coluna `#` remove apenas aquela linha rascunho sem perder demais edições pendentes. | ✅ Aprovado |
| CT-06 | Marcar uma ou várias linhas selecionadas para exclusão e depois desmarcar | Linhas marcadas exibem destaque semântico vermelho suave, texto tachado e selo `EXCL` na coluna `#`. Clicar em desfazer na coluna `#`, na barra ou no menu de contexto restaura a linha antes de salvar. | ✅ Aprovado |
| CT-07 | Visualizar e copiar lote misto no modal **Ver SQL** | Com inserções, alterações e exclusões simultâneas, o modal **Ver SQL** exibe contadores `DELETE`, `UPDATE` e `INSERT`, apresenta os comandos na ordem `DELETE → UPDATE → INSERT` e permite copiar todo o SQL. | ✅ Aprovado |
| CT-08 | Salvar em modo Manual/Inteligente (`REC-014`) e em Auto-commit | Em Manual/Inteligente executa dentro da transação aberta da aba (com `SAVEPOINT`), permitindo **Commit** ou **Rollback**. Em Auto-commit envolve o lote em transação atômica própria e reverte integralmente se alguma operação não afetar exatamente 1 linha. | ✅ Aprovado |
| CT-09 | Exclusão pendente em conexão de Produção (`REC-015`) | Ao clicar em **Salvar** com exclusões pendentes em ambiente de Produção, abre confirmação reforçada exigindo digitar `CONFIRMAR` antes de executar. | ✅ Aprovado |
| CT-10 | Guarda contra perda acidental com inserção ou exclusão pendente | Fechar aba, re-executar consulta, limpar resultados, trocar de base, desconectar ou encerrar o app exibe alerta consolidado contabilizando novos registros, células alteradas e registros para excluir. | ✅ Aprovado |
| CT-11 | Orientação após inserção e atualização visual nos temas Clean e Dark | Após salvar inserções, exibe mensagem clara orientando re-executar a consulta para visualizar valores gerados automaticamente; linhas `NOVA`/`DUP`/`EXCL`, botões e pílula `DEFAULT` mantêm contraste adequado em Clean e Dark sem `title` nativo ou `<select>` nativo. | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 30-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 11 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_052_insercao_duplicacao_exclusao_linhas_grade.md](../../recursos_implementados/rec_052_insercao_duplicacao_exclusao_linhas_grade.md)
- **Ideia de Origem:** [IDEIA-061: Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-061)
- **Requisito Funcional:** [RF-057](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
