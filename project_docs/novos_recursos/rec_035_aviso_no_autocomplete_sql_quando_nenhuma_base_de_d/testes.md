---
tipo: testes
rec: REC-035
titulo: Aviso no Autocomplete SQL quando nenhuma base de dados estiver selecionada
ideia:
  - IDEIA-048
rf:
  - RF-040
status_homologacao: homologado
inicio_testes: 2026-12-28
conclusao_testes: 2026-12-28
atualizado: 2026-12-28
---
# Plano e Registro de Testes: Aviso no Autocomplete SQL quando nenhuma base de dados estiver selecionada

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron`)
- [x] Compilação React Renderer (`npm run build:renderer`)
- [x] Análise Estática ESLint (`npm run lint` — 0 erros)
- [x] Testes Unitários Vitest (`npm test` — 41 arquivos, 354 testes passando; incluindo 13 cenários em `tests/sqlAutocompleteEmptyState.test.ts` e atualização em `tests/activeDatabaseContext.test.ts`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Sinalização preventiva na toolbar (MySQL/MSSQL sem base padrão/ativa) | O seletor de base da toolbar exibe **"Selecionar base"** com destaque visual sutil nos modos Clean e Dark, substituindo "Base padrão" | ✅ Aprovado |
| CT-02 | Seleção inline da base + recarga automática (`Ctrl+Espaço` ou após `.`) | Popup exibe aviso **"Nenhuma base selecionada"** seguido da lista de bases navegável por `↑`/`↓` + `Enter` ou clique; ao escolher uma base, o foco/cursor permanecem no editor e as sugestões recarregam imediatamente | ✅ Aprovado |
| CT-03 | Botão **Abrir seletor completo** | Clicar em **Abrir seletor completo** (ou **Selecionar base** no banner) fecha o popup orientativo e abre o seletor da toolbar com busca e atualização | ✅ Aprovado |
| CT-04 | Sugestão *cross-database* em `FROM` / `JOIN` | Sem base ativa em `FROM` ou `JOIN`, exibe banner compacto acima da lista sugerindo nomes das bases disponíveis; confirmar insere `<banco>.` e reabre o autocomplete listando as tabelas daquela base | ✅ Aprovado |
| CT-05 | Supressão inteligente com `USE <banco>;` ou qualificador explícito | Quando houver `USE <banco>;` acima do cursor ou referência qualificada (`banco.tabela`), o aviso de ausência de base não é exibido | ✅ Aprovado |
| CT-06 | Reaproveitamento do estado vazio (alias/tabela não encontrado e aba sem conexão) | Digitar `xyz.` exibe `"xyz" não encontrado` com orientação clara; acionar `Ctrl+Espaço` em aba sem conexão exibe **"Nenhuma conexão ativa"** | ✅ Aprovado |
| CT-07 | Gatilho não-intrusivo em palavras-chave iniciais | Sem base ativa, digitar `SEL` ou `WI` no início da consulta **não** exibe o aviso de ausência de base; o aviso só abre automaticamente em contextos de metadados (`FROM`, `JOIN`, `UPDATE`, `INTO` ou após `.`) ou via `Ctrl+Espaço` | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 28-12-2026 | Ao selecionar uma base no popup *cross-database* (`select * from gruppe10_portal.`), as sugestões exibiam todos os esquemas/bancos em vez das tabelas da base escolhida | Carregamento sob demanda de tabelas/views via `onRequestDatabaseObjects` + mesclagem de `objectsByScope` da conexão em `App.tsx` e `SqlEditorPane.tsx`; correção do `database` dos esquemas MySQL em `useQueryTabsStore.ts`; filtro estrito de `dbFilter` e exclusão de auto-referência `db.db` em `sqlAutocomplete.ts`; indicador `"Carregando tabelas da base selecionada..."`; teste de regressão em `tests/sqlAutocompleteEmptyState.test.ts` | ✅ Resolvido |
| 28-12-2026 | CT-03: botões "Selecionar base" / "Abrir seletor completo" não abriam o seletor de bases | Criado `openDbSelector()` explícito com `e.stopPropagation()`/`e.nativeEvent.stopPropagation()` no `onMouseDown`, evitando fechamento imediato pelo listener externo de `mousedown`; quando bloqueado por transação aberta/execução, botões ficam desabilitados com tooltip explicativa (`SqlEditorPane.tsx`, `global.css`) | ✅ Resolvido |
| 28-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 7 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_035_aviso_no_autocomplete_sql_quando_nenhuma_base_de_d.md](../../recursos_implementados/rec_035_aviso_no_autocomplete_sql_quando_nenhuma_base_de_d.md)
- **Ideia de Origem:** [IDEIA-048: Aviso no Autocomplete SQL quando nenhuma base de dados estiver selecionada](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-048)
- **Requisito Funcional:** [RF-040](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
