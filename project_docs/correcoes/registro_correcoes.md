# Registro de Correções — South

| ID | Título | Status | Severidade | Data |
|---|---|---|---|---|
| BUG-001 | Dropdown de sugestões SQL aparece fixo na base do editor, distante do cursor | ✅ Corrigido | Média | 17-12-2026 |
| BUG-002 | Falha no download do auto-update no Windows por divergência de nome do instalador NSIS (espaços vs. hífens/pontos) | ✅ Corrigido | Alta | 18-12-2026 |
| BUG-003 | Erro de banco de dados inexistente no MSSQL é exibido como usuário ou senha inválidos | ✅ Corrigido | Média | 21-12-2026 |
| BUG-004 | Ordem das conexões no menu lateral diverge entre o modo expandido e o modo recolhido | ✅ Corrigido | Média | 21-12-2026 |
| BUG-005 | Perda de fluidez na digitação do Editor SQL quando há grades de resultado carregadas | ✅ Corrigido | Alta | 28-12-2026 |
| BUG-006 | Contraste ilegível no hover dos botões `south-btn-danger` (ex.: Confirmar Desconexão) | ✅ Corrigido | Média | 28-12-2026 |
| BUG-007 | Loop infinito de retry no carregamento de colunas do autocomplete SQL após falha de conexão (`Carregando colunas das tabelas...` preso) | ✅ Corrigido | Média | 28-12-2026 |

## Registro Detalhado de Correções

### BUG-001: Dropdown de sugestões SQL aparece fixo na base do editor, distante do cursor

- **Status:** ✅ Corrigido
- **Severidade:** Média
- **Recurso Afetado:** `RF-003` (Editor SQL Multi-abas)
- **Data de Registro:** 17-12-2026
- **Data de Homologação:** 21-12-2026

**Descrição:**
Ao digitar no Editor SQL (ou acionar `Ctrl+Espaço`), o menu suspenso de sugestões contextuais (`south-autocomplete-menu`) é exibido fixo na parte inferior esquerda da área de código, ficando distante da linha e coluna onde o cursor está posicionado.

**Passos para Reproduzir:**
1. Conectar em qualquer banco de dados e abrir uma aba do Editor SQL.
2. Digitar um prefixo de palavra-chave (ex.: `se`) na primeira linha do editor.
3. Observar que o dropdown de sugestões (`SELECT`, `SET`) surge ancorado na base do painel do editor, longe do cursor.

**Causa Raiz Técnica:**
Em `src/renderer/styles/global.css` (`.south-autocomplete-menu`), o menu está posicionado estaticamente com `position: absolute; left: var(--space-3); bottom: var(--space-3);`, sem cálculo dinâmico das coordenadas do cursor (`selectionStart`) nem compensação de rolagem (`scrollTop` / `scrollLeft`) em `src/renderer/components/SqlEditorPane.tsx`.

**Direcionamento da Correção:**
Calcular dinamicamente as coordenadas `(top, left)` do cursor no `<textarea>` (via elemento espelho ou métricas da fonte monoespaçada + posição de linha/coluna e rolagem), ancorando o dropdown logo abaixo da linha do cursor e aplicando inversão automática (*flip*) para cima ou deslocamento horizontal quando estiver próximo às bordas do painel.

**Correção Aplicada (18-12-2026 — homologada pelo usuário em 21-12-2026):**
Implementado o módulo `src/renderer/utils/caretPosition.ts` (`measureTextareaCaretViewport` via elemento espelho com réplica dos estilos computados + compensação de `scrollTop`/`scrollLeft` e `computeAutocompletePopupPosition` com inversão automática para cima e deslocamento horizontal junto às bordas). Removido o posicionamento estático em `src/renderer/styles/global.css` (`.south-autocomplete-menu`) e integrado ao `src/renderer/components/SqlEditorPane.tsx` com recálculo em digitação, rolagem e redimensionamento da janela. Validado por testes unitários em `tests/sqlAutocomplete.test.ts`.

### BUG-002: Falha no download do auto-update no Windows por divergência de nome do instalador NSIS (espaços vs. hífens/pontos)

- **Status:** ✅ Corrigido
- **Severidade:** Alta
- **Recurso Afetado:** `REC-010` (Atualização Automática Multiplataforma — Auto-Update via GitHub Releases)
- **Data de Registro:** 18-12-2026
- **Data de Resolução:** 18-12-2026

**Descrição:**
Na versão de produção no Windows (`v1.1.0`), o atualizador automático detecta corretamente a nova release `v1.2.0` (`Disponível: v1.2.0`), mas falha ao concluir o processo exibindo a mensagem genérica de erro ("Não foi possível concluir a verificação de atualizações agora. Tente novamente mais tarde.").

**Passos para Reproduzir:**
1. Executar a versão instalada `v1.1.0` do South no Windows com a release `v1.2.0` publicada no GitHub Releases.
2. Abrir as Configurações → Atualizações do Aplicativo e acionar a verificação/atualização.
3. Observar que a versão `v1.2.0` é reconhecida, porém o download falha imediatamente com mensagem de atenção.

**Causa Raiz Técnica:**
O bloco `build.nsis` em `package.json` não definia `artifactName`, fazendo o `electron-builder` gerar o instalador Windows com espaços (`South Setup 1.2.0.exe` e `South Setup 1.2.0.exe.blockmap`), enquanto o manifesto `latest.yml` registra o nome normalizado com hífens (`South-Setup-1.2.0.exe`). Ao publicar os artefatos via `softprops/action-gh-release` em `.github/workflows/release.yml`, o GitHub Releases substitui espaços por pontos no nome dos assets (`South.Setup.1.2.0.exe` e `South.Setup.1.2.0.exe.blockmap`). Assim, o cliente lê `latest.yml`, tenta baixar `South-Setup-1.2.0.exe` e recebe HTTP 404.

**Solução Aplicada:**
1. Adicionado `"artifactName": "${productName}-Setup-${version}.${ext}"` em `build.nsis` no `package.json` para eliminar espaços no nome do instalador NSIS gerado nas próximas releases.
2. Adicionado o step `Validar consistência dos manifestos latest*.yml` no job `release` de `.github/workflows/release.yml` para garantir que nenhum nome em `url`/`path` contenha espaços e que todos os arquivos referenciados existam exatamente com o nome esperado em `release/` antes da criação da release no GitHub.
3. *Ação manual pontual para a release `v1.2.0`:* renomear no GitHub Releases os assets `South.Setup.1.2.0.exe` → `South-Setup-1.2.0.exe` e `South.Setup.1.2.0.exe.blockmap` → `South-Setup-1.2.0.exe.blockmap` para destravar imediatamente a atualização da `v1.1.0` para a `v1.2.0`.

**Arquivos Alterados:**
- `package.json`
- `.github/workflows/release.yml`

### BUG-003: Erro de banco de dados inexistente no MSSQL é exibido como usuário ou senha inválidos

- **Status:** ✅ Corrigido
- **Severidade:** Média
- **Recurso Afetado:** `RF-001` (Gerenciamento de Conexões / Sanitização de Erros)
- **Data de Registro:** 21-12-2026
- **Data de Homologação:** 21-12-2026

**Descrição:**
Ao configurar ou testar uma conexão com servidor SQL Server (MSSQL) usando host, porta, usuário e senha corretos, porém com um nome de banco de dados inexistente ou inválido (ex.: `postgres`), o modal **Nova Conexão** exibe a mensagem enganosa `"Usuário ou senha inválidos para o servidor de banco de dados."`, induzindo o usuário a revisar credenciais que estão corretas.

**Passos para Reproduzir:**
1. Abrir o modal **Nova Conexão** e selecionar o motor **SQL Server (MSSQL)**.
2. Preencher servidor, porta (`1433`), usuário e senha válidos.
3. Informar no campo **Banco de dados** um nome inexistente (ex.: `postgres`).
4. Clicar em **Testar Conexão** e observar a mensagem de usuário ou senha inválidos.

**Causa Raiz Técnica:**
Em `src/main/adapters/adapterRegistry.ts` (`sanitizeDatabaseError`), a verificação de falha de autenticação (`code === 'ELOGIN'` ou `message.includes('login failed')`) é executada **antes** da verificação de banco de dados inexistente (`code === '3D000'`, `code === 'ER_BAD_DB_ERROR'`, `message.includes('cannot open database')`). No MSSQL (`tedious` / `mssql`), quando o banco não existe, o servidor retorna o código `ELOGIN` acompanhado da mensagem `Cannot open database "<db>" requested by the login. The login failed.`, fazendo o erro cair no bloco de credenciais inválidas antes de atingir o bloco de banco não encontrado.

**Direcionamento da Correção:**
1. Inverter a ordem de avaliação em `sanitizeDatabaseError` (`src/main/adapters/adapterRegistry.ts`), verificando os padrões de banco inexistente (`3D000`, `ER_BAD_DB_ERROR`, `cannot open database`, `does not exist`, `unknown database`) **antes** de `ELOGIN` / `login failed`.
2. Adicionar testes unitários em `tests/` cobrindo a sanitização do erro MSSQL de banco inexistente com `code: 'ELOGIN'` e mensagem `Cannot open database ... The login failed.`.

**Correção Aplicada (21-12-2026 — homologada pelo usuário em 21-12-2026):**
1. Em `src/main/adapters/adapterRegistry.ts` (`sanitizeDatabaseError`), o bloco de banco inexistente (`4060`, `3D000`, `ER_BAD_DB_ERROR`, `does not exist`, `unknown database`, `cannot open database`) passou a ser avaliado antes do bloco de credenciais (`ELOGIN`/`login failed`), inspecionando também erros aninhados (`originalError`, `info`, `precedingErrors`).
2. Causa raiz adicional identificada no `tedious` (`node_modules/tedious/lib/token/handler.js`, `Login7TokenHandler.onErrorMessage`): quando o SQL Server rejeita a abertura de um banco inexistente, ele envia dois tokens em sequência (erro `4060` e depois erro `18456`), e o driver sobrescreve `this.loginError`, descartando o `4060` e o texto `Cannot open database`. Em `src/main/adapters/mssqlAdapter.ts`, `testConnection` e `connect` passaram a usar `resolveMssqlConnectionError` (`isMssqlLoginError` + sonda parametrizada `SELECT state FROM sys.databases WHERE name = @dbName` com `database: ''`) para diferenciar banco inexistente, banco offline (`state !== 0`), falta de permissão (`state === 0`) e credenciais realmente inválidas (falha também na sonda). Testes em `tests/pacoteV8Lote1.test.ts`.

### BUG-004: Ordem das conexões no menu lateral diverge entre o modo expandido e o modo recolhido

- **Status:** ✅ Corrigido
- **Severidade:** Média
- **Recurso Afetado:** `REC-004` (Menu Lateral de Conexões Colapsável — Modo Compacto)
- **Data de Registro:** 21-12-2026
- **Data de Homologação:** 21-12-2026

**Descrição:**
Quando há conexões distribuídas em grupos distintos (ex.: `Gruppe` e `Poly`), a ordem de exibição dos itens na barra lateral muda ao alternar entre o modo expandido e o modo recolhido (`south-conn-rail`). No modo expandido, os itens aparecem agrupados e ordenados alfabeticamente por grupo (ex.: `Gruppe / Portal`, `Poly / Dev`, `Poly / Prod`), enquanto no modo recolhido aparecem na ordem bruta de armazenamento (ex.: `Poly / Dev`, `Gruppe / Portal`, `Poly / Prod`), quebrando a previsibilidade visual e a memória muscular do usuário ao alternar o estado do menu.

**Passos para Reproduzir:**
1. Cadastrar conexões pertencentes a grupos diferentes cuja ordem de criação/armazenamento difira da ordem alfabética dos grupos (ex.: criar primeiro `Dev` no grupo `Poly`, depois `Portal` no grupo `Gruppe` e `Prod` no grupo `Poly`).
2. Observar a ordem exibida com o menu lateral expandido (`Portal`, `Dev`, `Prod`).
3. Recolher o menu lateral (`Recolher` ou `Ctrl+B`) e passar o cursor sobre os itens compactos para inspecionar as tooltips.
4. Observar que a ordem dos itens mudou (`Dev`, `Portal`, `Prod`).

**Causa Raiz Técnica:**
Em `src/renderer/components/ConnectionsSidebar.tsx`, o modo expandido renderiza as conexões a partir de `grouped = groupConnections(filtered)` (definido em `src/renderer/stores/useConnectionsStore.ts`), que agrupa por `group` (`Geral` primeiro, seguido de ordenação alfabética `pt-BR`). Já o modo recolhido (`.south-conn-rail`, linha 234) itera diretamente sobre o array bruto `connections.map(...)`, ignorando o ordenamento de `groupConnections`.

**Direcionamento da Correção:**
1. Derivar a lista ordenada do modo recolhido em `src/renderer/components/ConnectionsSidebar.tsx` achatando `groupConnections(connections)` (ex.: `const railConnections = groupConnections(connections).flatMap(({ items }) => items);`), garantindo paridade exata de ordem com o modo expandido (e avaliar opcionalmente se `searchQuery` também deve ser respeitado ou se o modo recolhido deve sempre exibir todas as conexões ordenadas por grupo).
2. Adicionar teste unitário em `tests/` validando que a ordenação dos itens no modo recolhido corresponde à ordem dos grupos no modo expandido.

**Correção Aplicada (21-12-2026 — homologada pelo usuário em 21-12-2026):**
Em `src/renderer/components/ConnectionsSidebar.tsx` o rail recolhido (`.south-conn-rail`) passou a iterar `groupConnections(connections).flatMap(({ items }) => items)`, com paridade de ordem com o modo expandido. Testes em `tests/pacoteV8Lote1.test.ts`.

### BUG-005: Perda de fluidez na digitação do Editor SQL quando há grades de resultado carregadas

- **Status:** ✅ Corrigido
- **Severidade:** Alta
- **Recurso Afetado:** `RF-003` (Editor SQL Multi-abas) / `ResultsGrid`
- **Data de Registro:** 28-12-2026
- **Data de Homologação:** 28-12-2026

**Descrição:**
Ao carregar uma ou várias grades de resultado na aba do Editor SQL, a digitação de SQL perde fluidez (atraso perceptível por tecla pressionada).

**Passos para Reproduzir:**
1. Executar uma ou mais consultas SQL que retornem linhas na grade de resultados.
2. Digitar continuamente no Editor SQL.
3. Observar perda de fluidez/latência na digitação proporcional ao tamanho da grade carregada.

**Causa Raiz Técnica:**
1. Em `src/renderer/App.tsx`, cinco callbacks passados para `<ResultsGrid>` (`onSelectScriptStep`, `onJumpToScriptStep`, `onResumeScriptFromStep`, `onCommitDryRun` e `onRollbackDryRun`) eram funções *inline* recriadas a cada renderização de `App`. Como cada tecla pressionada dispara `updateTabSql` (atualizando `tabs` no `useQueryTabsStore`), `App` re-renderizava e **invalidava completamente o `React.memo` de `ResultsGrid`**, forçando a reconciliação inteira da tabela a cada caractere digitado.
2. *Fator agravante estrutural (para evolução futura):* `src/renderer/components/ResultsGrid.tsx` renderiza todas as linhas × colunas sem virtualização e instancia um componente `<Tooltip>` individual por célula (`<td>`).

**Correção Aplicada (28-12-2026 — homologada pelo usuário em 28-12-2026):**
1. Memoizados os cinco callbacks de `<ResultsGrid>` em `src/renderer/App.tsx` com `useCallback` + refs (`activeQueryTabRef` / `selectedConnectionRef`), garantindo estabilidade referencial durante a digitação para que `React.memo(ResultsGrid)` ignore re-renderizações enquanto apenas o texto SQL muda.
2. Substituídas as instâncias individuais de `<Tooltip>` em cada célula `<td>` de `src/renderer/components/ResultsGrid.tsx` por uma única tooltip delegada no nível do `<tbody>` (`onMouseOver`/`onMouseOut`/`onFocus`/`onBlur`), reaproveitando `.south-tooltip`, `createPortal` e `computeTooltipPosition` (com leitura sob demanda de `cell.textContent` sem duplicar valores longos em atributos HTML e sem `title="..."` nativo).

### BUG-006: Contraste ilegível no hover dos botões `south-btn-danger` (ex.: Confirmar Desconexão)

- **Status:** ✅ Corrigido
- **Severidade:** Média
- **Recurso Afetado:** Design System (`src/renderer/styles/tokens.css`, `src/renderer/styles/global.css`)
- **Data de Registro:** 28-12-2026
- **Data de Homologação:** 28-12-2026

**Descrição:**
Ao passar o cursor sobre botões destrutivos (ex.: **Confirmar Desconexão** no cabeçalho e **Confirmar** no card de conexão da barra lateral), o fundo fica claro e o texto branco se torna ilegível no modo Clean (e com contraste incorreto no Dark).

**Causa Raiz Técnica:**
Em `src/renderer/styles/global.css`, `.south-btn-danger` não possuía regra `:hover`. Assim, `.south-btn:hover` (maior especificidade: `(0,2,0)`) sobrescrevia o fundo vermelho por `--color-surface-hover` enquanto mantinha `color: var(--color-on-danger)` (`#FFFFFF`). Auditoria completa em `global.css` confirmou que `.south-btn-danger` era o único botão com esse defeito (os demais casos com `--color-on-brand`/`--color-on-danger` já possuíam `:hover` próprio ou são badges/ícones estáticos).

**Correção Aplicada (28-12-2026 — homologada pelo usuário em 28-12-2026):**
1. Adicionado o token `--color-danger-hover` em `src/renderer/styles/tokens.css` (Clean: `#B91C1C`; Dark: `#EF4444`).
2. Adicionada a regra `.south-btn-danger:hover` em `src/renderer/styles/global.css` aplicando `--color-danger-hover` no fundo/borda e preservando `--color-on-danger` no texto — corrigindo simultaneamente os 8 usos de `south-btn-danger` no app (`App.tsx`, `ConnectionsSidebar.tsx`, `DestructiveGuardModal.tsx`, `PendingTransactionModal.tsx`, `ResultsGrid.tsx`, `SettingsModal.tsx` e `SqlEditorPane.tsx`).

### BUG-007: Loop infinito de retry no carregamento de colunas do autocomplete SQL após falha de conexão

- **Status:** ✅ Corrigido
- **Severidade:** Média
- **Recurso Afetado:** `REC-016` / `REC-027` (Autocomplete Contextual SQL — carregamento de colunas sob demanda)
- **Data de Registro:** 28-12-2026
- **Data de Resolução:** 28-12-2026

**Descrição:**
Ao acionar o autocomplete em uma referência qualificada de tabela/alias (ex.: `ods.`) quando ocorre falha na conexão ou na consulta de metadados do banco de dados, o popup permanece preso indefinidamente exibindo `"Carregando colunas das tabelas..."`, disparando novas tentativas contínuas a cada 60 ms.

**Causa Raiz Técnica:**
1. Em `src/renderer/stores/useQueryTabsStore.ts` (`loadTableColumnsForAutocomplete`), o bloco `catch` removia a chave de `loadingColumnsByTableKey` sem registrar cooldown de falha nem popular `columnsByTableKey[cacheKey]`. Como o `useEffect` em `src/renderer/components/SqlEditorPane.tsx` observa `loadingColumnsByTableKey` e dispara novo carregamento sempre que `columnsByTableKey[key] === undefined && !loadingColumnsByTableKey[key]`, qualquer erro resultava em loop infinito de retries.
2. O mesmo `useEffect` em `SqlEditorPane.tsx` incluía `onRequestTableColumns` (arrow function inline criada em `App.tsx`) diretamente no array de dependências, cancelando e reagendando o timer de 60 ms a cada re-render de `App` (diferentemente de `onRequestDatabaseObjectsRef`, já estabilizado com `useRef`).

**Solução Aplicada:**
1. Adicionado cooldown de 30 segundos (`COLUMN_FETCH_FAILURE_COOLDOWN_MS` e `columnLoadRetryAfterByTableKey`) em `src/renderer/stores/useQueryTabsStore.ts`, evitando novas chamadas automáticas imediatas após falha, com limpeza automática em sucesso, chamada `force: true`, `clearAutocompleteColumnsCache()` e `closeTabsForConnection()`.
2. Estabilizado `onRequestTableColumns` via `onRequestTableColumnsRef` em `src/renderer/components/SqlEditorPane.tsx` e repassado `columnLoadRetryAfterByTableKey` a partir de `src/renderer/App.tsx`.
3. Adicionado teste unitário cobrindo falha, bloqueio durante cooldown, bypass com `force: true` e limpeza por conexão em `tests/queryTabsStore.test.ts`.

**Arquivos Alterados:**
- `src/renderer/stores/useQueryTabsStore.ts`
- `src/renderer/components/SqlEditorPane.tsx`
- `src/renderer/App.tsx`
- `tests/queryTabsStore.test.ts`
