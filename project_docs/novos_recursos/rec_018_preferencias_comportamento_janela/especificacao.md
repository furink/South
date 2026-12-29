---
tipo: especificacao
rec: REC-018
titulo: Preferências de Comportamento da Janela (Iniciar Maximizado e Minimizar para a Bandeja)
ideia:
  - IDEIA-031
rf:
  - RF-023
status: concluido
criado: 2026-12-19
atualizado: 2026-12-19
---
# Especificação: Preferências de Comportamento da Janela (Iniciar Maximizado e Minimizar para a Bandeja)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-031`  
> **Requisito Funcional:** `RF-023`

## Visão Geral
Adicionar preferências de comportamento e ciclo de vida da janela principal na seção **Geral** da página de Configurações do Sistema (`REC-009`), com escopo **completo** alinhado em 19-12-2026:

1. **Iniciar com janela maximizada** (`startMaximized`, padrão `false`): abre a janela principal maximizada na inicialização do South.
2. **Minimizar para a bandeja ao fechar** (`minimizeToTrayOnClose`, padrão `false`): intercepta o fechamento da janela (`close`) para ocultar o aplicativo na bandeja do sistema (*System Tray*) mantendo-o em execução em segundo plano, com restauração rápida por clique no ícone ou menu de contexto.
3. **Menu inteligente da bandeja do sistema (*System Tray*)**: evolui o `createAppTray()` existente em `src/main/index.ts` para listar conexões ativas com indicador visual de status/ambiente, disponibilizar ação rápida **"Desconectar todas"**, além das ações **Abrir South** e **Sair**.
4. **Memória de geometria e monitor**: quando *Iniciar com janela maximizada* estiver desativado, persistir e restaurar a última posição (`x`, `y`), dimensão (`width`, `height`) e monitor em que a janela estava ao fechar, validando a visibilidade nos monitores ativos (`screen.getAllDisplays()`) para impedir janelas fora da tela após mudança de configuração de vídeo.

Ambas as opções de configuração nascem **desativadas por padrão** (`false`), preservando integralmente o comportamento atual do aplicativo para usuários existentes.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-023 | Permitir configurar **Iniciar com janela maximizada** e **Minimizar para a bandeja ao fechar** (ambas `false` por padrão), manter menu inteligente na bandeja com conexões ativas e ação **Desconectar todas**, e restaurar a última geometria/monitor válido da janela quando não iniciada maximizada. | Alta |

## Requisitos Técnicos
- **Persistência no processo principal (`src/main/`):**
  - Criar módulo dedicado `src/main/windowPreferences.ts` persistindo em `path.join(app.getPath('userData'), 'storage', 'window-preferences.json')` (naturalmente isolado entre produção e Modo Dev via `resolveDevUserDataPath`).
  - Estrutura sugerida de preferências:
    - `startMaximized: boolean` (padrão `false`)
    - `minimizeToTrayOnClose: boolean` (padrão `false`)
    - `zoomFactor: number` (compartilhado com `REC-020`, faixa `0.75`–`1.50`, padrão `1.0`)
    - `bounds: { x: number; y: number; width: number; height: number } | null`
  - Escrita segura e leitura com fallback resiliente para valores padrão caso o arquivo não exista ou esteja corrompido.
- **Memória de geometria e múltiplos monitores:**
  - Usar `screen.getAllDisplays()` para validar se o retângulo salvo intersecta a `workArea` de algum monitor conectado (com margem mínima visível). Caso não seja válido, utilizar tamanho padrão (`1360×860`) centralizado.
  - Salvar os `bounds` somente quando a janela não estiver maximizada nem minimizada (`!win.isMaximized() && !win.isMinimized()`), com *debounce* nos eventos `resize` e `move` e gravação final antes do fechamento/encerramento.
  - Aplicar `minWidth: 1024` e `minHeight: 680` ao normalizar dimensões restauradas.
- **Ciclo de vida da janela e bandeja (`src/main/index.ts`):**
  - Ao criar a `BrowserWindow`, aplicar os `bounds` restaurados quando `startMaximized` for `false` e chamar `mainWindow.maximize()` quando `startMaximized` for `true`.
  - No evento `close` da `BrowserWindow`:
    - Se `quitRequested` ou `allowWindowClose` estiver ativo (encerramento explícito via menu **Sair**, `app.quit()`, `AutoUpdaterService` ou confirmação `APP_CONFIRM_CLOSE`), seguir fluxo normal de fechamento respeitando a proteção de transações abertas (`APP_BEFORE_CLOSE`).
    - Caso contrário, se `minimizeToTrayOnClose` estiver `true` e o ícone de bandeja estiver disponível (`appTray !== null`), chamar `event.preventDefault()` e `mainWindow.hide()` sem encerrar conexões nem disparar aviso de transação pendente.
  - Garantir que `before-quit` marque `quitRequested = true` antes de processar o encerramento real, mantendo compatibilidade total com `AutoUpdaterService` (`REC-010`) e com a verificação de transações abertas (`hasOpenTransactions()`).
  - Atualizar dinamicamente o menu de contexto do `Tray` sempre que uma conexão for conectada, desconectada, salva, removida ou via `disconnectAll()` (ex.: exibir sublista ou itens informativos das conexões ativas com nome/ambiente e status, item **Desconectar todas** habilitado somente quando houver conexões ativas, separador, **Abrir South** e **Sair**).
  - Reutilizar os micro-ícones já existentes em `build/` através de `resolveAppIcon()` (`tray-icon-16.png` no Windows e `tray-icon.png` nas demais plataformas).
- **Contratos IPC (`src/shared/ipc.ts` e `src/preload/index.ts`):**
  - Adicionar tipos compartilhados para preferências de janela (`WindowPreferences` / `WindowPreferencesPatch`) e canais:
    - `WINDOW_GET_PREFERENCES`: `'south:window:get-preferences'`
    - `WINDOW_UPDATE_PREFERENCES`: `'south:window:update-preferences'`
  - Expor métodos tipados em `SouthApi` via `contextBridge` (mantendo `IPC_CHANNELS` sincronizado inline no `preload`, conforme comentário de `sandbox: true`).
  - Caso o usuário altere `minimizeToTrayOnClose` para `true` e `appTray` ainda não tenha sido criado, garantir tentativa segura de inicialização.
- **Segurança e separação de processos:**
  - Nenhuma operação de `fs`, `Tray`, `screen` ou `BrowserWindow` no `renderer`.
  - Nenhum dado sensível (senhas, chaves SSH) armazenado em `window-preferences.json` ou exibido no menu da bandeja.

## Interface / UX
- Na página de Configurações do Sistema (`SettingsModal.tsx`), seção **Geral**, adicionar o bloco **Comportamento da janela** com dois *switches* estilizados exclusivamente com tokens CSS (Clean e Dark):
  - **Iniciar com janela maximizada** — descrição: *"Abre a janela principal ocupando toda a tela ao iniciar o aplicativo. Quando desativado, o South restaura a última posição e tamanho utilizados."*
  - **Minimizar para a bandeja ao fechar** — descrição: *"Ao fechar a janela, o aplicativo continua em execução na bandeja do sistema para preservar conexões e abas abertas."*
- Registrar os novos itens na busca de configurações (`src/renderer/utils/settingsSearch.ts`) para que sejam encontrados por palavras como *"maximizado"*, *"janela"*, *"bandeja"*, *"fechar"* e *"monitor"*.
- **Blindagem de termos técnicos:** nunca exibir termos internos como `BrowserWindow`, `System Tray`, `bounds`, `userData`, `IPC` ou nomes de propriedades em rótulos, descrições, tooltips ou no menu da bandeja.
- **Tooltips e selects:** não utilizar atributo nativo `title="..."`; usar exclusivamente o componente oficial `Tooltip` quando necessário.
- **Menu da bandeja (português claro):**
  - Quando não houver conexões ativas: item desabilitado *"Nenhuma conexão ativa"*.
  - Quando houver conexões ativas: cabeçalho discreto *"Conexões ativas (N)"*, um item por conexão ativa indicando nome e ambiente (ex.: `"App Principal · Produção"`), além do item **"Desconectar todas"** (caso existam transações abertas, focar a janela e acionar a confirmação segura já existente ou notificar o usuário antes de encerrar).
  - Separador → **"Abrir South"** → **"Sair"**.

## Critérios de Aceite
- [ ] Ambas as opções (**Iniciar com janela maximizada** e **Minimizar para a bandeja ao fechar**) aparecem na seção **Geral** de Configurações com valor padrão desativado (`false`) e são indexadas na busca interna.
- [ ] Com **Iniciar com janela maximizada** ativado, ao reabrir o aplicativo a janela principal inicia maximizada.
- [ ] Com **Iniciar com janela maximizada** desativado, ao redimensionar/mover a janela e reabrir o aplicativo, a última posição, dimensão e monitor válidos são restaurados (ou fallback centralizado caso o monitor anterior não esteja mais conectado).
- [ ] Com **Minimizar para a bandeja ao fechar** ativado, clicar no botão de fechar oculta a janela sem encerrar o processo nem desconectar sessões; clicar no ícone da bandeja ou em **Abrir South** restaura a janela.
- [ ] Clicar em **Sair** no menu da bandeja encerra o aplicativo definitivamente (respeitando o alerta de transações abertas, quando aplicável).
- [ ] O menu da bandeja reflete em tempo real as conexões ativas e a ação **Desconectar todas** encerra as sessões ativas (ou solicita confirmação se houver transação aberta).
- [ ] O fluxo de atualização automática (`AutoUpdaterService`) continua encerrando/reiniciando o aplicativo corretamente mesmo com **Minimizar para a bandeja ao fechar** ativado.
- [ ] Todos os textos de UI e menu da bandeja estão em pt-BR sem vazamento de termos técnicos, usando apenas tokens CSS nos temas Clean e Dark.
- [ ] Validações `npm test`, `npm run lint` e `npm run build` concluídas com sucesso e homologação aprovada pelo usuário.

## Dependências
- `REC-002` (ícones em `build/` reutilizados na bandeja).
- `REC-009` (página de Configurações do Sistema — `SettingsModal.tsx`).
- `REC-010` (compatibilidade do encerramento real com `AutoUpdaterService`).
- Sinergia direta com `REC-019` (ao estar oculta na bandeja, nova tentativa de abertura restaura a janela) e `REC-020` (pode compartilhar o arquivo `window-preferences.json` no processo principal).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_018_preferencias_comportamento_janela.md](../../recursos_implementados/rec_018_preferencias_comportamento_janela.md)
- **Ideia de Origem:** [IDEIA-031: Preferências de Comportamento da Janela (Iniciar Maximizado e Minimizar para a Bandeja)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-031)
- **Requisito Funcional:** [RF-023](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
