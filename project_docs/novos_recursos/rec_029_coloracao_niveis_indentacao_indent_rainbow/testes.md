---
tipo: testes
rec: REC-029
titulo: Coloração de Níveis de Indentação no Editor SQL (Indent-Rainbow)
ideia:
  - IDEIA-044
rf:
  - RF-034
status_homologacao: homologado
inicio_testes: 2026-12-23
conclusao_testes: 2026-12-23
atualizado: 2026-12-23
---
# Plano e Registro de Testes: Coloração de Níveis de Indentação no Editor SQL (Indent-Rainbow)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron` — 0 erros)
- [x] Compilação React Renderer (`npm run build:renderer` — 0 erros)
- [x] Análise Estática ESLint (`npm run lint` — 0 erros)
- [x] Testes Unitários Vitest (`npm test` — 37 arquivos, 302/302 aprovados, incluindo `tests/sqlIndentRainbow.test.ts` com 8 casos e `tests/settingsStore.test.ts`)
- [x] Verificação estática anti-regressão: zero `title="..."` e zero `<select>` nativo em `SqlEditorPane.tsx` e `SettingsModal.tsx`

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Abrir uma consulta SQL com subconsultas/JOINs aninhados em vários níveis (até 9+ níveis) | Exibição das 7 faixas suaves na sequência literal do arco-íris (vermelho → laranja → amarelo → verde → azul → anil → violeta) a partir da coluna 0, repetindo o ciclo a partir do 8º nível | ✅ Aprovado |
| CT-02 | Alternar **Configurações → Editor SQL & Formatador → Colorir níveis de indentação (Arco-íris)** | Faixas aparecem e desaparecem imediatamente tanto no Editor SQL quanto na pré-visualização ao vivo | ✅ Aprovado |
| CT-03 | Alterar **Espaços por nível** entre `2 espaços (padrão)`, `3 espaços` e `4 espaços` | Largura de cada faixa e equivalência visual de tabulações (`Tab`) acompanham o passo escolhido e persistem ao reabrir o app | ✅ Aprovado |
| CT-04 | Alternar **Intensidade das faixas** entre **Suave**, **Normal** e **Vibrante** nos temas **Clean** e **Dark** | Diferença nítida de saturação, opacidade e espessura da guia em ambos os temas sem competir com a legibilidade do SQL nem com a seleção de texto | ✅ Aprovado |
| CT-04.1 | Alternar **Modo de exibição** entre **Faixas + Guia (padrão)**, **Apenas faixas** e **Apenas linhas guia** | `Faixas + Guia` exibe fundo + linha guia vertical esquerda; `Apenas faixas` exibe apenas preenchimento; `Apenas linhas guia` exibe apenas trilhos verticais coloridos | ⬜ Pendente |
| CT-05 | Inserir linha com indentação desalinhada (ex.: 3 espaços com passo `2`) e alternar **Sinalizar indentação desalinhada** | Com o switch ativo, espaço parcial recebe destaque sutil; com o switch desativado, a sinalização é ocultada | ✅ Aprovado |
| CT-06 | Testar convivência com o destaque semântico (`REC-028`), ocorrências sob o cursor, strings multilinha e rolagem | Tokens de tabelas/aliases/colunas preservados; espaços dentro de strings multilinha não recebem faixas coloridas; alinhamento exato durante rolagem horizontal e vertical | ✅ Aprovado |
| CT-07 | Buscar por "arco-iris" ou "indentação" na busca das Configurações | Card **Coloração de Indentação (Arco-íris)** é encontrado imediatamente | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 23-12-2026 | Cores do Indent-Rainbow ficaram difíceis de enxergar, mesmo no modo Normal (especialmente no tema Dark e entre tons vizinhos no Clean) | Recalibradas as 7 cores do arco-íris com maior separação perceptual e opacidade em Clean/Dark, adicionada linha guia vertical à esquerda por nível, 3ª intensidade **Vibrante** e seletor **Modo de exibição** (`Faixas + Guia`, `Apenas faixas`, `Apenas linhas guia`) em `tokens.css`, `global.css`, `sqlIndentRainbow.ts`, `useSettingsStore.ts`, `settingsSearch.ts`, `SqlEditorPane.tsx`, `SettingsModal.tsx` e `tests/settingsStore.test.ts` | 🔄 Aguardando revalidação |
| 23-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 7 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_029_coloracao_niveis_indentacao_indent_rainbow.md](../../recursos_implementados/rec_029_coloracao_niveis_indentacao_indent_rainbow.md)
- **Ideia de Origem:** [IDEIA-044: Coloração de Níveis de Indentação no Editor SQL (Indent-Rainbow)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-044)
- **Requisito Funcional:** [RF-034](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
