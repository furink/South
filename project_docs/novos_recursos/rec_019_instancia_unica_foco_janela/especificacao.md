---
tipo: especificacao
rec: REC-019
titulo: Instância Única do Aplicativo com Foco na Janela Principal
ideia:
  - IDEIA-032
rf:
  - RF-024
status: concluido
criado: 2026-12-19
atualizado: 2026-12-19
---
# Especificação: Instância Única do Aplicativo com Foco na Janela Principal

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-032`  
> **Requisito Funcional:** `RF-024`

## Visão Geral
Garantir que o South execute apenas uma instância ativa por ambiente no sistema operacional utilizando o mecanismo nativo de bloqueio de instância única do Electron (`app.requestSingleInstanceLock()` e evento `second-instance`).

Quando o usuário acionar novamente o atalho ou ícone do aplicativo enquanto ele já estiver em execução, o processo secundário deve encerrar imediatamente e a instância existente deve restaurar (caso minimizada), exibir (caso oculta na bandeja do sistema de `REC-018`) e trazer a janela principal para o primeiro plano.

> **Escopo alinhado em 19-12-2026:** esta entrega cobre **apenas** o bloqueio de instância única e a restauração/foco da janela principal. A abertura direta de arquivos `.sql` via argumentos de linha de comando no evento `second-instance` fica **fora deste escopo** e será tratada quando o Gerenciador Interno de Scripts (`IDEIA-038`) entrar em desenvolvimento.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-024 | Garantir instância única por ambiente (`userData`), encerrando processos duplicados imediatamente e restaurando/exibindo/focando a janela principal existente (inclusive se oculta na bandeja do sistema). | Alta |

## Requisitos Técnicos
- **Ordem de inicialização em `src/main/index.ts`:**
  - Chamar `app.requestSingleInstanceLock()` **imediatamente após** a definição do `userData` de desenvolvimento (`if (devUserDataPath) { app.setPath('userData', devUserDataPath); }`) e **antes** de `app.whenReady().then(...)` ou criação da `BrowserWindow`.
  - Esse posicionamento garante compatibilidade total com o Modo Dev (`REC-003`): como o diretório `userData` é isolado em desenvolvimento, uma instância de desenvolvimento pode continuar rodando simultaneamente com a versão instalada em produção.
- **Tratamento da segunda instância:**
  - Se `requestSingleInstanceLock()` retornar `false`, encerrar o processo secundário imediatamente via `app.quit()` e não registrar handlers IPC, não criar bandeja nem iniciar `AutoUpdaterService`.
  - Se retornar `true`, registrar o listener `app.on('second-instance', () => { ... })` antes de `app.whenReady()` (ou garantindo cobertura desde o início) para acionar a restauração e foco da janela principal existente (`focusMainWindow()`).
- **Lógica de restauração/foco testável:**
  - Extrair helper puro (ex.: em `src/main/singleInstance.ts`) que recebe uma interface mínima da janela (`isDestroyed`, `isMinimized`, `restore`, `show`, `focus`) e executa a sequência segura:
    1. Se minimizada (`isMinimized()`), chamar `restore()`.
    2. Chamar `show()` (essencial para trazer de volta janelas ocultas na bandeja via `REC-018`).
    3. Chamar `focus()` para trazer para o primeiro plano.
  - Caso ainda não exista janela disponível (ou esteja destruída) quando o app já estiver pronto (`app.isReady()`), delegar para `createMainWindow()`.
- **Multiplataforma:**
  - Windows e Linux: `app.requestSingleInstanceLock()` + `second-instance` atuam de forma nativa via lock baseado em `userData`.
  - macOS: além do lock de instância única, preservar o handler `app.on('activate')` existente para reexibir/recriar a janela ao clicar no ícone do Dock.

## Interface / UX
- Sem alterações visuais em telas ou modais.
- O comportamento percebido pelo usuário é imediato e transparente: clicar no ícone do South com o aplicativo já aberto traz a sessão atual para a frente (desfazendo minimização ou restauração a partir da bandeja do sistema), sem abrir uma segunda janela duplicada.

## Critérios de Aceite
- [ ] Executar uma segunda instância do South no mesmo ambiente encerra o novo processo imediatamente sem criar janela extra, bandeja duplicada ou segunda conexão.
- [ ] Quando a janela principal está minimizada, acionar novamente o aplicativo restaura e foca a janela existente.
- [ ] Quando a janela principal está oculta na bandeja do sistema (`REC-018`), acionar novamente o aplicativo exibe e foca a janela existente.
- [ ] O isolamento entre instância de produção e Modo Dev (`REC-003`) permanece funcionando via `userData` separado.
- [ ] Abertura de arquivos `.sql` via CLI permanece explicitamente fora deste escopo (reservada para `IDEIA-038`).
- [ ] Validações `npm test`, `npm run lint` e `npm run build` concluídas com sucesso e homologação aprovada pelo usuário.

## Dependências
- `REC-003` (isolamento de `userData` no Modo Dev).
- Sinergia direta com `REC-018` (restaurar janela oculta na bandeja do sistema).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_019_instancia_unica_foco_janela.md](../../recursos_implementados/rec_019_instancia_unica_foco_janela.md)
- **Ideia de Origem:** [IDEIA-032: Instância Única do Aplicativo com Foco na Janela Principal](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-032)
- **Requisito Funcional:** [RF-024](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
