---
tipo: plano_lotes
titulo: Pacote de Atualizações v8
branch: feature/pacote-atualizacoes-v8
criado: 2026-12-22
atualizado: 2026-12-28
---

# Pacote de Atualizações v8

Registro retroativo dos lotes executados antes da criação do controle formal. As datas de início não foram registradas na época. Os próximos lotes do pacote devem ser acrescentados aqui pelo `/planejar-goal`.

## Lote 1 — Conexões: banco padrão, mensagens de erro e ordenação

- **Itens:** REC-026, BUG-003, BUG-004
- **Depende de:** —
- **Iniciado em:** —
- **Concluído em:** —

### Prompt

```text
Registro retroativo: lote já executado (commit 20da2e6). O prompt original não foi preservado.
```

## Lote 2 — Aliases no autocomplete e destaque semântico

- **Itens:** REC-027, REC-028
- **Depende de:** Lote 1
- **Iniciado em:** —
- **Concluído em:** —

### Prompt

```text
Registro retroativo: lote já executado (commit e41f824). O prompt original não foi preservado.
```

## Lote 3 — Ergonomia visual do Editor SQL (Indent-Rainbow e cursor por ambiente)

- **Itens:** IDEIA-044, IDEIA-045
- **Depende de:** Lote 2
- **Iniciado em:** —
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 3 na branch feature/pacote-atualizacoes-v8 composto por IDEIA-044 (Coloração de Níveis de Indentação — Indent-Rainbow) e IDEIA-045 (Customização do Estilo e Cor do Cursor do Editor SQL por Ambiente):
0. Executar `npm run harness:lotes -- iniciar 2026-12-22_pacote_atualizacoes_v8.md --lote 3`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-044 e IDEIA-045 via `npm run rec:promover -- --ideia IDEIA-044` e `npm run rec:promover -- --ideia IDEIA-045`, preenchendo `especificacao.md` e `plano_desenvolvimento.md` conforme `project_docs/novas_ideias/registro_ideias.md`.
2. Implementar ambos os recursos garantindo convivência harmônica com o destaque semântico (Lote 2) e exclusivamente com tokens CSS (Clean e Dark), Tooltip oficial e `SearchableSelect` (sem `title="..."` e sem `<select>`):
   - IDEIA-044: 7 faixas suaves na sequência literal do arco-íris a partir da coluna 0, passo configurável (padrão `2`), controle de intensidade (Suave / Normal), sinalização sutil de indentação desalinhada e switch nas Configurações (`Editor / Formatador`).
   - IDEIA-045: 6 estilos de cursor (Linha, Bloco, Sublinhado, Linha fina, Contorno de bloco, Sublinhado fino), cor dinâmica por ambiente (Dev verde, Homolog âmbar, Prod vermelho) com toggle nas Configurações, destaque sutil da linha ativa, estilo de piscar (Piscar / Suave / Sólido) e preview ao vivo nas Configurações.
3. Adicionar testes unitários em `tests/` cobrindo cálculo de níveis/alinhamento do Indent-Rainbow e resolução de estilo/cor/posicionamento do cursor por ambiente.
4. Validar com `npm run lint`, `npm test` e `npm run build` (0 erros).
5. Levar ambos os recursos para `🧪 Em Testes` via `npm run rec:testar -- --rec REC-XXX`, preencher `testes.md`, atualizar `especificacao_geral_sistema.md` e `glossario.md` se aplicável, e rodar `npm run sync:status -- --check` e `npm run audit:frontmatter`.
6. NÃO marcar nenhum recurso como ✅ Concluído, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status das ideias de origem (permanecem 🚀 Promovida). Liberar o escritório virtual (`npm run agt:status -- --liberar`) e apresentar o roteiro de testes para homologação.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 4 — Histórico de edição (Undo/Redo) e layout configurável Editor/Grade

- **Itens:** IDEIA-042, IDEIA-047
- **Depende de:** Lote 3
- **Iniciado em:** 23-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 4 na branch feature/pacote-atualizacoes-v8 composto por IDEIA-042 (Suporte a Desfazer Ctrl+Z e Refazer Ctrl+Y no Editor SQL) e IDEIA-047 (Layout Configurável do Editor SQL e Grade de Resultados):
0. Executar `npm run harness:lotes -- iniciar 2026-12-22_pacote_atualizacoes_v8.md --lote 4`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-042 e IDEIA-047 via `npm run rec:promover -- --ideia IDEIA-042` e `npm run rec:promover -- --ideia IDEIA-047`, preenchendo `especificacao.md` e `plano_desenvolvimento.md` conforme `project_docs/novas_ideias/registro_ideias.md`.
2. Implementar ambos os recursos respeitando tokens CSS (Clean/Dark), Tooltip oficial e `SearchableSelect` (sem `title="..."` e sem `<select>`):
   - IDEIA-042: pilha de histórico independente por aba na store do editor (limite configurável/seguro, restauração de `selectionStart`/`selectionEnd`), atalhos `Ctrl+Z`, `Ctrl+Y`, `Ctrl+Shift+Z` / `Cmd+Z` / `Cmd+Shift+Z`, coalescência de digitação contínua, snapshots atômicos em autocomplete/formatação/indentação e botões discretos de Desfazer/Refazer na toolbar com tooltips estilizadas.
   - IDEIA-047: modos Vertical (padrão), Horizontal (Editor | Grade) e Horizontal Invertido (Grade | Editor), padrão global nas Configurações + override por aba, toggle rápido + botão contextual Inverter lados (⇄) no cabeçalho da Grade, proporções independentes (`verticalRatio` e `horizontalRatio`) integradas ao `PanelResizer` (`REC-025`) e presets `80/20` / `50/50` / `20/80` + duplo clique `50/50`, compactação responsiva da toolbar do Editor, fallback automático *Auto-Stack* em janela estreita sem sobrescrever preferência e atalho `Ctrl+Alt+L`.
3. Adicionar testes unitários em `tests/` cobrindo a pilha de Undo/Redo (digitação, autocomplete, formatação, troca de abas) e a lógica de layout/proporções/*Auto-Stack*.
4. Validar com `npm run lint`, `npm test` e `npm run build` (0 erros).
5. Levar ambos os recursos para `🧪 Em Testes` via `npm run rec:testar -- --rec REC-XXX`, preencher `testes.md`, atualizar `especificacao_geral_sistema.md` e `glossario.md` se aplicável, e rodar `npm run sync:status -- --check` e `npm run audit:frontmatter`.
6. NÃO marcar nenhum recurso como ✅ Concluído, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status das ideias de origem (permanecem 🚀 Promovida). Liberar o escritório virtual (`npm run agt:status -- --liberar`) e apresentar o roteiro de testes para homologação.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 5 — Produtividade de digitação no Editor SQL (Comentário por atalho e Auto-Close)

- **Itens:** IDEIA-049, IDEIA-050
- **Depende de:** Lote 4
- **Iniciado em:** 28-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 5 na branch feature/pacote-atualizacoes-v8 composto por IDEIA-049 (Atalho Ctrl+/ para Comentar e Descomentar Linhas no Editor SQL) e IDEIA-050 (Fechamento Automático de Delimitadores e Aspas no Editor SQL — Auto-Close):
0. Executar `npm run harness:lotes -- iniciar 2026-12-22_pacote_atualizacoes_v8.md --lote 5`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-049 e IDEIA-050 via `npm run rec:promover -- --ideia IDEIA-049` e `npm run rec:promover -- --ideia IDEIA-050`, preenchendo `especificacao.md` e `plano_desenvolvimento.md` conforme `project_docs/novas_ideias/registro_ideias.md`.
2. Implementar ambos os recursos garantindo integração atômica com `sqlEditorHistory.ts` (REC-031), convivência com `REC-023` (indentação automática), `REC-028` (destaque semântico) e `REC-029` (Indent-Rainbow), usando exclusivamente tokens CSS (Clean/Dark), Tooltip oficial e `SearchableSelect` (sem `title="..."` e sem `<select>`):
   - IDEIA-049: utilitário puro para alternância de comentário de linha (`Ctrl+/` / `Cmd+/`, menor indentação comum, pulando linhas vazias, com suporte a `e.key === '/'`, `e.code === 'Slash'`, `e.code === 'NumpadDivide'` e fallback `Ctrl+;` para ABNT2) e comentário de bloco na seleção (`Ctrl+Shift+/` / `Cmd+Shift+/` com `/* ... */`), preservando a seleção, sem disparar autocomplete e registrando passo atômico no Undo/Redo.
   - IDEIA-050: utilitário puro para Auto-Close sincronizado com o padrão de formatação ativo (`South` insere `(  )`/`[  ]`/`{  }` com cursor no centro; `Clássico` insere `()`/`[]`/`{}`), aspas `'` e `"` sem espaço, crase condicional apenas em MySQL/MariaDB, `Enter` inteligente dentro de agrupadores vazios integrado à `REC-023`, wrap de seleção, overtype consciente de espaço, remoção pareada com `Backspace` (atômica no Undo/Redo), proteção contra fechamento indesejado dentro de strings/comentários ou antes de alfanuméricos, e switch de ativação (padrão ativo) em Configurações → Editor SQL & Formatador.
3. Adicionar testes unitários em `tests/` cobrindo todos os cenários de alternância de comentários (linha única, multi-linha, linhas vazias, indentação mista, bloco inline, ABNT2) e do motor Auto-Close (South vs Clássico, crase por dialeto, Enter inteligente, wrap, overtype, Backspace pareado, casos de borda).
4. Validar com `npm run lint`, `npm test` e `npm run build` (0 erros).
5. Levar ambos os recursos para `🧪 Em Testes` via `npm run rec:testar -- --rec REC-XXX`, preencher `testes.md`, atualizar `especificacao_geral_sistema.md` e `glossario.md` se aplicável, e rodar `npm run sync:status -- --check` e `npm run audit:frontmatter`.
6. NÃO marcar nenhum recurso como ✅ Concluído, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status das ideias de origem (permanecem 🚀 Promovida). Liberar o escritório virtual (`npm run agt:status -- --liberar`) e apresentar o roteiro de testes para homologação.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```

## Lote 6 — Experiência orientativa no Autocomplete SQL sem base ativa

- **Itens:** IDEIA-048
- **Depende de:** Lote 5
- **Iniciado em:** 28-12-2026
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 6 na branch feature/pacote-atualizacoes-v8 composto por IDEIA-048 (Aviso no Autocomplete SQL quando nenhuma base de dados estiver selecionada):
0. Executar `npm run harness:lotes -- iniciar 2026-12-22_pacote_atualizacoes_v8.md --lote 6`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Promover IDEIA-048 via `npm run rec:promover -- --ideia IDEIA-048`, preenchendo `especificacao.md` e `plano_desenvolvimento.md` conforme `project_docs/novas_ideias/registro_ideias.md`.
2. Implementar os 5 itens de IDEIA-048 em `src/renderer/components/SqlEditorPane.tsx`, `src/renderer/utils/sqlAutocomplete.ts` e `src/renderer/styles/global.css`, usando exclusivamente tokens CSS (Clean/Dark), Tooltip oficial e `SearchableSelect` (sem `title="..."` e sem `<select>`) e linguagem amigável sem termos técnicos internos na UI:
   - Seleção inline da base + recarga automática: exibir aviso curto seguido da lista de bases disponíveis (`availableDatabases`), navegável por `↑`/`↓` + `Enter` ou clique (com opção para abrir o seletor completo via `onOpenDatabaseSelector`). Ao selecionar uma base, chamar `onDatabaseContextChange`, preservar foco/posição do cursor e reabrir/recarregar imediatamente o autocomplete com tabelas e colunas da base escolhida.
   - Sinalização preventiva na toolbar: corrigir `formatActiveDatabaseTriggerLabel` em `SqlEditorPane.tsx` para exibir `"Selecionar base"` com destaque visual sutil via tokens CSS (Clean e Dark) quando `effectiveActiveDatabase` estiver vazio, substituindo `"Base padrão"`.
   - Sugestão *cross-database* em `FROM` / `JOIN`: quando não houver base ativa, sugerir nomes das bases disponíveis inserindo `<banco>.` e reabrindo o autocomplete automaticamente (`reopenAutocomplete: true`) para listar as tabelas. Não exibir o aviso quando já houver qualificador explícito (`banco.tabela`) ou `USE <banco>;` acima do cursor.
   - Reaproveitamento do estado vazio orientativo: reutilizar o mesmo componente de estado vazio no popup (`Ctrl+Espaço` ou após `.`) quando a tabela/alias referenciado não for localizado na base ativa ou quando a aba estiver sem conexão ativa.
   - Gatilho não-intrusivo: exibir o aviso automaticamente apenas em contextos dependentes de metadados (`FROM`, `JOIN`, `UPDATE`, `INTO` ou após `alias.`/`tabela.`) ou sob acionamento explícito (`Ctrl+Espaço`), sem interromper a digitação de palavras-chave iniciais (`SELECT`, `WITH`, etc.).
3. Adicionar testes unitários em `tests/` cobrindo aviso/seleção inline, `formatActiveDatabaseTriggerLabel`, sugestão *cross-database*, detecção de `USE <banco>;` e qualificador explícito, estados vazios orientativos e gatilho não-intrusivo.
4. Validar com `npm run lint`, `npm test` e `npm run build` (0 erros).
5. Levar o recurso para `🧪 Em Testes` via `npm run rec:testar -- --rec REC-XXX`, preencher `testes.md`, atualizar `especificacao_geral_sistema.md` e `glossario.md` se aplicável, e rodar `npm run sync:status -- --check` e `npm run audit:frontmatter`.
6. NÃO marcar o recurso como ✅ Concluído, NÃO criar arquivo em `project_docs/recursos_implementados/` e NÃO alterar o status da ideia de origem (permanece 🚀 Promovida). Liberar o escritório virtual (`npm run agt:status -- --liberar`) e apresentar o roteiro de testes para homologação.
7. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```
