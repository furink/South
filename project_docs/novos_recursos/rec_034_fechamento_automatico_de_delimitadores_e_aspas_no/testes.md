---
tipo: testes
rec: REC-034
titulo: Fechamento Automático de Delimitadores e Aspas no Editor SQL (Auto-Close)
ideia:
  - IDEIA-050
rf:
  - RF-039
status_homologacao: homologado
inicio_testes: 2026-12-28
conclusao_testes: 2026-12-28
atualizado: 2026-12-28
---
# Plano e Registro de Testes: Fechamento Automático de Delimitadores e Aspas no Editor SQL (Auto-Close)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron`)
- [x] Compilação React Renderer (`npm run build:renderer`)
- [x] Análise Estática ESLint (`npm run lint` — 0 erros)
- [x] Testes Unitários Vitest (`npm test` — 40 arquivos, 341 testes passando; incluindo 16 cenários em `tests/sqlAutoClose.test.ts` e validação em `tests/settingsStore.test.ts`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Agrupadores no modo **South** | Ao digitar `(`, `[` ou `{`, insere `(  )`, `[  ]` ou `{  }` posicionando o cursor no centro | ✅ Aprovado |
| CT-02 | Agrupadores no modo **Clássico** | Ao digitar `(`, `[` ou `{`, insere `()`, `[]` ou `{}` posicionando o cursor no centro | ✅ Aprovado |
| CT-03 | Aspas e crase por dialeto | `'` e `"` fecham sem espaço em todos os motores; crase (`` ` ``) fecha automaticamente apenas em abas MySQL/MariaDB | ✅ Aprovado |
| CT-04 | `Enter` inteligente em agrupadores vazios | Pressionar `Enter` em `( | ✅ Aprovado | ]`, `{ | }`, `( | )`, `[ | ]` ou `{ | }` expande em 3 linhas com indentação contextual | ⬜ Pendente |
| CT-05 | Wrap de seleção | Selecionar um trecho e digitar `(`, `[`, `{`, `'`, `"` (ou `` ` `` em MySQL) envolve o trecho respeitando o padrão ativo e mantém a seleção interna | ✅ Aprovado |
| CT-06 | Overtype consciente de espaço | Digitar `)` em `( 'valor' | ✅ Aprovado | ⬜ Pendente |
| CT-07 | Remoção pareada com `Backspace` e Undo/Redo | Pressionar `Backspace` em `' | ✅ Aprovado | "`, `( | )`, `[ | ]`, `{ | }`, `( | )`, `[ | ]`, `{ | }` remove o par completo em um único passo atômico no `Ctrl+Z` | ⬜ Pendente |
| CT-08 | Proteções dentro de strings/comentários e antes de alfanumérico | Não duplica delimitadores dentro de strings, comentários `--` ou `/* ... */`, nem imediatamente antes de letras/números | ✅ Aprovado |
| CT-09 | Switch nas Configurações | Em **Configurações → Editor SQL & Formatador**, desativar "Fechar automaticamente delimitadores e aspas" desliga o comportamento; reativar restaura imediatamente (Clean e Dark) | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 28-12-2026 | Ajuste em teste existente `tests/settingsStore.test.ts` após inclusão da preferência `autoCloseEnabled` | Expectativa atualizada com `autoCloseEnabled: true` | ✅ Resolvido |
| 28-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 9 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_034_fechamento_automatico_de_delimitadores_e_aspas_no.md](../../recursos_implementados/rec_034_fechamento_automatico_de_delimitadores_e_aspas_no.md)
- **Ideia de Origem:** [IDEIA-050: Fechamento Automático de Delimitadores e Aspas no Editor SQL (Auto-Close)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-050)
- **Requisito Funcional:** [RF-039](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
