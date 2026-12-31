---
tipo: testes
rec: REC-027
titulo: Sugestão Contextual de Aliases Declarados na Instrução no Autocomplete SQL
ideia:
  - IDEIA-043
rf:
  - RF-032
status_homologacao: homologado
inicio_testes: 2026-12-21
conclusao_testes: 2026-12-21
atualizado: 2026-12-21
---
# Plano e Registro de Testes: Sugestão Contextual de Aliases Declarados na Instrução no Autocomplete SQL

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática / Lint (`npm run lint`) — 0 erros
- [x] Verificação de Tipos (`npm run typecheck`) — 0 erros
- [x] Suíte de Testes Unitários (`npm test` — Vitest: 33 arquivos, 242 testes aprovados)
- [x] Compilação Completa (`npm run build` — `build:renderer` + `build:electron` em 6,33s)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Em uma consulta com `FROM zc3010 processo` e `INNER JOIN pedidos p`, acionar o autocomplete em `SELECT`, `WHERE`, `GROUP BY`, `HAVING`, `ORDER BY` e `UPDATE ... SET` | Aliases `processo` e `p` aparecem com ícone de alias, badge **Alias** e tabela de origem associada (`zc3010`, `pedidos`) | ✅ Aprovado |
| CT-02 | Em `SELECT * FROM zc3010 processo WHERE proc` (com colunas `ZC3_PROTOC` e `processo_codigo`), abrir o autocomplete | Alias `processo` aparece em 1º lugar (acima de colunas com prefixo ou correspondência difusa como `ZC3_PROTOC`), destacando o prefixo `proc` | ✅ Aprovado |
| CT-03 | Em consulta com bloco `WITH resumo AS (...)` e subconsulta derivada `FROM (...) sub`, digitar o prefixo do alias em `WHERE` | Aliases de CTE (`resumo` ou seu alias) e subconsulta (`sub`) são sugeridos com badge **Alias** e origem correspondente (`CTE` / `Subconsulta`) | ✅ Aprovado |
| CT-04 | Em subconsulta correlacionada (`WHERE EXISTS (SELECT 1 FROM pedidos ped WHERE ...)`), acionar o autocomplete dentro da subconsulta | Aliases do escopo interno (`ped`) e do escopo externo (`cli`) são sugeridos; o painel de detalhes indica `Consulta externa (correlacionada)` para o alias do escopo pai | ✅ Aprovado |
| CT-05 | Acionar o autocomplete logo após `FROM `, `JOIN `, `UPDATE `, `INSERT INTO `, ou dentro de strings/comentários | Nenhum alias é sugerido nessas posições (nem em `ON` acima da condição automática de FK) | ✅ Aprovado |
| CT-06 | Na mesma aba, digitar `SELECT * FROM zc3010 processo; SELECT * FROM clientes cli WHERE proc` | O alias `processo` da primeira instrução **não** vaza para a segunda instrução após `;` | ✅ Aprovado |
| CT-07 | Confirmar o alias `processo` com `Enter` ou `Tab` (tanto no final da linha quanto antes de um `.` existente como `proc.ZC3_FILIAL`) | Insere `processo.` sem duplicar o ponto e reabre imediatamente a lista de colunas de `zc3010` | ✅ Aprovado |
| CT-08 | Verificar visualmente o badge **Alias**, o ícone, o destaque dos caracteres e o painel lateral de detalhes (incluindo tooltip do badge) nos temas **Clean** e **Dark** | Cores coesas via tokens CSS, contraste legível, sem tooltips nativas do navegador e sem vazamento de termos técnicos | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 21-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 8 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_027_autocomplete_aliases_contextuais.md](../../recursos_implementados/rec_027_autocomplete_aliases_contextuais.md)
- **Ideia de Origem:** [IDEIA-043: Sugestão Contextual de Aliases Declarados na Instrução no Autocomplete SQL](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-043)
- **Requisito Funcional:** [RF-032](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
