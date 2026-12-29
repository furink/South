---
tipo: especificacao
rec: REC-023
titulo: Indentação Automática Contextual no Editor SQL com Opção nas Configurações
ideia:
  - IDEIA-037
rf:
  - RF-028
status: concluido
criado: 2026-12-21
atualizado: 2026-12-21
---
# Especificação: Indentação Automática Contextual no Editor SQL com Opção nas Configurações

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-037`  
> **Requisito Funcional:** `RF-028`

## Visão Geral
Implementa indentação automática contextual ao pressionar `Enter` no Editor SQL (`RF-003`), mantendo a indentação da linha superior durante a escrita de instruções multilinhas e retornando à coluna inicial após ponto e vírgula (`;`). Inclui controle persistido por switch na seção **Editor SQL & Formatador** das Configurações (`REC-009`), ativado por padrão.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-028 | Indentação automática contextual ao pressionar `Enter` com os 3 cenários canônicos e opção persistida nas Configurações (padrão ativado) | Média |

## Requisitos Técnicos
- **Decisão alinhada (21-12-2026):**
  - **Cenário 1:** linha indentada sem `;` ao final preserva exatamente os espaços ou tabulações iniciais na nova linha.
  - **Cenário 2:** linha indentada encerrada com `;` (ignorando espaços em branco finais) retorna à coluna `0` na nova linha.
  - **Cenário 3:** linha sem indentação (com ou sem `;`) permanece na coluna `0` na nova linha.
  - Switch persistido na seção **Editor SQL & Formatador** das Configurações, ativado por padrão (`true`).
  - Sem conflito com confirmação de item aberto no autocomplete nem perda do histórico nativo de desfazer/refazer (`Ctrl+Z` / `Ctrl+Y`).
  - Incremento automático após abertura de parêntese `(` e recuo inteligente (*Smart Outdent*) ficam fora do escopo desta entrega.
- **Arquivos alterados:**
  - `src/renderer/utils/sqlTools.ts`: função pura exportada `computeEnterIndent(prevLine: string): string`.
  - `src/renderer/stores/useSettingsStore.ts`: propriedade booleana `autoIndentContextual` (padrão `true`) em `EditorSettings`, com fallback seguro em `sanitizeSettings`.
  - `src/renderer/components/SqlEditorPane.tsx`: interceptação de `Enter` (após verificação do autocomplete e sem modificadores) com `document.execCommand('insertText', ...)` para preservar o histórico de desfazer/refazer e fallback controlado.
  - `src/renderer/components/SettingsModal.tsx`: switch *"Manter indentação automática ao quebrar linha"* com componente oficial `Tooltip`.
  - `src/renderer/utils/settingsSearch.ts`: palavras-chave de busca para localização rápida da opção via `Ctrl+F`.
  - `tests/sqlTools.test.ts` e `tests/settingsStore.test.ts`: testes unitários dos 3 cenários canônicos, espaços finais após `;`, default e sanitização.

## Interface / UX
- Novo controle do tipo *switch* em **Configurações → Editor SQL & Formatador → Formatador SQL e Pré-visualização**, em linguagem clara e funcional, sem exposição de nomes técnicos internos, com `Tooltip` estilizada (Clean/Dark).

## Critérios de Aceite
- [x] Os 3 cenários canônicos ao pressionar `Enter` funcionam conforme especificado.
- [x] Opção persistida nas Configurações com valor padrão ativado (`true`).
- [x] Confirmação do autocomplete via `Enter` e histórico de desfazer/refazer preservados.
- [x] Interface segue as diretrizes de UI (tokens CSS, componente oficial `Tooltip`, sem `title=` e sem `<select>`).
- [x] Validações de lint, tipagem, testes e build executadas com sucesso.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `RF-003` (Editor SQL).
- `REC-009` (Página de Configurações do Sistema).
- `REC-016` (Autocomplete contextual inteligente no Editor SQL).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_023_editor_indentacao_automatica_contextual.md](../../recursos_implementados/rec_023_editor_indentacao_automatica_contextual.md)
- **Ideia de Origem:** [IDEIA-037: Indentação Automática Contextual no Editor SQL com Opção nas Configurações](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-037)
- **Requisito Funcional:** [RF-028](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
