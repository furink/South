---
tipo: testes
rec: REC-058
titulo: Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais (Inline ou Modal)
ideia:
  - IDEIA-065
rf:
  - RF-063
status_homologacao: homologado
inicio_testes: 2027-01-02
conclusao_testes: 2027-01-02
atualizado: 2027-01-02
---
# Plano e Registro de Testes: Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais (Inline ou Modal)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron`) — 0 erros
- [x] Compilação React Renderer (`npm run build:renderer`) — 0 erros (`vite build`, 1710 módulos)
- [x] Análise Estática ESLint (`npm run lint`) — 0 erros
- [x] Testes Unitários Vitest (`npm test`) — 62/62 arquivos, 606/606 testes aprovados (incluindo `tests/gridMatchFilter.test.ts` com 7/7 testes)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Clique principal na badge de contagem do Destaque de Valores Iguais (`south-grid-match-badge`) | Aplica filtro inline em memória com escopo `Mesma coluna` por padrão, exibe chip ativo e contagem `X de Y linhas` sem re-executar consulta no banco. | ✅ Aprovado |
| CT-02 | Conferência da coluna `#` após filtragem | Exibe o índice original de cada linha referente ao resultado completo antes da filtragem. | ✅ Aprovado |
| CT-03 | Remoção pelo ícone `×` no chip e pela tecla `Esc` | Restaura imediatamente o resultado completo mantendo dados originais intactos; `Esc` respeita prioridade de modal aberto, edição inline e salto rápido (`Ctrl+G`) antes de limpar filtros. | ✅ Aprovado |
| CT-04 | Alternância de escopo (`Mesma coluna` ↔ `Qualquer coluna`) e inversão (`=` ↔ `≠` — "Excluir iguais") | Atualiza instantaneamente as linhas exibidas e a contagem, ocultando correspondências quando invertido. | ✅ Aprovado |
| CT-05 | Empilhamento progressivo de múltiplos chips em funil | Aplicar filtro em outra célula adiciona novo chip preservando os anteriores, permitindo alternar escopo, inverter ou remover cada um individualmente. | ✅ Aprovado |
| CT-06 | `Shift+Clique` na badge ou ação secundária de visualização separada | Abre modal compacto somente leitura (`GridMatchFilterModal`) com os registros correspondentes e opção de cópia rápida, mantendo a Grade de Resultados principal intacta ao fundo. | ✅ Aprovado |
| CT-07 | Botão "Copiar como `WHERE`" na barra de filtros ativos | Copia cláusula SQL equivalente cobrindo igualdade (`=`), diferença (`<>`), `IS NULL` / `IS NOT NULL`, escape de aspas simples, números, booleanos e múltiplos filtros combinados. | ✅ Aprovado |
| CT-08 | Ciclo de vida (nova consulta, Modo Script `REC-038`, Auto-Refresh `REC-042`) e integração (`REC-046`, `REC-048`, `REC-049`, `REC-056`) | Limpa filtros automaticamente em nova execução ou troca de resultado no Modo Script; reaplica filtros transparentemente no Auto-Refresh; mantém cursor, cálculo, painel de valor e navegação por setas funcionando. | ✅ Aprovado |
| CT-09 | Aparência nos temas Clean e Dark e acessibilidade | Badge interativa, chips (padrão e invertido) e modal usam exclusivamente tokens CSS sem cores fixas, `Tooltip` estilizada (sem `title=` nativo) e linguagem funcional clara. | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 02-01-2027 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 9 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_058_filtragem_rapida_badge_destaque_valores_iguais.md](../../recursos_implementados/rec_058_filtragem_rapida_badge_destaque_valores_iguais.md)
- **Ideia de Origem:** [IDEIA-065: Filtragem Rápida por Clique na Badge do Destaque de Valores Iguais (Inline ou Modal)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-065)
- **Requisito Funcional:** [RF-063](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
