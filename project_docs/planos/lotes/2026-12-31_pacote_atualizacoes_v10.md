---
tipo: plano_lotes
titulo: Pacote de Atualizações v10 — Grade de Resultados Pro (Fase 2)
branch: feature/pacote-atualizacoes-v10
criado: 2026-12-31
atualizado: 2027-01-02
---

# Pacote de Atualizações v10 — Grade de Resultados Pro (Fase 2)

## Lote 1 — Navegação por Teclado e Estilo Padrão de Cópia na Grade

- **Itens:** IDEIA-064, IDEIA-067
- **Depende de:** —
- **Iniciado em:** 31-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 1 do pacote v10 composto por IDEIA-064 (Navegação nas Células da Grade de Resultados pelas Setas do Teclado) e IDEIA-067 (Configuração do Estilo Padrão de Cópia Ctrl+C na Grade de Resultados):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-31_pacote_atualizacoes_v10.md --lote 1`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-064 e IDEIA-067 na branch `feature/pacote-atualizacoes-v10` usando `npm run rec:promover` (sincronizando o Trello via skill `sincronizar-trello` após cada promoção) e preencher `especificacao.md` e `plano_desenvolvimento.md` de cada recurso.
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, proibido `title` nativo e `<select>` nativo — usar `Tooltip` e `SearchableSelect`; blindagem de detalhes técnicos na UI):
   - IDEIA-064:
     - Adicionar funções puras em `src/renderer/utils/gridSelection.ts`: movimentação (`moveGridCell`), expansão de seleção retangular (`extendGridSelection`, reutilizando `getRangeCellKeys(selectionAnchor, target)`) e salto para próximo/anterior valor igual normalizado (na coluna atual ou na grade inteira).
     - Adicionar handler `onKeyDown` no container focalizável (`tabIndex={0}`) de `src/renderer/components/ResultsGrid.tsx`, reaproveitando integralmente `activeCell`, `selectionAnchor`, `activeCellRef` e `selectedCells` e preservando o Pan temporário com `Espaço`, a edição inline (`REC-050`) e o foco do Editor SQL ou campos de entrada.
     - Cobrir setas direcionais (`↑`, `↓`, `←`, `→`), seleção retangular (`Shift+Setas`), seleção de linha/coluna (`Shift+Espaço` / `Ctrl+Espaço`), saltos rápidos (`Ctrl+Setas` para extremos, `Home`/`End` para primeira/última coluna da linha, `Ctrl+Home`/`Ctrl+End` para início/fim da grade, `PageUp`/`PageDown` para avançar uma página visível), `Tab`/`Shift+Tab` com quebra de linha e `Enter` para descer uma linha.
     - Calcular rolagem mínima (`scrollTop`/`scrollLeft`) respeitando cabeçalho fixo (`sticky`) `<thead>` e coluna de índice `#`, evitando saltos bruscos de tela.
     - Garantir atualização reativa do Destaque de Valores Iguais (`REC-047`), do Painel de Cálculo (`REC-048`) e do Painel de Valor (`REC-049`).
     - Exibir indicador discreto de coordenada no rodapé da `ResultsGrid` (ex.: `L12 • Col 4/18 (status)`).
     - Implementar salto rápido `Ctrl+G` na grade (mini-campo flutuante no topo aceitando número de linha ou parte do nome da coluna em memória) e salto `F3`/`Shift+F3` para próximo/anterior valor igual (`REC-047`).
     - Estilizar foco acessível e mini-campo via tokens CSS nos modos Clean e Dark em `src/renderer/styles/global.css`.
   - IDEIA-067:
     - Centralizar o catálogo único `GRID_COPY_FORMAT_OPTIONS` em `src/renderer/utils/gridCopy.ts` sobre o tipo `GridCopyFormat` (`table`, `table-headers`, `in`, `csv`, `json`, `markdown`, `insert`, `tsv`) como fonte única entre menu de contexto, Configurações e store.
     - Persistir o formato padrão do `Ctrl+C` (mantendo retrocompatibilidade com o formato atual) e o toggle "Célula única sempre em texto puro" em `src/renderer/stores/useSettingsStore.ts`, garantindo inclusão automática no backup e restauração de configurações (`REC-009`).
     - Expor os controles em `src/renderer/components/SettingsModal.tsx` usando exclusivamente `SearchableSelect` e `Tooltip`, acompanhados de mini-prévia em fonte monoespaçada gerada em tempo real pelas próprias funções de `gridCopy.ts` sobre um conjunto de exemplo (2 linhas por 2 colunas), estilizada via tokens CSS Clean e Dark.
     - Aplicar o formato padrão no handler de `Ctrl+C` de `ResultsGrid.tsx` (preservando a cópia nativa quando houver seleção livre de texto dentro de uma célula no modo Padrão), adicionar atalho complementar `Ctrl+Shift+C` (cópia com cabeçalho), aplicar fallback seguro com aviso discreto no toast quando `in` for acionado sobre múltiplas colunas e informar o formato aplicado no toast de confirmação.
     - Exibir tag `Ctrl+C` ao lado do formato padrão no menu de contexto de `ResultsGrid.tsx` e adicionar ícone discreto de estrela/alfinete à direita de cada opção (com `Tooltip`) para promover qualquer estilo a padrão em 1 clique sem abrir as Configurações.
   - Cobrir utilitários puros (`gridSelection.ts`, `gridCopy.ts`, `useSettingsStore.ts`) e fluxos principais com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar cada recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX` para cada recurso promovido.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar que `project_docs/checklist_master.md` (status `🧪` em `Recursos — Em Desenvolvimento`) e `status: em_testes` em `especificacao.md` estão sincronizados (`npm run sync:status`), atualizando o campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
   - Sincronizar o Trello (skill `sincronizar-trello`), movendo os cards para **Em Testes**.
6. NÃO marcar nenhum recurso como `✅ Concluído`, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status das ideias de origem (permanecem `🚀 Promovida`). Encerrar apresentando o roteiro de testes de cada recurso e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 2 — Evolução do Destaque de Valores Iguais (Filtro por Badge e Efeitos Visuais)

- **Itens:** IDEIA-065, IDEIA-066
- **Depende de:** Lote 1
- **Iniciado em:** 02-01-2027
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 2 do pacote v10 composto por IDEIA-065 (Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais — Inline ou Modal) e IDEIA-066 (Modos de Efeito Visual no Destaque de Valores Iguais — Paridade com o Auto-Refresh):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-31_pacote_atualizacoes_v10.md --lote 2`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-065 e IDEIA-066 na branch `feature/pacote-atualizacoes-v10` usando `npm run rec:promover` (sincronizando o Trello via skill `sincronizar-trello` após cada promoção) e preencher `especificacao.md` e `plano_desenvolvimento.md` de cada recurso.
2. Implementar as alterações nas camadas necessárias seguindo o Design System (tokens CSS Clean/Dark, proibido `title` nativo e `<select>` nativo — usar `Tooltip` e `SearchableSelect`; blindagem de detalhes técnicos na UI):
   - IDEIA-065:
     - Transformar a badge `south-grid-match-badge` em `src/renderer/components/ResultsGrid.tsx` em botão interativo que aplica filtro inline reversível derivando `displayedRows` via `useMemo` sobre `activeRows` (sem alterar o resultado original em memória nem re-executar consultas no banco), mantendo compatibilidade com `REC-046`, `REC-048`, `REC-049` e a navegação por setas do Lote 1.
     - Preservar na coluna `#` o índice original de cada linha no resultado completo.
     - Exibir chip de filtro ativo na barra da grade mostrando o critério e a contagem (`X de Y linhas`), limpeza em um clique (`×`) e via tecla `Esc`.
     - Suportar alternador de escopo no chip (`Mesma coluna` como padrão vs. `Qualquer coluna`), inversão (`=` / `≠` — "Excluir iguais") e empilhamento de múltiplos chips simultâneos (`activeMatchFilters`) em funil de filtragem com remoção e inversão individuais.
     - Adicionar ação secundária discreta junto à badge/chip (ou `Shift+Clique`) para abrir os registros correspondentes em modal compacto somente leitura com cópia rápida, preservando a Grade de Resultados principal intacta ao fundo.
     - Adicionar botão "Copiar como `WHERE`" gerando a cláusula SQL equivalente aos filtros ativos (igualdade, diferença e `IS NULL` / `IS NOT NULL`, com escape seguro de literais).
     - Limpar filtros automaticamente ao executar nova consulta ou alternar conjunto de resultados no Modo Script (`REC-038`), e reaplicar de forma transparente quando o Auto-Refresh (`REC-042`) atualizar os dados.
   - IDEIA-066:
     - Reaproveitar integralmente `LiveDiffEffectMode` (`flash`, `smooth`, `solid`, `border`, `off`), `isLiveDiffEffectMode`, `getLiveDiffEffectLabel` e `getNextLiveDiffEffectMode` de `src/renderer/utils/liveDiffEffect.ts` (`REC-044`), adicionando a opção `'inherit'` ("Seguir o mesmo efeito do Auto-Refresh") para manter paridade automática com o `REC-044` ou personalização independente.
     - Persistir a preferência em `src/renderer/stores/useSettingsStore.ts` (padrão `'solid'` para retrocompatibilidade com `REC-047`, incluída no backup/restauração do `REC-009`).
     - Expor em `src/renderer/components/SettingsModal.tsx` com `SearchableSelect`, `Tooltip` e mini-prévia ao vivo de célula de amostra animada refletindo o modo selecionado nos temas Clean e Dark.
     - Aplicar as classes/animações via tokens CSS em `src/renderer/styles/tokens.css` e `src/renderer/styles/global.css`, re-disparando suavemente o `Flash gradual` a cada troca de valor selecionado (por clique ou setas), preservando contorno âncora fixo diferenciado na célula de origem versus ocorrências iguais.
     - Adicionar ação discreta junto à badge `south-grid-match-badge` para troca rápida do efeito (`getNextLiveDiffEffectMode`) sincronizada imediatamente com `useSettingsStore.ts`.
     - No modo `off`, manter a badge de contagem visível e clicável (compatível com a filtragem da IDEIA-065), ocultando apenas o realce nas células; respeitar `prefers-reduced-motion` degradando `flash`/`smooth` para `solid`/`border`.
   - Cobrir lógica pura de filtragem em memória, geração de `WHERE`, resolução do modo `'inherit'` e persistência de configurações com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar cada recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX` para cada recurso promovido.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar sincronização de `project_docs/checklist_master.md` e `status: em_testes` em `especificacao.md` (`npm run sync:status`), atualizando o campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
   - Sincronizar o Trello (skill `sincronizar-trello`), movendo os cards para **Em Testes**.
6. NÃO marcar nenhum recurso como `✅ Concluído`, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status das ideias de origem (permanecem `🚀 Promovida`). Encerrar apresentando o roteiro de testes de cada recurso e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 3 — Preservação de Bytes Reais e Decodificação de Campos Binários

- **Itens:** IDEIA-071
- **Depende de:** Lote 2
- **Iniciado em:** —
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 3 do pacote v10 composto por IDEIA-071 (Preservação de Bytes Reais e Decodificação de Campos Binários para Texto no Painel de Valor):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-31_pacote_atualizacoes_v10.md --lote 3`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-071 na branch `feature/pacote-atualizacoes-v10` usando `npm run rec:promover` (sincronizando o Trello via skill `sincronizar-trello`) e preencher `especificacao.md` e `plano_desenvolvimento.md`.
2. Implementar as alterações nas camadas necessárias seguindo a separação estrita de processos Electron e o Design System (tokens CSS Clean/Dark, proibido `title` nativo e `<select>` nativo — usar `Tooltip` e `SearchableSelect`; blindagem de detalhes técnicos na UI):
   - Definir o contrato tipado `SerializedBinaryCell` (`{ __southType: 'binary', bytes, totalBytes, truncated, previewHex }`) em `src/shared/database.ts` e utilitários/type guards compartilhados quando aplicável.
   - Atualizar `normalizeQueryValue()` em `src/main/adapters/querySerializer.ts` para preservar os bytes reais até o teto seguro de 64 KB por célula (com `totalBytes`, flag `truncated` e `previewHex`), mantendo compatibilidade com PostgreSQL, MySQL/MariaDB e MSSQL.
   - Atualizar `src/renderer/components/ResultsGrid.tsx`, `src/renderer/utils/gridCopy.ts` e `src/renderer/utils/gridCalculations.ts` para exibir o preview compacto `0x... (N bytes)` na grade e preservar cópia e cálculos sem quebrar com o novo payload binário.
   - Integrar `SerializedBinaryCell` a `toByteArray()` em `src/renderer/utils/cellValueFormatter.ts` para que o hex-dump de `Binário (Hex)` exiba os bytes reais do campo.
   - Adicionar alternador `Hex | Texto` no `src/renderer/components/CellValuePanel.tsx` com seletor de codificação via `SearchableSelect` (`Auto`, `utf-8`, `windows-1252`, `utf-16le`), detecção automática inteligente (BOM `utf-16le`/`utf-16be`/`utf-8`, `TextDecoder('utf-8', { fatal: true })` e fallback para `windows-1252` com bytes típicos de acentuação em português como `0xE7`/`0xE3`), badge discreta da codificação detectada e aviso claro quando o conteúdo for truncado.
   - Memorizar a preferência (`Hex` vs `Texto` e codificação) em `localStorage`, manter busca interna sobre o texto decodificado e oferecer cópia rápida do texto limpo, literal hexadecimal (`0x...`) ou Base64.
   - Quando o texto decodificado for JSON, XML ou HTML válido, exibir atalho em 1 clique para abrir já formatado reaproveitando os formatadores de `cellValueFormatter.ts`.
   - Detectar cabeçalhos `gzip` (`0x1f 0x8b`) e `zlib` (`0x78 0x9c`/`0x78 0xda`) oferecendo descompressão em 1 clique via `DecompressionStream` nativo no *renderer* (sem bibliotecas externas).
   - Detectar assinaturas de imagem (`png`, `jpeg`, `gif`, `webp`) nos bytes iniciais e habilitar pré-visualização visual via `Blob`/`URL.createObjectURL` (com revogação segura no ciclo de vida), exibindo dimensões e opção de salvar arquivo (com aviso quando exceder o teto trafegado).
   - Cobrir serialização binária (incluindo truncamento 64 KB), detecção de codificação, descompressão, detecção de imagem e compatibilidade com `gridCopy.ts`/`gridCalculations.ts` com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar o recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX`.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar sincronização de `project_docs/checklist_master.md` e `status: em_testes` em `especificacao.md` (`npm run sync:status`), atualizando o campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
   - Sincronizar o Trello (skill `sincronizar-trello`), movendo o card para **Em Testes**.
6. NÃO marcar o recurso como `✅ Concluído`, NÃO criar arquivo em `project_docs/recursos_implementados/` e NÃO alterar o status da ideia de origem (permanece `🚀 Promovida`). Encerrar apresentando o roteiro de testes do recurso e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 4 — Visualização de Registro em Lista Vertical em Widget Destacável

- **Itens:** IDEIA-062
- **Depende de:** Lote 3
- **Iniciado em:** —
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 4 do pacote v10 composto por IDEIA-062 (Visualização de Registro em Lista Vertical — Colunas por Linha — em Widget Destacável):
0. Executar `npm run harness:lotes -- iniciar project_docs/planos/lotes/2026-12-31_pacote_atualizacoes_v10.md --lote 4`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-062 na branch `feature/pacote-atualizacoes-v10` usando `npm run rec:promover` (sincronizando o Trello via skill `sincronizar-trello`) e preencher `especificacao.md` e `plano_desenvolvimento.md`.
2. Implementar as alterações nas camadas necessárias seguindo a separação estrita de processos Electron e o Design System (tokens CSS Clean/Dark, proibido `title` nativo e `<select>` nativo — usar `Tooltip` e `SearchableSelect`; blindagem de detalhes técnicos na UI):
   - Generalizar a infraestrutura de janela flutuante em `src/main/calcWidgetManager.ts` (ou módulo dedicado reutilizando a mesma base) para suportar o widget de registro (`BrowserWindow` sem moldura, `resizable: true`, `alwaysOnTop`, persistência de posição/tamanho com clamping multi-monitor e sincronização de tema Clean/Dark/Dev), atualizando os contratos tipados em `src/shared/ipc.ts` e exposição mínima em `src/preload/`.
   - Atualizar o roteamento leve em `src/renderer/main.tsx` para suportar `?widget=record` com sincronização em tempo real do registro selecionado, navegação e tema.
   - Criar o componente de corpo único reutilizável `RecordInspectorBody` (seguindo o padrão de `CalcMetricsBody`) e integrá-lo como terceira aba (`Cálculo | Valor | Registro`) em `src/renderer/components/ResultsAuxPanel.tsx`, permitindo alternar entre modo acoplado e janela flutuante com o mesmo código e memorizando a preferência do usuário.
   - Implementar filtro rápido instantâneo por nome de coluna ou valor e botão de um clique "Ocultar nulos/vazios".
   - Adicionar navegação de registros no cabeçalho (botões Anterior/Próximo, indicador `Linha X de Y` e atalhos `Alt+↑`/`Alt+↓`), mantendo a `ResultsGrid` intacta.
   - Implementar cópia em 1 clique do valor de cada campo (com feedback visual `Check`) e ação no cabeçalho para copiar todos os campos visíveis (respeitando filtro e ocultação de nulos) em JSON ou pares `chave: valor`.
   - Adicionar acionamento via duplo clique no número da linha `#` na `ResultsGrid.tsx`, botão discreto na barra da grade e atalho `Alt+R`.
   - Implementar colunas favoritas fixadas no topo da lista (ícone discreto de alfinete/estrela por linha, persistido em `localStorage` pela assinatura de colunas/tabela ativa).
   - Implementar "Fixar como referência (Pin)" no cabeçalho para congelar o registro atual e comparar diferenças ao vivo lado a lado com a nova linha selecionada na `ResultsGrid`, destacando campos divergentes com opção "Mostrar só diferenças", integralmente em memória e via tokens CSS Clean e Dark.
   - Cobrir utilitários puros (filtragem, formatação de cópia, ordenação de favoritos, comparação de registro de referência e compatibilidade com `SerializedBinaryCell`) com testes unitários em `tests/`.
3. Validar a compilação/build com `npm run build` e os testes com `npm test`.
4. Executar o linter com `npm run lint` e garantir 0 erros.
5. Levar o recurso para a fase de testes (`🧪 Em Testes`), seguindo a Fase 2.5 da skill `ciclo-vida-recursos`:
   - Executar `npm run rec:testar -- --rec REC-XXX`.
   - Preencher `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Confirmar sincronização de `project_docs/checklist_master.md` e `status: em_testes` em `especificacao.md` (`npm run sync:status`), atualizando o campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
   - Sincronizar o Trello (skill `sincronizar-trello`), movendo o card para **Em Testes**.
6. NÃO marcar o recurso como `✅ Concluído`, NÃO criar arquivo em `project_docs/recursos_implementados/` e NÃO alterar o status da ideia de origem (permanece `🚀 Promovida`). Encerrar apresentando o roteiro de testes do recurso e aguardar a homologação do usuário.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado (ao concluir os 4 lotes, encerrar o pacote aguardando homologação).
```
