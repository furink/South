---
tipo: testes
rec: REC-049
titulo: Painel de Visualização e Formatação de Valor de Célula
ideia:
  - IDEIA-015
rf:
  - RF-054
status_homologacao: homologado
inicio_testes: 2026-12-29
conclusao_testes: 2026-12-29
atualizado: 2026-12-29
---
# Plano e Registro de Testes: Painel de Visualização e Formatação de Valor de Célula

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática / Lint (`npm run lint`) — 0 erros
- [x] Suíte de Testes (`npm test`) — 51 arquivos / 483 testes passando (incluindo 21 novos em `tests/cellValueFormatter.test.ts` e anti-regressão de tooltips/selects)
- [x] Build / Compilação (`npm run build`) — renderer (Vite) e electron (`tsc`) concluídos sem erros

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Abrir o painel auxiliar na Grade de Resultados e alternar para a aba **Valor** sem célula selecionada | Painel exibe estado vazio elegante orientando a selecionar uma célula, sem jargões técnicos | ✅ Aprovado |
| CT-02 | Selecionar uma célula contendo **JSON** válido (objeto ou array) | Formato detectado automaticamente como `JSON`; alternância entre **Fmt** (indentado e colorido), **Min** (compactado) e **Árvore** (nós colapsáveis interativos) funciona corretamente | ✅ Aprovado |
| CT-03 | Na visão **Árvore** do JSON, expandir/recolher nós e clicar em **Copiar caminho** e **Copiar valor** | Caminho copiado no padrão JSONPath (ex.: `$.items[0].valor`) e valor do nó copiado corretamente, com feedback visual de confirmação | ✅ Aprovado |
| CT-04 | Realizar **busca interna** em JSON (nos modos Fmt/Min e Árvore) | Ocorrências em chaves e valores são localizadas, destacadas, contadas (`1/N`), com navegação anterior/próxima (`Enter`/`Shift+Enter`), auto-expansão dos nós ancestrais na Árvore e toggle `Aa` | ✅ Aprovado |
| CT-05 | Selecionar uma célula com **texto longo** | Exibe conteúdo integral sem truncamento, alternância de quebra de linha (*word wrap*), busca interna com destaque/navegação e cópia rápida | ✅ Aprovado |
| CT-06 | Selecionar uma célula com **data/hora** (`date`, `timestamp`, string ISO, `DD/MM/YYYY`, `YYYYMMDD`) | Formato detectado como `Data / Hora`; seletor pesquisável (`SearchableSelect`) permite alternar entre `DD-MM-YYYY`, `DD/MM/YYYY`, `DD/MM/YY`, `DD-MM-YYYY HH:mm:ss`, `DD/MM/YYYY HH:mm:ss`, `YYYYMMDD (Ymd)` e `YYYY-MM-DD`, com cópia direta no formato escolhido | ✅ Aprovado |
| CT-07 | Selecionar uma célula com **XML** | Detectado como `XML` e exibido formatado com indentação e destaque de sintaxe; busca interna e cópia funcionam corretamente | ✅ Aprovado |
| CT-08 | Selecionar uma célula com **HTML** contendo `<script>` e alternar entre **Código** e **Prévia** | Modo **Código** exibe HTML indentado; modo **Prévia** renderiza dentro de `iframe` isolado com aviso de segurança e **sem executar scripts** | ✅ Aprovado |
| CT-09 | Selecionar uma célula **binária** (ou forçar formato `Binário (Hex)`) | Exibe visualização hexadecimal com offset, bytes hex e coluna de caracteres legíveis (ASCII), além da contagem de bytes e aviso de truncamento quando > 4.096 bytes | ✅ Aprovado |
| CT-10 | Alterar manualmente o formato pelo `SearchableSelect` (ex.: forçar `Texto` em um JSON ou `Binário (Hex)` em um texto) | Interface reaplica imediatamente a visualização escolhida e o botão **Copiar** exporta no formato ativo | ✅ Aprovado |
| CT-11 | Verificar uma célula vazia / `NULL` | Exibe estado amigável **Valor vazio** e desabilita o botão de cópia principal | ✅ Aprovado |
| CT-12 | Alternar entre temas **Clean**, **Dark** e **Dev** | Todos os elementos, destaques de busca, árvore JSON, hex dump e `SearchableSelect` mantêm legibilidade e contraste adequados | ✅ Aprovado |
| CT-13 | Na aba **Valor**, clicar no ícone de **Destacar janela flutuante** (`ExternalLink`) | Abre janela leve e flutuante **Valor** sincronizada em tempo real com a célula selecionada e o tema ativo, com botões **Fixar no topo (Pin)**, **Trazer de volta (Acoplar)** e **Fechar** | ✅ Aprovado |
| CT-14 | Arrastar o divisor vertical entre a Grade de Resultados e o painel auxiliar (nas abas **Cálculo** e **Valor**) | Largura do painel ajusta suavemente dividindo espaço com a grade (com limites mínimos que preservam ambos visíveis), persiste entre abas/sessões e duplo clique no divisor restaura o padrão | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 29-12-2026 | QA solicitou tornar o painel **Valor** um widget destacável (como o de Cálculo) e permitir redimensionar os painéis dividindo largura com a grade | Criado `ValueWidgetManager` (`src/main/valueWidgetManager.ts`), canais IPC `VALUE_WIDGET_*` (`src/shared/ipc.ts`, `src/preload/index.ts`, `src/main/index.ts`), janela `ValueWidgetWindow.tsx` (`?widget=value` em `src/renderer/main.tsx`), divisor vertical `PanelResizer` com persistência e clamp dinâmico em `ResultsAuxPanel.tsx`, `ResultsGrid.tsx` e `global.css`; testes atualizados em `ipcContracts.test.ts` e `cellValueFormatter.test.ts` | ✅ Aplicado |
| 29-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 14 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_049_painel_valor_celula.md](../../recursos_implementados/rec_049_painel_valor_celula.md)
- **Ideia de Origem:** [IDEIA-015: Painel de Visualização e Formatação de Valor de Célula](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-015)
- **Requisito Funcional:** [RF-054: Painel de Visualização e Formatação de Valor de Célula](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
