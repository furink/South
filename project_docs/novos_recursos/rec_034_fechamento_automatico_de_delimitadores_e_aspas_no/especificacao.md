---
tipo: especificacao
rec: REC-034
titulo: Fechamento Automático de Delimitadores e Aspas no Editor SQL (Auto-Close)
ideia:
  - IDEIA-050
rf:
  - RF-039
status: concluido
criado: 2026-12-28
atualizado: 2026-12-28
---
# Especificação: Fechamento Automático de Delimitadores e Aspas no Editor SQL (Auto-Close)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-050`  
> **Requisito Funcional:** `RF-039`

## Visão Geral
Aprimorar o motor de digitação do Editor SQL para fechar automaticamente pares de delimitadores e aspas ao digitar o caractere de abertura, mantendo aderência total ao padrão de formatação ativo na toolbar (`Clássico` vs. `South` — `REC-017`), ao dialeto da conexão ativa, à indentação contextual (`REC-023`) e à pilha atômica de Desfazer/Refazer (`REC-031`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-039 | Fechamento automático de delimitadores e aspas no Editor SQL (Auto-Close) sincronizado com o padrão de formatação ativo e com o dialeto do banco | Alta |

## Requisitos Técnicos
- **Utilitário puro (`src/renderer/utils/sqlAutoClose.ts`):**
  - Sincronização com `formatterStyle` (`south` vs. `classic`):
    - **South:** `(`, `[`, `{` inserem `(  )`, `[  ]`, `{  }` posicionando o cursor no centro (`( | )`, `[ | ]`, `{ | }`).
    - **Clássico:** `(`, `[`, `{` inserem `()`, `[]`, `{}` posicionando o cursor no centro (`(|)`, `[|]`, `{|}`).
  - **Aspas e crase condicional:**
    - `'` e `"` fecham sem espaço (`'|'`, `"|"`).
    - `` ` `` (crase) fecha automaticamente apenas quando `engine === 'mysql'` (MySQL/MariaDB), sem interferir em PostgreSQL ou MSSQL.
  - **Envolvimento de seleção (*wrap selection*):**
    - Digitar um caractere de abertura com texto selecionado envolve o trecho respeitando o padrão ativo (South com espaços internos para `(`, `[`, `{`; Clássico sem espaços; aspas e crase sempre sem espaço).
    - Mantém o texto interno selecionado após o envolvimento.
  - **Sobrescrita inteligente consciente de espaço (*overtype*):**
    - Ao digitar `)`, `]`, `}`, `'`, `"` ou `` ` `` com cursor imediatamente antes do fechamento (ou antes de um único espaço seguido de `)`, `]`, `}` no modo South), apenas avança o cursor após o fechamento sem duplicar o caractere.
  - **`Enter` inteligente dentro de agrupadores vazios:**
    - Estando com o cursor no centro de `( | )`, `[ | ]`, `{ | }`, `(|)`, `[|]` ou `{|}`, expande para 3 linhas preservando a indentação da linha atual (`REC-023`) mais um nível interno (`  `), deixando o cursor na linha central indentada.
  - **Remoção pareada com `Backspace`:**
    - Estando com cursor sem seleção no centro de um par vazio (`'|'`, `"|"`, `` `|` ``, `( | )`, `[ | ]`, `{ | }`, `(|)`, `[|]`, `{|}`), remove abertura, eventuais espaços internos e fechamento em um único passo atômico no Undo/Redo.
  - **Proteções de borda:**
    - Não realizar auto-close quando o cursor estiver imediatamente antes de caractere alfanumérico/underscore (exceto quando há seleção para wrap).
    - Não realizar auto-close dentro de strings ou comentários SQL (para aspas e agrupadores). Exceção: `overtype` e `Backspace` pareado em aspas vazias `'|'`, `"|"`, `` `|` `` continuam funcionando corretamente porque o cursor se encontra justamente entre o par recém-inserido.
- **Preferência nas Configurações (`src/renderer/stores/useSettingsStore.ts`, `SettingsModal.tsx`, `settingsSearch.ts`):**
  - Campo booleano `editor.autoCloseEnabled` (padrão: `true`), persistido e sanitizado com fallback seguro.
  - Switch na seção **Editor SQL & Formatador** logo abaixo de "Manter indentação automática ao quebrar linha", com tooltip oficial estilizada e indexação na busca de configurações.
- **Integração no Editor SQL (`src/renderer/components/SqlEditorPane.tsx`):**
  - Executado no `handleEditorKeyDown` quando `autoCloseEnabled` está ativo e não há composição IME ativa.
  - Não dispara em combinações com `Ctrl`/`Cmd`/`Alt`.
  - Registra cada operação como passo atômico na pilha de Undo/Redo (`kind: 'auto_close'` ou `'indent'` no `Enter` inteligente).

## Interface / UX
- Novo switch em **Configurações → Editor SQL & Formatador**: "Fechar automaticamente delimitadores e aspas", com descrição clara em linguagem amigável citando o comportamento para os padrões Clássico e South.
- Uso exclusivo de tokens CSS, `ToggleSwitch` e `Tooltip` oficiais (Clean e Dark).
- Sem atributos `title="..."` e sem `<select>` nativos.

## Critérios de Aceite
- [ ] Modo South insere `(  )`, `[  ]`, `{  }` com cursor no centro; modo Clássico insere `()`, `[]`, `{}`.
- [ ] Aspas `'` e `"` fecham sem espaço; crase `` ` `` fecha apenas em MySQL/MariaDB.
- [ ] Wrap de seleção respeita modo South/Clássico e mantém seleção interna.
- [ ] Overtype pula espaço interno (quando houver) e fechamento existente sem duplicar.
- [ ] `Enter` inteligente expande agrupador vazio em 3 linhas com indentação contextual (`REC-023`).
- [ ] `Backspace` pareado remove abertura, espaços internos e fechamento em um único passo atômico no Undo/Redo.
- [ ] Proteção contra auto-close dentro de strings/comentários e antes de alfanuméricos.
- [ ] Switch de ativação/desativação em Configurações → Editor SQL & Formatador (padrão ativo).
- [ ] Testes unitários em `tests/sqlAutoClose.test.ts`, além de `npm run lint`, `npm test` e `npm run build` sem erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-017` (Formatador SQL com padrões Clássico e South) — já implementado.
- `REC-023` (Indentação automática contextual ao quebrar linha) — já implementado.
- `REC-031` (Histórico de edição Undo/Redo por aba) — já implementado.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_034_fechamento_automatico_de_delimitadores_e_aspas_no.md](../../recursos_implementados/rec_034_fechamento_automatico_de_delimitadores_e_aspas_no.md)
- **Ideia de Origem:** [IDEIA-050: Fechamento Automático de Delimitadores e Aspas no Editor SQL (Auto-Close)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-050)
- **Requisito Funcional:** [RF-039](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
