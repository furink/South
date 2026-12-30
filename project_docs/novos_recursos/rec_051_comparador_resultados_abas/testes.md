---
tipo: testes
rec: REC-051
titulo: Comparador Visual de Resultados entre Duas Abas (Diff de Dados)
ideia:
  - IDEIA-018
status_homologacao: homologado
inicio_testes: 2026-12-30
conclusao_testes: 2026-12-30
atualizado: 2026-12-30
---
# Roteiro de Testes: Comparador Visual de Resultados entre Duas Abas (Diff de Dados)

> **Recurso:** `REC-051` (`RF-056`)  
> **Ideia de Origem:** `IDEIA-018`  
> **Status:** ✅ Concluído (homologado via Prancheta QA em 30-12-2026)

## Validações Técnicas Automatizadas
- [x] `npm run build` (renderer + electron): **OK**
- [x] `npm test` (`tests/resultsTabDiff.test.ts` + suíte completa): **55/55 arquivos, 528/528 testes OK** (incluindo anti-regressão de `title=` nativo e `<select>` nativo)
- [x] `npm run lint`: **0 erros**

## Casos de Teste para Homologação Manual

| ID | Cenário | Passos | Resultado Esperado | Status |
|---|---|---|---|---|
| CT-01 | Estado com apenas 1 aba com resultados | Executar consulta em apenas uma aba e clicar no ícone **Comparar resultados com outra aba** na barra da grade | Modal amplo abre exibindo estado vazio orientando a executar uma segunda aba com resultados | ✅ Aprovado |
| CT-02 | Comparação por índice (padrão) | Abrir 2 abas com resultados (mesmas colunas e pequenas diferenças), acionar o comparador | Modal exibe abas A e B via `SearchableSelect`, resumo de linhas Iguais/Modificadas/Adicionadas/Removidas e destaca células divergentes lado a lado (`A` / `B`) | ✅ Aprovado |
| CT-03 | Comparação entre conexões ou bases distintas | Executar consulta em duas abas ligadas a conexões ou bancos diferentes e abrir o comparador | Ambas as abas aparecem nos seletores com identificação de conexão, base e quantidade de linhas; botão **Inverter lados (A ↔ B)** troca os lados corretamente | ✅ Aprovado |
| CT-04 | Pareamento por chave única e composta | Alternar para **Por chave** e selecionar uma coluna (ex.: `id`) e depois duas colunas (ex.: `empresa` e `protocolo`) | Linhas são pareadas independentemente da ordenação original; chaves duplicadas (se houver) exibem aviso discreto | ✅ Aprovado |
| CT-05 | Filtro *Somente diferenças* e *Ignorar tipo* | Alternar **Somente diferenças** e **Ignorar tipo** (ex.: número `1` vs. texto `'1'`) | *Somente diferenças* oculta/exibe linhas idênticas; *Ignorar tipo* passa a considerar valores equivalentes como iguais | ✅ Aprovado |
| CT-06 | Colunas ausentes em um dos lados | Comparar duas consultas com conjuntos diferentes de colunas | Cabeçalhos marcam colunas exclusivas (`só A` / `só B`), exibe alerta de colunas divergentes e toggle **Apenas colunas comuns** funciona corretamente | ✅ Aprovado |
| CT-07 | Inspeção detalhada de campos longos/estruturados | Clicar em uma célula modificada ou contendo `JSON`/`XML`/texto longo | Gaveta inferior exibe **Lado A** e **Lado B** formatados lado a lado com selo de formato; `Esc` fecha primeiro a gaveta e depois o modal | ✅ Aprovado |
| CT-08 | Exportação de resumo | Clicar em **Copiar resumo** e em **Exportar CSV** | Resumo Markdown é copiado para a área de transferência e arquivo `comparacao-resultados.csv` é baixado com feedback visual | ✅ Aprovado |
| CT-09 | Temas Clean, Dark e Dev + Tooltips | Alternar entre temas e passar o mouse sobre os controles do modal | Contraste adequado em todos os temas via tokens CSS, sem cores hardcoded e com tooltips estilizadas | ✅ Aprovado |
| CT-10 | Preservação das abas SQL originais | Fechar o modal após comparar e filtrar | As consultas SQL e os resultados exibidos em ambas as abas permanecem inalterados | ✅ Aprovado |

## Aprovação de Testes
- **Homologado por:** Usuário (via Prancheta QA)
- **Data:** 30-12-2026

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_051_comparador_resultados_abas.md](../../recursos_implementados/rec_051_comparador_resultados_abas.md)
- **Ideia de Origem:** [IDEIA-018: Comparador Visual de Resultados entre Duas Abas (Diff de Dados)](../../novas_ideias/arquivo/ideias_001_a_025.md#ideia-018)
- **Requisito Funcional:** [RF-056](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
