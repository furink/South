---
tipo: especificacao
rec: REC-059
titulo: Modos de Efeito Visual no Destaque de Valores Iguais (Paridade com o Auto-Refresh)
ideia:
  - IDEIA-066
rf:
  - RF-064
status: concluido
criado: 2027-01-02
atualizado: 2027-01-02
---
# Especificação: Modos de Efeito Visual no Destaque de Valores Iguais (Paridade com o Auto-Refresh)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-066`  
> **Requisito Funcional:** `RF-064`

## Visão Geral
Estender ao recurso de Destaque de Valores Iguais na Grade de Resultados (`REC-047`) os mesmos modos de efeito visual já disponíveis para o destaque de alterações do Auto-Refresh (`REC-044`), reaproveitando integralmente a infraestrutura de `src/renderer/utils/liveDiffEffect.ts`. Além dos cinco modos independentes (`flash`, `smooth`, `solid`, `border` e `off`), o recurso adiciona a opção `'inherit'` ("Seguir o mesmo efeito do Auto-Refresh") para permitir paridade automática em um único ajuste ou personalização separada. Inclui persistência nas Configurações (`REC-009`), mini-prévia ao vivo nos temas Clean e Dark, troca rápida junto à badge na grade, distinção visual entre célula âncora e ocorrências iguais, preservação da badge clicável no modo `off` e acessibilidade para preferência de movimento reduzido.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-064 | Modos de efeito visual configuráveis para o Destaque de Valores Iguais em paridade com o Auto-Refresh (`REC-044`), incluindo opção `'inherit'` ("Seguir o mesmo efeito do Auto-Refresh"), padrão retrocompatível `'solid'`, persistência no backup/restauração (`REC-009`), mini-prévia ao vivo nas Configurações, re-disparo suave do `Flash gradual` ao trocar valor selecionado, distinção visual entre célula âncora e ocorrências iguais, troca rápida junto à badge `south-grid-match-badge`, preservação da badge clicável no modo `off` e degradação acessível com `prefers-reduced-motion`. | Média |

## Requisitos Técnicos
- **Reaproveitamento e extensão de `src/renderer/utils/liveDiffEffect.ts`:**
  - Reaproveitar integralmente `LiveDiffEffectMode` (`'flash' | 'smooth' | 'solid' | 'border' | 'off'`), `isLiveDiffEffectMode`, `getLiveDiffEffectLabel` e `getNextLiveDiffEffectMode`.
  - Adicionar tipo `MatchHighlightEffectPreference = LiveDiffEffectMode | 'inherit'`, catálogo de opções incluindo `'inherit'` ("Seguir o mesmo efeito do Auto-Refresh"), type guard `isMatchHighlightEffectPreference`, helper de rótulo amigável e função pura `resolveMatchHighlightEffectMode(preference, liveDiffEffectMode)`.
- **Persistência em `src/renderer/stores/useSettingsStore.ts`:**
  - Adicionar `matchHighlightEffectMode: MatchHighlightEffectPreference` em `EditorSettings` com valor padrão `'solid'` para retrocompatibilidade integral com o `REC-047`.
  - Validar e migrar com fallback seguro em `sanitizeSettings`, garantindo inclusão automática na exportação e restauração de preferências (`REC-009`).
- **Configurações e busca (`src/renderer/components/SettingsModal.tsx` e `src/renderer/utils/settingsSearch.ts`):**
  - Expor controle de seleção via `SearchableSelect` acompanhado de `Tooltip` estilizada e mini-prévia ao vivo de células de amostra (célula âncora fixa e ocorrência igual animada refletindo o modo efetivo atual nos temas Clean e Dark), seguindo o padrão visual do card de Live Diff.
  - Registrar card/termos pesquisáveis em `src/renderer/utils/settingsSearch.ts`.
- **Estilização e animações (`src/renderer/styles/tokens.css` e `src/renderer/styles/global.css`):**
  - Definir tokens CSS específicos para tema Clean e Dark distinguindo o contorno âncora fixo da célula origem versus o destaque aplicado às demais ocorrências iguais.
  - Controlar os efeitos via atributo `data-match-highlight-effect` no container da grade (`flash`, `smooth`, `solid`, `border`, `off`).
  - Re-disparar suavemente o `Flash gradual` a cada troca de valor selecionado (por clique ou navegação por setas do `REC-056`), assentando em realce sutil sem causar fadiga visual contínua.
  - No modo `off`, ocultar apenas o realce nas células mantendo a badge `south-grid-match-badge` visível e clicável (compatível com a filtragem de `REC-058`).
  - Adicionar regra `@media (prefers-reduced-motion: reduce)` degradando automaticamente `flash` e `smooth` para realce estático (`solid` / `border`).
- **Integração na Grade de Resultados (`src/renderer/components/ResultsGrid.tsx`):**
  - Resolver o efeito efetivo a partir de `matchHighlightEffectMode` e `liveDiffEffectMode`.
  - Manter geração/chave de animação atualizada apenas quando o valor normalizado selecionado mudar, para re-disparar o `Flash gradual` sem piscar desnecessariamente.
  - Adicionar ação discreta junto à badge `south-grid-match-badge` (com `Tooltip` estilizada) para alternar rapidamente o efeito visual usando `getNextLiveDiffEffectMode`, sincronizando imediatamente com `useSettingsStore.ts` (ao acionar estando em `'inherit'`, avançar a partir do modo efetivo atual).
- **Testes unitários em `tests/`:**
  - Cobrir resolução de `'inherit'` vs modos explícitos em `resolveMatchHighlightEffectMode`.
  - Cobrir validação, valor padrão `'solid'` e migração/fallback em `useSettingsStore.ts` (incluindo backup e restauração `REC-009`).
  - Cobrir ciclo de alternância rápida com `getNextLiveDiffEffectMode`.

## Interface / UX
- **Design System:** utilizar exclusivamente tokens CSS em `src/renderer/styles/tokens.css` e `src/renderer/styles/global.css`, garantindo paridade entre os modos Clean e Dark.
- **Componentes obrigatórios:** proibido atributo HTML nativo `title` e elemento nativo `<select>`. Utilizar exclusivamente `Tooltip` e `SearchableSelect` do Design System.
- **Blindagem de detalhes técnicos na UI:** exibir apenas rótulos funcionais amigáveis ("Seguir o mesmo efeito do Auto-Refresh", "Flash gradual", "Piscar suave", "Fixo", "Borda discreta", "Desativado"), sem expor identificadores internos de configuração.
- **Conforto visual e acessibilidade:** diferenciar claramente a célula origem (âncora fixa) das demais ocorrências correspondentes e respeitar automaticamente `prefers-reduced-motion`.

## Critérios de Aceite
- [ ] Reaproveitamento integral de `LiveDiffEffectMode`, `isLiveDiffEffectMode`, `getLiveDiffEffectLabel` e `getNextLiveDiffEffectMode` de `src/renderer/utils/liveDiffEffect.ts`, com adição da opção `'inherit'` ("Seguir o mesmo efeito do Auto-Refresh").
- [ ] Preferência `matchHighlightEffectMode` persistida em `useSettingsStore.ts` com padrão `'solid'` e incluída automaticamente no backup/restauração (`REC-009`).
- [ ] Página de Configurações (`SettingsModal.tsx`) exibe `SearchableSelect`, `Tooltip` e mini-prévia ao vivo refletindo o modo efetivo nos temas Clean e Dark, e é encontrável pela busca (`settingsSearch.ts`).
- [ ] Troca de valor selecionado (por clique ou setas do `REC-056`) re-dispara suavemente o efeito `Flash gradual` nas ocorrências iguais, assentando em realce sutil.
- [ ] Célula origem selecionada mantém contorno âncora fixo diferenciado das demais ocorrências iguais que exibem o efeito visual configurado.
- [ ] Ação discreta junto à badge `south-grid-match-badge` alterna rapidamente o efeito visual (`getNextLiveDiffEffectMode`) sincronizando imediatamente com `useSettingsStore.ts`.
- [ ] No modo `off`, o realce nas células é ocultado enquanto a badge de contagem permanece visível e clicável (compatível com `REC-058`).
- [ ] `@media (prefers-reduced-motion: reduce)` degrada automaticamente `flash` e `smooth` para `solid`/`border`.
- [ ] Zero uso de atributo nativo `title` ou `<select>` nativo; paridade completa entre Clean e Dark via tokens CSS.
- [ ] Testes unitários em `tests/`, `npm run build` e `npm run lint` executados com sucesso (zero erros).
- [ ] Homologação aprovada explicitamente pelo usuário.

## Cenários de Teste Planejados
| # | Cenário de Teste | Resultado Esperado |
|---|---|---|
| CT-01 | Valor padrão após inicialização limpa | `matchHighlightEffectMode` inicia em `'solid'` preservando o comportamento visual anterior do `REC-047`. |
| CT-02 | Seleção de "Seguir o mesmo efeito do Auto-Refresh" (`'inherit'`) | Ao alterar o efeito do Live Diff (`REC-044`), o Destaque de Valores Iguais passa imediatamente a refletir o novo modo sem ajuste manual adicional. |
| CT-03 | Mini-prévia ao vivo nas Configurações (Clean e Dark) | Célula âncora permanece fixa e ocorrência igual exibe em tempo real o efeito selecionado nos dois temas. |
| CT-04 | Re-disparo suave do `Flash gradual` por clique e por setas (`REC-056`) | Selecionar outro valor re-dispara o pulso nas ocorrências iguais assentando em destaque sutil; permanecer no mesmo valor não reinicia a animação indevidamente. |
| CT-05 | Distinção visual entre célula âncora e ocorrências iguais | Célula origem exibe contorno âncora fixo diferenciado enquanto as demais ocorrências recebem o efeito configurado. |
| CT-06 | Troca rápida junto à badge `south-grid-match-badge` e modo `off` | Alterna o efeito ciclicamente sincronizando com as Configurações; em `off`, oculta o realce das células mantendo a badge visível e clicável para filtragem (`REC-058`). |
| CT-07 | Acessibilidade (`prefers-reduced-motion`) e backup/restauração (`REC-009`) | Movimento reduzido degrada `flash`/`smooth` para destaque estático; exportação e importação preservam a preferência selecionada. |

## Dependências
- `REC-044` (Modos de Efeito Visual do Live Diff no Auto-Refresh)
- `REC-047` (Destaque de Valores Iguais na Grade de Resultados)
- `REC-009` (Página de Configurações e Backup/Restauração)
- `REC-056` (Navegação nas Células da Grade de Resultados pelas Setas do Teclado)
- `REC-058` (Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais)

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_059_modos_efeito_visual_destaque_valores_iguais.md](../../recursos_implementados/rec_059_modos_efeito_visual_destaque_valores_iguais.md)
- **Ideia de Origem:** [IDEIA-066: Modos de Efeito Visual no Destaque de Valores Iguais (Paridade com o Auto-Refresh)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-066)
- **Requisito Funcional:** [RF-064](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
