---
tipo: testes
rec: REC-046
titulo: Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção)
ideia:
  - IDEIA-013
rf:
  - RF-051
status_homologacao: homologado
inicio_testes: 2026-12-29
conclusao_testes: 2026-12-29
atualizado: 2026-12-29
---
# Plano e Registro de Testes: Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática / Lint (`npm run lint`) — 0 erros
- [x] Suíte de Testes (`npm test`) — 49 arquivos / 447 testes aprovados (`gridSelection.test.ts` e `gridCopy.test.ts`)
- [x] Build / Compilação (`npm run build`) — renderer e electron compilados com sucesso

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Visualizar o controle segmentado `[Padrão \| Pan \| Seleção]` na barra superior da Grade de Resultados | Três botões compactos de ícone lado a lado, com tooltips estilizadas ao passar o mouse e destaque no modo ativo | ✅ Aprovado |
| CT-02 | Selecionar o modo **Padrão** e selecionar trecho de texto dentro de uma célula | Permite selecionar texto livremente e copiar com o comportamento padrão | ✅ Aprovado |
| CT-03 | Selecionar o modo **Pan** e arrastar sobre a tabela | Cursor muda para mão (`grab`/`grabbing`) e rola horizontal/verticalmente com fluidez | ✅ Aprovado |
| CT-04 | Nos modos **Padrão** ou **Seleção**, segurar `Espaço` e arrastar (ou arrastar com o botão do meio do mouse) | Ativa Pan temporário apenas durante o gesto e retorna ao modo original ao soltar | ✅ Aprovado |
| CT-05 | No modo **Seleção**, clicar e arrastar sobre várias células, usar `Shift+Clique` e `Ctrl+Clique` | Faixa contígua e seleção alternada funcionam com destaque visual e badge de contagem na barra | ✅ Aprovado |
| CT-06 | No modo **Seleção**, clicar no cabeçalho de uma coluna | Seleciona todas as células visíveis da coluna e destaca o cabeçalho | ✅ Aprovado |
| CT-07 | Clicar com o botão direito sobre a seleção e testar cada opção de cópia | Copia corretamente como `IN (...)`, `CSV`, `JSON`, `Tabela Markdown` e `INSERT`, exibindo feedback visual | ✅ Aprovado |
| CT-08 | Alternar entre temas **Clean** e **Dark** e verificar persistência do último modo selecionado | Contraste adequado em ambos os temas; modo escolhido é mantido após recarregar | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| 29-12-2026 | (1) Após selecionar um modo de cópia no menu de contexto, a cópia padrão (`Ctrl+C`) deixava de funcionar; (2) No modo **Seleção**, faltava opção para copiar a seleção formatada como tabela (HTML com bordas, igual ao modo Padrão) | Restaurado foco do painel da grade após fechar menu de contexto e ao clicar em células/cabeçalhos no modo Seleção (`resultsPaneRef.current?.focus`), preservada seleção nativa no modo Padrão ao abrir menu com botão direito (`onMouseDown preventDefault` no menu + captura de `window.getSelection()` em `contextMenuTargetKeysRef`), adicionadas opções **Copiar como Tabela** (`Ctrl+C`, sem cabeçalho) e **Tabela com cabeçalho** via `ClipboardItem` (`text/html` + `text/plain` TSV) e ajuste de `Ctrl+C` de célula única para copiar valor puro sem cabeçalho. Arquivos: `src/renderer/utils/gridCopy.ts`, `src/renderer/components/ResultsGrid.tsx`, `tests/gridCopy.test.ts` | ✅ Ajustado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_046_modos_cursor_grade_resultados.md](../../recursos_implementados/rec_046_modos_cursor_grade_resultados.md)
- **Ideia de Origem:** [IDEIA-013: Modos de Operação do Cursor na Grade de Resultados (Padrão, Pan e Seleção)](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-013)
- **Requisito Funcional:** [RF-051](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
