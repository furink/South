---
tipo: especificacao
rec: REC-049
titulo: Painel de Visualização e Formatação de Valor de Célula
ideia:
  - IDEIA-015
rf:
  - RF-054
status: concluido
criado: 2026-12-29
atualizado: 2026-12-29
---
# Especificação: Painel de Visualização e Formatação de Valor de Célula

> **Esforço do Agente:** 🧠 High  
> **Ideia de Origem:** `IDEIA-015`  
> **Requisito Funcional:** `RF-054`

## Visão Geral
Implementação da aba **Valor** no painel lateral auxiliar acoplado à Grade de Resultados (`ResultsAuxPanel`, entregue em `REC-048`), permitindo inspecionar, formatar, pesquisar e copiar em detalhe o conteúdo da célula ativa com detecção automática ou seleção manual de formato.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-054 | Painel de Visualização e Formatação de Valor de Célula na aba **Valor** do painel auxiliar da Grade de Resultados | Alta |

### Formatos e Recursos Cobertos
1. **Detecção automática e seleção manual de formato:**
   - Suporte a: `JSON`, `Texto`, `Data/Hora`, `XML`, `HTML` e `Binário`.
   - Seletor manual implementado exclusivamente com `SearchableSelect` (sem `<select>` nativo).
2. **JSON:**
   - Modos de exibição: **Formatado** (indentação com destaque de sintaxe por tokens CSS), **Compactado** (minificado) e **Árvore** (colapsável e interativa para objetos e listas).
   - Cópia rápida do valor no modo ativo, cópia do valor de um nó específico e cópia do caminho **JSONPath** do nó (ex.: `$.items[0].valor`).
   - Busca interna em JSON (chaves e valores) com destaque visual, contagem e navegação anterior/próxima entre ocorrências.
3. **Texto:**
   - Visualização integral sem truncamento.
   - Alternância de quebra de linha (*word wrap*).
   - Busca interna com destaque visual, contagem e navegação entre ocorrências.
   - Cópia rápida do texto exibido.
4. **Data / Hora:**
   - Suporte a objetos `Date`, timestamps numéricos, datas ISO e textos de data válidos (incluindo `YYYYMMDD`, `DD/MM/YYYY`, `DD-MM-YYYY`, com ou sem hora).
   - Seletor rápido via `SearchableSelect` com as máscaras:
     - `DD-MM-YYYY`
     - `DD/MM/YYYY`
     - `DD/MM/YY`
     - `DD-MM-YYYY HH:mm:ss`
     - `DD/MM/YYYY HH:mm:ss`
     - `YYYYMMDD` (`Ymd`)
     - `YYYY-MM-DD`
   - Cópia rápida do valor já formatado na máscara escolhida.
5. **XML:**
   - Formatação automática com indentação e destaque de sintaxe via tokens CSS.
6. **HTML:**
   - Alternância entre **Código** (formatado com indentação e destaque) e **Pré-visualização** isolada em `iframe` com `sandbox=""` (restritivo, sem execução de scripts, sem acesso à origem principal).
7. **Binário:**
   - Conversão de `Uint8Array`, `ArrayBuffer`, `{ type: 'Buffer', data: [...] }` ou strings binárias para visualização hexadecimal em linhas de 8/16 bytes com offset e coluna de caracteres legíveis (ASCII imprimível).

## Requisitos Técnicos
- **Utilitários puros em `src/renderer/utils/cellValueFormatter.ts`:**
  - Sem dependência de DOM ou React, facilitando reutilização (ex.: Lote 4 / `IDEIA-021` e Lote 5 / `IDEIA-018`) e cobertura integral no Vitest.
- **Componente `src/renderer/components/CellValuePanel.tsx`:**
  - Aderente aos tokens CSS (`tokens.css`) para paridade entre temas **Clean**, **Dark** e **Dev**.
  - Proibido o uso de `title="..."` nativo (utilizar `Tooltip.tsx`) e `<select>` nativo (utilizar `SearchableSelect.tsx`).
  - Blindagem de detalhes técnicos na UI: textos claros em português voltados ao usuário final.
- **Integração em `ResultsGrid.tsx` e `ResultsAuxPanel.tsx`:**
  - Injeta `CellValuePanel` na prop `valueTabContent` já prevista em `ResultsAuxPanel`.
  - Mantém o painel reativo à célula ativa (`activeCell`) e aos valores da linha/coluna selecionada.
  - Suporta também alternar rapidamente para a aba **Valor** ou copiar o valor formatado.

## Interface / UX
- Cabeçalho compacto exibindo nome da coluna ativa e tamanho/tipo do conteúdo.
- Barra de controles com `SearchableSelect` de formato (`Automático` detectado / seleção manual), botões de sub-modo (JSON: Formatado/Compactado/Árvore; HTML: Código/Prévia; Texto: Quebra de linha) e botão de cópia rápida com confirmação visual.
- Barra de busca interna discreta para `JSON`, `Texto`, `XML` e `HTML` (código) com contagem (`1 de N`) e botões anterior/próximo (`Enter` / `Shift+Enter`).
- Para datas, `SearchableSelect` de máscara com exibição destacada e cópia imediata do valor formatado.
- Para valores vazios/`NULL`, estado vazio elegante sem vazar jargões de código.

## Critérios de Aceite
- [x] `especificacao.md` e `plano_desenvolvimento.md` preenchidos com escopo completo da `IDEIA-015`.
- [x] Utilitários puros em `src/renderer/utils/cellValueFormatter.ts` cobrindo JSON, Texto, Data/Hora, XML, HTML e Binário, além da busca interna.
- [x] Componente `src/renderer/components/CellValuePanel.tsx` integrado como aba **Valor** em `ResultsAuxPanel.tsx`.
- [x] Sem uso de `title` nativo ou `<select>` nativo na nova interface; tokens CSS compatíveis com Clean/Dark/Dev.
- [x] Pré-visualização HTML isolada em `iframe` com `sandbox=""` (sem execução de scripts).
- [x] Testes unitários em `tests/cellValueFormatter.test.ts` cobrindo todos os formatadores e busca interna.
- [x] `npm run build`, `npm test` e `npm run lint` executados com sucesso (0 erros).
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-048` (`IDEIA-012`) — Painel lateral auxiliar `ResultsAuxPanel.tsx` com suporte às abas `Cálculo | Valor`.
- `SearchableSelect.tsx` e `Tooltip.tsx` do Design System.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_049_painel_valor_celula.md](../../recursos_implementados/rec_049_painel_valor_celula.md)
- **Ideia de Origem:** [IDEIA-015: Painel de Visualização e Formatação de Valor de Célula](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-015)
- **Requisito Funcional:** [RF-054: Painel de Visualização e Formatação de Valor de Célula](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
