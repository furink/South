---
tipo: especificacao
rec: REC-029
titulo: Coloração de Níveis de Indentação no Editor SQL (Indent-Rainbow)
ideia:
  - IDEIA-044
rf:
  - RF-034
status: concluido
criado: 2026-12-23
atualizado: 2026-12-23
---
# Especificação: Coloração de Níveis de Indentação no Editor SQL (Indent-Rainbow)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-044`  
> **Requisito Funcional:** `RF-034`

## Visão Geral
Adicionar ao Editor SQL um recurso visual inspirado na extensão *Indent-Rainbow* do Visual Studio Code, preenchendo os blocos de espaços de indentação a partir da coluna 0 com faixas coloridas distintas que evidenciam o nível de profundidade de cada linha. A solução facilita a leitura de consultas SQL extensas com subconsultas aninhadas, blocos `CASE`, `JOIN`s e cláusulas compostas, operando em plena harmonia com o destaque semântico (`REC-028`), a formatação SQL (`REC-017`) e a indentação automática contextual (`REC-023`).

Data de especificação: 23-12-2026.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-034 | Renderizar 7 faixas suaves de indentação a partir da coluna 0 seguindo literalmente a sequência do arco-íris (vermelho → laranja → amarelo → verde → azul → anil/índigo → violeta), reiniciando o ciclo para níveis superiores ao 7º | Média |
| RF-034.1 | Permitir configurar a quantidade de espaços por nível de indentação (valor padrão `2`), sincronizada com a experiência de indentação do editor (`REC-017` e `REC-023`) | Média |
| RF-034.2 | Oferecer controle de intensidade das faixas (`Suave`, `Normal` e `Vibrante`), **modo de exibição** (`Faixas + Guia`, `Apenas faixas` e `Apenas linhas guia`) e alternador (switch) para ativar ou desativar o recurso na seção **Editor / Formatador** das Configurações do Sistema (`REC-009`) | Média |
| RF-034.3 | Sinalizar de forma sutil linhas com indentação desalinhada (quantidade de espaços que não seja múltipla do passo configurado) e tratar caracteres de tabulação (`Tab`) de forma consistente com o passo de indentação | Baixa |

## Requisitos Técnicos
- **Lógica pura de cálculo:** criar helper dedicado em `src/renderer/utils/sqlIndentRainbow.ts` responsável por analisar os prefixos de whitespace de cada linha, decompor blocos em níveis (ciclo de 7 cores), expandir tabulações conforme o passo configurado e detectar desalinhamentos (múltiplos incompletos do passo).
- **Persistência de preferências:** estender `src/renderer/stores/useSettingsStore.ts` com as preferências do Indent-Rainbow (habilitado, espaços por nível com padrão `2`, intensidade `Suave`/`Normal` e sinalização de desalinhamento) e indexar os novos controles na busca de configurações (`src/renderer/utils/settingsSearch.ts`).
- **Renderização e convivência com destaque semântico:** integrar a camada visual em `src/renderer/components/SqlEditorPane.tsx` perfeitamente alinhada à tipografia monoespaçada, à rolagem e ao destaque semântico (`REC-028`), sem interferir na seleção de texto, no cursor ou na legibilidade do código.
- **Tokens CSS e temas (Clean e Dark):** definir exclusivamente tokens CSS dedicados em `src/renderer/styles/tokens.css` e estilos em `src/renderer/styles/global.css`, calibrando opacidade e saturação para paridade visual confortável nos modos **Clean** e **Dark** (sem cores hardcoded nos componentes).
- **Componentes oficiais do Design System:** utilizar obrigatoriamente o componente oficial de Tooltip e `SearchableSelect` em qualquer campo de seleção ou dica contextual — é proibido usar `title="..."` ou `<select>` nativo.
- **Testes unitários:** criar `tests/sqlIndentRainbow.test.ts` cobrindo cálculo de níveis, ciclo das 7 faixas, passo configurável, intensidade, tabulações e detecção de indentação desalinhada.

## Interface / UX
- Na página de Configurações do Sistema (`src/renderer/components/SettingsModal.tsx`, seção **Editor / Formatador**), disponibilizar controles claros em português corporativo e funcional (sem vazamento de nomes técnicos de propriedades ou código):
  - Alternador (*switch*): **Colorir níveis de indentação (Arco-íris)**;
  - Seletor pesquisável (`SearchableSelect`): **Modo de exibição** (`Faixas + Guia (padrão)`, `Apenas faixas` ou `Apenas linhas guia`);
  - Seletor pesquisável (`SearchableSelect`): **Espaços por nível** (padrão `2`);
  - Controle segmentado: **Intensidade das faixas** (`Suave`, `Normal` ou `Vibrante`);
  - Alternador (*switch*): **Sinalizar indentação desalinhada**.
- Todos os rótulos e descrições devem respeitar a blindagem de detalhes técnicos na UI e manter contraste adequado tanto no tema **Clean** quanto no tema **Dark**.

## Critérios de Aceite
- [ ] As 7 faixas suaves são exibidas a partir da coluna 0 na sequência literal do arco-íris (vermelho, laranja, amarelo, verde, azul, anil/índigo e violeta), repetindo ciclicamente acima do 7º nível.
- [ ] O passo de espaços por nível é configurável (padrão `2`) e sincronizado com a experiência de indentação do editor (`REC-017` e `REC-023`).
- [ ] O controle de intensidade alterna corretamente entre **Suave** e **Normal**, e o switch nas Configurações (**Editor / Formatador**) ativa/desativa o recurso imediatamente.
- [ ] Linhas com indentação desalinhada (não múltipla do passo configurado) recebem sinalização sutil e caracteres de tabulação são tratados de forma consistente.
- [ ] A camada visual convive harmonicamente com o destaque semântico (`REC-028`), seleção de texto e rolagem no Editor SQL.
- [ ] Todos os estilos utilizam exclusivamente tokens CSS com paridade entre os temas **Clean** e **Dark**, sem `title="..."` e sem `<select>` nativo.
- [ ] Testes unitários em `tests/sqlIndentRainbow.test.ts` e validações `npm run lint`, `npm test` e `npm run build` passam com 0 erros.
- [ ] Homologação aprovada explicitamente pelo usuário.

## Dependências
- `REC-009` — Página de Configurações do Sistema (seção Editor / Formatador).
- `REC-017` — Formatação SQL (referência do passo padrão de indentação).
- `REC-023` — Indentação Automática Contextual.
- `REC-028` — Destaque Semântico no Editor SQL (camada visual coexistente).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_029_coloracao_niveis_indentacao_indent_rainbow.md](../../recursos_implementados/rec_029_coloracao_niveis_indentacao_indent_rainbow.md)
- **Ideia de Origem:** [IDEIA-044: Coloração de Níveis de Indentação no Editor SQL (Indent-Rainbow)](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-044)
- **Requisito Funcional:** [RF-034](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
