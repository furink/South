---
tipo: testes
rec: REC-054
titulo: Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão)
ideia:
  - IDEIA-073
rf:
  - RF-059
status_homologacao: homologado
inicio_testes: 2026-12-30
conclusao_testes: 2026-12-30
atualizado: 2026-12-30
---
# Plano e Registro de Testes: Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron` — 0 erros)
- [x] Compilação React Renderer (`npm run build:renderer` — 0 erros)
- [x] Análise Estática ESLint (`npm run lint` — 0 erros)
- [x] Suíte de Testes Unitários Vitest (`npm test` — 61 arquivos, 586/586 aprovados; `tests/connectionDetails.test.ts` 11/11)
- [x] Auditoria de regras de UI e segurança (zero `title=` nativo em JSX, zero `<select>` nativo, uso de `Tooltip` oficial e tokens CSS semânticos)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Passos e Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Selo do grupo na tela principal e simetria do grid | Selecionar uma conexão com grupo preenchido e desconectada. Confirmar o selo do grupo com ícone de pasta ao lado do título principal (`<h1>`) e que o grid de metadados permanece exatamente com 4 cards (`Servidor`, `Banco de dados`, `Usuário`, `Segurança`). | ✅ Aprovado |
| CT-02 | Omissão limpa quando sem grupo | Selecionar uma conexão sem grupo (ou apenas com espaços em branco). Confirmar que o selo do grupo não é exibido e que o cabeçalho permanece limpo. | ✅ Aprovado |
| CT-03 | Selo semântico de ambiente | Validar a exibição do selo de ambiente (`Dev`, `Homol`, `Prod`) ao lado do selo do grupo, com contraste adequado e paridade nos temas Clean e Dark. | ✅ Aprovado |
| CT-04 | Truncamento e `Tooltip` oficial | Selecionar uma conexão com nome de grupo longo. Confirmar truncamento com reticências (`...`) e que, ao passar o mouse ou focar, a `Tooltip` oficial exibe o nome completo do grupo (sem tooltip nativa do navegador). | ✅ Aprovado |
| CT-05 | Replicação na sessão ativa | Conectar à base de dados e recolher o menu lateral. Confirmar que o selo do grupo e o selo de ambiente aparecem no cabeçalho da sessão ativa durante o uso do Editor SQL e do Inspetor. | ✅ Aprovado |
| CT-06 | Alternância rápida entre conexões irmãs | Em um grupo com 2 ou mais conexões (`Dev`, `Homol`, `Prod`), clicar no selo do grupo e selecionar uma conexão irmã. Confirmar troca imediata em 1 clique, suporte a teclado (`Enter`/`Espaço`/`Escape`) e auto-expansão do grupo no menu lateral caso esteja recolhido (`REC-055`). | ✅ Aprovado |
| CT-07 | Cópia em 1 clique dos metadados | Clicar nos valores dos cards `Servidor`, `Banco de dados` e `Usuário` (quando preenchidos). Confirmar cópia para a área de transferência, `Tooltip` instrutiva e feedback visual `Copiado`. Validar que campos vazios exibem placeholder amigável sem acionar cópia. | ✅ Aprovado |
| CT-08 | Botão discreto "Testar" antes de conectar | Clicar em **Testar** ao lado de **Editar**. Confirmar estado de carregamento (evitando cliques duplicados) e resultado inline claro em linguagem amigável: sucesso com latência em `ms` (e versão quando disponível) ou mensagem de erro amigável sem jargões técnicos/IPC. | ✅ Aprovado |
| CT-09 | Paridade Clean/Dark e blindagem de UI | Alternar entre os temas Clean e Dark validando contraste AA, legibilidade e ausência de termos técnicos internos em rótulos, tooltips e mensagens. | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 30-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 9 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_054_exibir_grupo_conexao_tela_principal.md](../../recursos_implementados/rec_054_exibir_grupo_conexao_tela_principal.md)
- **Ideia de Origem:** [IDEIA-073: Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-073)
- **Requisito Funcional:** [RF-059](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
