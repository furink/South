---
tipo: especificacao
rec: REC-056
titulo: Navegação nas Células da Grade de Resultados pelas Setas do Teclado
ideia:
  - IDEIA-064
rf:
  - RF-061
status: concluido
criado: 2026-12-31
atualizado: 2026-12-31
---
# Especificação: Navegação nas Células da Grade de Resultados pelas Setas do Teclado

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-064`  
> **Requisito Funcional:** `RF-061`

## Visão Geral
Permitir a navegação fluida entre células da Grade de Resultados (`ResultsGrid`) utilizando exclusivamente o teclado, mantendo foco acessível, rolagem mínima segura (respeitando cabeçalho fixo `sticky` e coluna `#`), seleção retangular e integração reativa com Destaque de Valores Iguais (`REC-047`), Painel de Cálculo (`REC-048`), Painel de Valor (`REC-049`) e edição inline (`REC-050`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-061 | Navegação completa por teclado na Grade de Resultados (setas, seleção retangular, saltos rápidos, rolagem sticky-safe, indicador de coordenada, salto rápido `Ctrl+G` e busca de valor igual `F3`/`Shift+F3`) | Alta |

## Requisitos Técnicos
- Funções puras em `src/renderer/utils/gridSelection.ts`:
  - `moveGridCell`, `extendGridSelection`, `getRowCellKeys`, `findMatchingCellCoord` e `computeStickySafeScrollOffset`.
  - Reutilização integral de `getRangeCellKeys`, `getColumnCellKeys` e `normalizeMatchValue`.
- Handler `onKeyDown` no container focalizável (`tabIndex={0}`) em `src/renderer/components/ResultsGrid.tsx`:
  - Setas (`↑`, `↓`, `←`, `→`), `Shift+Setas`, `Ctrl+Setas`, `Home`/`End`, `Ctrl+Home`/`Ctrl+End`, `Shift+Home`/`Shift+End`, `PageUp`/`PageDown`, `Tab`/`Shift+Tab` com quebra de linha, `Enter` (descer uma linha), `Shift+Espaço` (selecionar linha), `Ctrl+Espaço` (selecionar coluna).
  - Preservar Pan temporário com `Espaço`, edição inline via `F2`/duplo clique (`REC-050`) e foco no Editor SQL / campos de entrada.
  - Salto rápido `Ctrl+G` com mini-campo flutuante no topo da grade (número de linha ou filtro por nome da coluna em memória).
  - Salto `F3`/`Shift+F3` para próximo/anterior valor igual normalizado (`REC-047`).
- Rolagem mínima (`scrollTop`/`scrollLeft`) compensando a altura do `<thead>` fixo e a largura da coluna de índice `#`.

## Interface / UX
- Contorno de foco sutil via tokens CSS nos modos Clean e Dark.
- Indicador discreto de coordenada no rodapé da grade (ex.: `L12 • Col 4/18 (status)`).
- Mini-campo flutuante de salto rápido (`Ctrl+G`) estilizado com tokens CSS, com dica de uso em linguagem clara e acessível.
- Zero uso de atributo nativo `title` ou `<select>` nativo.

## Critérios de Aceite
- [ ] Setas direcionais movem a célula ativa respeitando os limites da grade e mantendo-a visível.
- [ ] `Shift+Setas` expande a seleção retangular a partir da âncora; `Shift+Espaço` seleciona a linha e `Ctrl+Espaço` seleciona a coluna.
- [ ] `Ctrl+Setas`, `Home`/`End`, `Ctrl+Home`/`Ctrl+End`, `PageUp`/`PageDown`, `Tab`/`Shift+Tab` e `Enter` funcionam conforme especificado.
- [ ] Rolagem automática não deixa a célula encoberta pelo cabeçalho fixo ou coluna `#`.
- [ ] Indicador de coordenada no rodapé exibe linha, coluna e nome da coluna ativa.
- [ ] `Ctrl+G` abre mini-campo para saltar para número de linha ou coluna por nome; `F3`/`Shift+F3` saltam entre valores iguais.
- [ ] Atualização reativa de `REC-047`, `REC-048` e `REC-049` preservada, assim como Pan (`Espaço`) e edição inline (`F2`).
- [ ] Testes unitários em `tests/`, `npm run build` e `npm run lint` aprovados sem erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-046` (Modos de Cursor / Pan / Seleção)
- `REC-047` (Destaque de Valores Iguais)
- `REC-048` (Painel de Cálculo)
- `REC-049` (Painel de Valor)
- `REC-050` (Edição Inline)

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_056_navegacao_teclado_grade_resultados.md](../../recursos_implementados/rec_056_navegacao_teclado_grade_resultados.md)
- **Ideia de Origem:** [IDEIA-064: Navegação nas Células da Grade de Resultados pelas Setas do Teclado](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-064)
- **Requisito Funcional:** [RF-061](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
