---
tipo: especificacao
rec: REC-030
titulo: Customização do Estilo e Cor do Cursor do Editor SQL por Ambiente da Conexão
ideia:
  - IDEIA-045
rf:
  - RF-035
status: concluido
criado: 2026-12-23
atualizado: 2026-12-23
---
# Especificação: Customização do Estilo e Cor do Cursor do Editor SQL por Ambiente da Conexão

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-045`  
> **Requisito Funcional:** `RF-035`

## Visão Geral
Permitir personalizar o estilo visual do cursor de digitação no Editor SQL na página de Configurações do Sistema — oferecendo os 6 estilos consagrados do Visual Studio Code (**Linha** como padrão, **Bloco**, **Sublinhado**, **Linha fina**, **Contorno de bloco** e **Sublinhado fino**) — combinado à coloração semântica automática conforme o ambiente da conexão vinculada à aba ativa (**verde** para Desenvolvimento, **âmbar** para Homologação e **vermelho** para Produção). O recurso eleva a segurança operacional ao manter o indicador do ambiente diretamente no foco da digitação e complementa `REC-003` e `REC-015`.

Data de especificação: 23-12-2026.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-035 | Oferecer seleção de 6 estilos de cursor em português claro via `SearchableSelect` nas Configurações (**Editor / Formatador**): **Linha** (padrão), **Bloco**, **Sublinhado**, **Linha fina**, **Contorno de bloco** e **Sublinhado fino** | Média |
| RF-035.1 | Colorir automaticamente o cursor conforme o ambiente da conexão vinculada à aba ativa (**verde** para Desenvolvimento, **âmbar** para Homologação, **vermelho** para Produção e cor padrão de destaque do tema quando a aba não possuir conexão), com toggle para ativar ou desativar a coloração por ambiente (ativo por padrão) | Alta |
| RF-035.2 | Aplicar destaque sutil na linha ativa na mesma cor semântica do ambiente (fundo discreto e/ou borda da calha de numeração), reforçando o contexto visual mesmo ao inspecionar o centro do editor | Média |
| RF-035.3 | Permitir configurar o estilo de piscar do cursor via `SearchableSelect` com as opções **Piscar**, **Suave** ou **Sólido** | Baixa |
| RF-035.4 | Exibir um preview ao vivo nas Configurações com uma mini linha SQL de exemplo demonstrando em tempo real o estilo escolhido, a animação de piscar e a variação de cores para Dev, Homolog e Prod | Média |

## Requisitos Técnicos
- **Lógica pura de resolução:** criar helper dedicado em `src/renderer/utils/sqlEditorCursor.ts` responsável por resolver o estilo do cursor, a cor semântica por ambiente (incluindo fallback sem conexão e respeito ao toggle), o estilo de piscar, a linha ativa, a posição do cursor no texto e as regras de ocultação (quando o editor perde foco ou há seleção de intervalo).
- **Camada visual sincronizada:** integrar a renderização do cursor customizado e do destaque da linha ativa em `src/renderer/components/SqlEditorPane.tsx`, sincronizada com digitação, movimentação do cursor, rolagem e destaque semântico (`REC-028`). No estilo **Bloco**, garantir contraste legível do caractere sob o cursor nos temas **Clean** e **Dark**; ocultar o indicador customizado ao perder foco ou durante seleção de intervalo.
- **Persistência de preferências:** estender `src/renderer/stores/useSettingsStore.ts` com estilo de cursor, coloração por ambiente (ativa por padrão), destaque da linha ativa e estilo de piscar, além de indexar os controles na busca de configurações (`src/renderer/utils/settingsSearch.ts`).
- **Tokens CSS e temas (Clean e Dark):** definir exclusivamente tokens CSS semânticos e visuais em `src/renderer/styles/tokens.css` e `src/renderer/styles/global.css`, sem cores hardcoded nos componentes.
- **Componentes oficiais do Design System:** utilizar obrigatoriamente `SearchableSelect` para as listas de seleção e o componente oficial de Tooltip para dicas contextuais (proibido `title="..."` e `<select>` nativo).
- **Testes unitários:** criar `tests/sqlEditorCursor.test.ts` cobrindo resolução dos 6 estilos, mapeamento de cores Dev/Homolog/Prod e fallback sem conexão, toggle de coloração por ambiente, estilos de piscar, cálculo de linha/posição e regras de ocultação em blur ou seleção.

## Interface / UX
- Na página de Configurações do Sistema (`src/renderer/components/SettingsModal.tsx`, seção **Editor / Formatador**), disponibilizar em linguagem clara em português (sem termos técnicos de implementação):
  - Seletor pesquisável (`SearchableSelect`): **Estilo do cursor** (`Linha`, `Bloco`, `Sublinhado`, `Linha fina`, `Contorno de bloco`, `Sublinhado fino`);
  - Seletor pesquisável (`SearchableSelect`): **Animação do cursor** (`Piscar`, `Suave`, `Sólido`);
  - Alternador (*switch*): **Colorir cursor conforme o ambiente da conexão** (ativo por padrão);
  - Alternador (*switch*): **Destacar linha ativa na cor do ambiente**;
  - **Preview ao vivo:** mini linha SQL exibindo o cursor configurado nos cenários Desenvolvimento, Homologação e Produção, reagindo instantaneamente às mudanças de estilo e animação.
- Blindagem rigorosa de detalhes técnicos: nenhum nome de variável, propriedade CSS ou atributo interno deve aparecer na interface.

## Critérios de Aceite
- [ ] Os 6 estilos de cursor (**Linha**, **Bloco**, **Sublinhado**, **Linha fina**, **Contorno de bloco** e **Sublinhado fino**) estão disponíveis via `SearchableSelect` e são renderizados corretamente no Editor SQL.
- [ ] A cor do cursor reflete automaticamente o ambiente da conexão ativa (Dev verde, Homolog âmbar, Prod vermelho) e utiliza a cor de destaque do tema quando não há conexão vinculada, respeitando o toggle nas Configurações.
- [ ] A linha ativa recebe destaque sutil na mesma cor semântica do ambiente sem comprometer a legibilidade do código nem a seleção de texto.
- [ ] Os 3 estilos de piscar (**Piscar**, **Suave** e **Sólido**) funcionam de forma fiel no editor e no preview ao vivo das Configurações.
- [ ] O preview ao vivo nas Configurações exibe mini linha SQL demonstrando em tempo real o estilo escolhido e a variação de cores para Dev, Homolog e Prod.
- [ ] O cursor customizado mantém contraste legível do caractere sob o modo **Bloco** nos temas **Clean** e **Dark** e é ocultado ao perder foco ou durante seleção de intervalo.
- [ ] Todos os estilos utilizam exclusivamente tokens CSS (Clean e Dark), sem `title="..."` e sem `<select>` nativo, convivendo harmonicamente com o destaque semântico (`REC-028`).
- [ ] Testes unitários em `tests/sqlEditorCursor.test.ts` e validações `npm run lint`, `npm test` e `npm run build` passam com 0 erros.
- [ ] Homologação aprovada explicitamente pelo usuário.

## Dependências
- `REC-003` — Indicadores Visuais de Ambiente de Desenvolvimento.
- `REC-009` — Página de Configurações do Sistema (seção Editor / Formatador).
- `REC-015` — Proteção contra Comandos Destrutivos (sinergia de segurança operacional).
- `REC-028` — Destaque Semântico no Editor SQL (camada visual coexistente).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_030_customizacao_estilo_cor_cursor_editor_sql.md](../../recursos_implementados/rec_030_customizacao_estilo_cor_cursor_editor_sql.md)
- **Ideia de Origem:** [IDEIA-045: Customização do Estilo e Cor do Cursor do Editor SQL por Ambiente da Conexão](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-045)
- **Requisito Funcional:** [RF-035](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
