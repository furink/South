---
tipo: implementado
rec: REC-048
titulo: Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável)
ideia:
  - IDEIA-012
rf:
  - RF-053
inicio: 2026-12-29
conclusao: 2026-12-29
---
# Recurso Implementado: Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável)

> **Especificação original:** `project_docs/novos_recursos/rec_048_painel_calculo_widget_destacavel/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_048_painel_calculo_widget_destacavel/testes.md`  

---

## O que foi desenvolvido
- **Motor estatístico puro (`gridCalculations.ts`):** cálculo em tempo real com detecção automática de tipo (`Numérico`, `Data e hora`, `Texto`, `Misto` e `Vazio`), suportando Contagem, Distintos, Soma, Média, Mínimo, Máximo, Mediana, Moda e Nulos, além de parsers estritos para números EN/pt-BR e datas ISO/SQL/BR.
- **Painel lateral auxiliar acoplado (`ResultsAuxPanel.tsx`):** integrado à direita da Grade de Resultados, já estruturado em abas (`Cálculo | Valor`) para acomodar o futuro Visualizador de Valor de Célula (`IDEIA-015`). Inclui controle `Auto | Num | Txt`, popover de seleção de métricas visíveis (impedindo ocultar a última ativa), atalho rápido **Calcular como número** em conjuntos mistos, cópia em um clique com feedback visual e botão na barra da grade para mostrar/ocultar o painel.
- **Widget destacável flutuante (`CalcWidgetManager` + `CalcWidgetWindow.tsx`):** `BrowserWindow` secundária leve e sem moldura (`frame: false`, redimensionável e com opção `alwaysOnTop`), sincronizando seleção, tema (`Clean`, `Dark` e modo `Dev`), modo de interpretação e métricas visíveis bidirecionalmente com a janela principal, além de retorno instantâneo ao modo acoplado.

## Decisões Técnicas
- **Roteamento leve via query param (`?widget=calc`):** reutiliza o mesmo bundle Vite no `src/renderer/main.tsx`, montando apenas `CalcWidgetWindow` sem carregar a árvore completa do workspace principal.
- **Isolamento da janela principal no processo `main`:** referência explícita `mainWindowRef` em `src/main/index.ts` evita que o widget seja confundido com a janela principal em ações de foco, bandeja, notificações e encerramento.
- **Preload compatível com `sandbox: true`:** novos canais `south:calc-widget:*` declarados inline em `src/preload/index.ts` e validados por `tests/ipcContracts.test.ts`.
- **Persistência resiliente:** preferências do painel acoplado ficam em `localStorage`; posição, tamanho e `alwaysOnTop` do widget ficam em `<userData>/storage/calc-widget-prefs.json` com clamping aos monitores ativos.
- **Design System estrito:** uso exclusivo de tokens CSS Clean/Dark/Dev, sem `title` nem `<select>` nativos (uso de `Tooltip` e controle segmentado acessível).

## Resultado Final
Recurso homologado em **29-12-2026** via Prancheta QA, integrado à Grade de Resultados tanto em consultas simples quanto em resultados tabulares do modo script, com atualização instantânea entre painel acoplado e widget flutuante.

## Arquivos Principais
- `src/shared/ipc.ts`
- `src/preload/index.ts`
- `src/main/calcWidgetManager.ts`
- `src/main/index.ts`
- `src/renderer/main.tsx`
- `src/renderer/App.tsx`
- `src/renderer/utils/gridCalculations.ts`
- `src/renderer/components/ResultsAuxPanel.tsx`
- `src/renderer/components/CalcWidgetWindow.tsx`
- `src/renderer/components/ResultsGrid.tsx`
- `src/renderer/styles/global.css`
- `tests/gridCalculations.test.ts`
- `tests/ipcContracts.test.ts`

## Testes
- Validações automatizadas aprovadas (`npm run build`, `npm test` — 50 arquivos / 462 testes, `npm run lint` — 0 erros).
- Todos os 10 cenários funcionais (`CT-01` a `CT-10`) aprovados pelo usuário em 29-12-2026; detalhes em `testes.md`.

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_048_painel_calculo_widget_destacavel/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_048_painel_calculo_widget_destacavel/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_048_painel_calculo_widget_destacavel/testes.md)
- **Ideia de Origem:** [IDEIA-012: Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável)](../novas_ideias/arquivo/ideias_001_a_025.md#ideia-012)
- **Requisito Funcional:** [RF-053](../especificacao_geral_sistema.md#6-requisitos-funcionais)
