---
tipo: especificacao
rec: REC-048
titulo: Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável)
ideia:
  - IDEIA-012
rf:
  - RF-053
status: concluido
criado: 2026-12-29
atualizado: 2026-12-29
---
# Especificação: Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável)

> **Esforço do Agente:** 🧠 High  
> **Ideia de Origem:** `IDEIA-012`  
> **Requisito Funcional:** `RF-053`

## Visão Geral
O **Painel de Cálculo de Células Selecionadas** permite analisar em tempo real os valores selecionados na Grade de Resultados sem precisar reescrever consultas com agregações ou exportar dados para planilhas. Aproveita a matriz de seleção introduzida em `REC-046` (célula única, faixa contígua, seleção alternada e coluna inteira) e oferece dois modos complementares de exibição:

1. **Painel lateral acoplado** (`ResultsAuxPanel`), posicionado à direita da Grade de Resultados e já organizado em abas (`Cálculo | Valor`) para acomodar o futuro Visualizador de Valor de Célula (`IDEIA-015`).
2. **Widget destacável flutuante** (`CalcWidgetWindow`), renderizado em uma `BrowserWindow` secundária leve e sem moldura (`frame: false`, redimensionável e com opção de permanecer sempre no topo), sincronizado em tempo real com a seleção e o tema ativo (`Clean`, `Dark` e modo `Dev`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-053 | Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável) com métricas dinâmicas por tipo de dado, cópia em um clique, personalização de métricas e sincronização em tempo real entre janela principal e widget | Alta |

### Métricas Suportadas por Tipo de Dado
| Tipo Detectado | Métricas Exibidas |
|---|---|
| Numérico | Contagem, Distintos, Soma, Mínimo, Máximo, Média, Nulos, Mediana, Moda |
| Data / Horário | Contagem, Distintos, Mínimo, Máximo, Nulos, Mediana, Moda |
| Texto | Contagem, Distintos, Mínimo (lexicográfico), Máximo (lexicográfico), Nulos, Mediana, Moda |
| Misto | Contagem, Distintos, Mínimo (lexicográfico), Máximo (lexicográfico), Nulos, Mediana, Moda |

> **Convenções de cálculo:**
> - `Contagem` representa o total de células selecionadas (incluindo nulas), enquanto `Nulos` indica quantas células estão nulas (`null`/`undefined`).
> - `Distintos`, `Soma`, `Mínimo`, `Máximo`, `Média`, `Mediana` e `Moda` operam sobre os valores não nulos compatíveis com o tipo efetivo.
> - A alternância **Auto | Num | Txt** permite forçar interpretação numérica ou textual em conjuntos mistos ou colunas de texto que armazenem números formatados.

## Requisitos Técnicos
- **Motor estatístico puro:** `src/renderer/utils/gridCalculations.ts`, desacoplado de React e Electron, com persistência de preferências (`visibleMetricIds`, `interpretMode`, estado aberto) em `localStorage`.
- **Contratos IPC compartilhados:** `src/shared/ipc.ts` com canais prefixados `south:calc-widget:*` e exposição tipada em `src/preload/index.ts` (mantendo o preload compatível com `sandbox: true`, sem imports de runtime relativos).
- **Gerenciador da janela destacável no processo principal:** `src/main/calcWidgetManager.ts`, garantindo instância única do widget, persistência de posição/tamanho e estado `alwaysOnTop` em `<userData>/storage/calc-widget-prefs.json`, clamping nos monitores conectados, sincronização de zoom e encerramento limpo ao fechar a janela principal.
- **Roteamento leve da janela secundária:** `src/renderer/main.tsx` detecta `?widget=calc` e monta diretamente `CalcWidgetWindow`, evitando carregar a árvore completa do workspace principal.
- **Sincronização bidirecional:** alterações de seleção ou tema na janela principal são propagadas ao widget; alterações de interpretação ou métricas visíveis feitas no widget são propagadas de volta ao painel principal.

## Interface / UX
- Total aderência aos tokens CSS definidos em `src/renderer/styles/tokens.css`, com paridade completa entre modos Clean, Dark e acento Dev.
- Proibido uso de `title` nativo e `<select>` nativo — todas as dicas usam `Tooltip` e a seleção de interpretação usa controle segmentado acessível.
- Linguagem 100% funcional em português brasileiro na interface (sem exposição de identificadores internos).
- Aba **Cálculo** oferece:
  - Resumo discreto com quantidade de células selecionadas e tipo de dado detectado.
  - Controle segmentado de interpretação (`Auto | Num | Txt`).
  - Popover de configuração para exibir ou ocultar métricas individuais e restaurar o padrão.
  - Botão de cópia em um clique por métrica com feedback visual instantâneo.
  - Ações para destacar em widget flutuante, trazer de volta ao modo acoplado e ocultar/exibir o painel.
- Aba **Valor** já estruturada no `ResultsAuxPanel` como espaço reservado elegante para a futura entrega do Visualizador de Valor de Célula (`IDEIA-015`).

## Critérios de Aceite
- [ ] Motor `gridCalculations.ts` calcula corretamente Contagem, Distintos, Soma, Mínimo, Máximo, Média, Nulos, Mediana e Moda para números inteiros/decimais, datas/horários, textos, nulos e conjuntos mistos.
- [ ] Painel `ResultsAuxPanel` exibe abas `Cálculo | Valor`, permite copiar valores em um clique, configurar métricas visíveis e ocultar/exibir o painel.
- [ ] Alternância `Auto | Num | Txt` recalcula imediatamente as métricas exibidas.
- [ ] Widget destacável abre em `BrowserWindow` sem moldura (`frame: false`, `resizable: true`, opção `alwaysOnTop`), sincroniza resumo e tema ativo em tempo real e retorna instantaneamente ao modo acoplado.
- [ ] Testes unitários, `npm run build` e `npm run lint` passam sem erros.
- [ ] Homologação explícita aprovada pelo usuário.

## Dependências
- `REC-046` (`IDEIA-013`): seleção de células, faixas, seleção alternada e seleção de coluna inteira na Grade de Resultados.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_048_painel_calculo_widget_destacavel.md](../../recursos_implementados/rec_048_painel_calculo_widget_destacavel.md)
- **Ideia de Origem:** [IDEIA-012: Painel de Cálculo de Células Selecionadas (Acoplado e Widget Destacável)](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-012)
- **Requisito Funcional:** [RF-053](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
