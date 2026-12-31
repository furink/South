---
tipo: testes
rec: REC-053
titulo: Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo e Connection String)
ideia:
  - IDEIA-072
rf:
  - RF-058
status_homologacao: homologado
inicio_testes: 2026-12-30
conclusao_testes: 2026-12-30
atualizado: 2026-12-30
---
# Plano e Registro de Testes: Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo e Connection String)

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (`npm run build:electron`)
- [x] Compilação React Renderer (`npm run build:renderer`)
- [x] Análise Estática ESLint (`npm run lint` — 0 erros, 0 avisos)
- [x] Checagem de Tipos TypeScript (`npm run typecheck` — 0 erros)
- [x] Suíte de Testes Unitários Vitest (`npm test` — 559/559 aprovados; `tests/connectionImporters.test.ts` 12/12 e `tests/connectionImportUtils.test.ts` 5/5)
- [x] Auditoria de regras de UI e segurança (zero `title=` nativo, zero `<select>` nativo, zero imports Node no `renderer`, zero descriptografia de cofres externos ou leitura do Registro do Windows)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Passos e Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Detecção automática local | Abrir o Assistente de Importação pela barra lateral (botão no estado vazio ou ícone no cabeçalho) e acionar **Detectar no computador** → **Buscar conexões neste computador**. Clientes instalados localmente (DBeaver `data-sources.json`, pgAdmin `servers.json`, DataGrip `dataSources.xml`) são listados na prévia; caso apenas o banco interno do pgAdmin exista, exibe aviso orientando exportar `servers.json`. | ✅ Aprovado |
| CT-02 | Importação via arquivo ou pasta (e arrastar e soltar) | Na aba **Arquivo ou pasta**, selecionar ou arrastar arquivos `data-sources.json`, `servers.json`, `.txt` exportado do HeidiSQL, `dataSources.xml`, `.env` ou `docker-compose.yml` (ou uma pasta raiz de projeto). Conexões compatíveis aparecem na prévia com grupos/pastas preservados e resumo discreto de motores não suportados ignorados. | ✅ Aprovado |
| CT-03 | Importação via string de conexão (Assistente) | Na aba **Colar string de conexão**, colar múltiplas linhas (`postgres://...`, `mysql://...`, `Server=...;Database=...;User Id=...`) e clicar em **Analisar texto**. Todas as entradas válidas vão para a prévia sem acionar IPC; linhas inválidas exibem erro claro por linha. | ✅ Aprovado |
| CT-04 | Botão "Colar string de conexão" no cadastro manual | Abrir **Nova Conexão** (`ConnectionModal`), clicar em **Colar string de conexão**, colar uma cadeia válida e clicar em **Preencher campos**. Motor, servidor, porta, banco, usuário, SSL, nome e ambiente inferido são preenchidos automaticamente. Verificar também a opção **Importar de outro cliente** no modo de nova conexão. | ✅ Aprovado |
| CT-05 | Inferência de ambiente e proteção destrutiva | Importar conexões contendo `prod`/`prd`/`live` e `hml`/`homol`/`stg` no nome, grupo ou servidor. Confirmar que são classificadas automaticamente como **Produção** (`strict_confirm`) e **Homologação** (`confirm`), e as demais como **Desenvolvimento**. | ✅ Aprovado |
| CT-06 | Resolução de duplicidades | Reimportar um arquivo contendo conexões já cadastradas (mesmo motor, host, porta, banco e usuário). Confirmar selo **Duplicada** com tooltip informando a conexão existente, início desmarcado como **Ignorar** e funcionamento das opções individuais e em lote (**Ignorar**, **Importar como cópia** com sufixo `(Cópia)`, **Atualizar existente**). | ✅ Aprovado |
| CT-07 | Verificação de disponibilidade de rede (TCP) | Na tabela de prévia, clicar em **Verificar disponibilidade**. Hosts acessíveis exibem status **Acessível · X ms** e hosts inacessíveis exibem **Inacessível ou requer VPN**, sem tentar autenticar no banco nem travar a interface. | ✅ Aprovado |
| CT-08 | Prompt rápido de senha sob demanda | Após importar uma conexão (sem senha salva), clicar em **Conectar** pela tela principal ou barra lateral. Deve abrir o diálogo compacto **Informar senha para conectar** com toggle exibir/ocultar senha, opção **Salvar no cofre seguro** (cifrada via `SecretStore`) e **Conectar sem senha** (em memória sem salvar). | ✅ Aprovado |
| CT-09 | Ponto de entrada em Configurações e paridade Clean/Dark | Abrir **Configurações → Backup** e acionar **Importar conexões de outros clientes**. Verificar contraste e legibilidade nos temas Clean e Dark, ausência de jargões técnicos e funcionamento de tooltips estilizadas e `SearchableSelect`. | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 30-12-2026 | QA: ao importar conexão do DBeaver sem usuário no `data-sources.json`, o salvamento falhava pedindo o usuário, sem campo editável no modal de importação | Adicionado fallback para `properties.user`/`auth-properties.user` e aviso orientativo em `dbeaverParser.ts` (mantendo bloqueio de leitura de `credentials-config.json`); adicionada coluna editável **Usuário** com destaque/tooltip quando vazio e preenchimento em lote (**Preencher usuário vazio**) em `ImportConnectionsModal.tsx` + validação antes do envio e estilos em `global.css`; teste adicionado em `tests/connectionImporters.test.ts` | ✅ Ajustado |
| 30-12-2026 | QA: inclusão de detecção automática e importação do **MySQL Workbench** (`connections.xml`) | Criado `mysqlWorkbenchParser.ts` (parse puro de `db.mgmt.Connection`, grupo `Grupo/Nome`, usuário, SSL e túnel SSH); adicionado em `localDetector.ts` (Windows/macOS/Linux), `importService.ts`, `ImportSourceKind` (`database.ts`) e subtítulo de `ImportConnectionsModal.tsx`; testes unitários em `tests/connectionImporters.test.ts` | ✅ Ajustado |
| 30-12-2026 | QA: coluna **Grupo** no modal de importação com seletor reunindo grupo detectado e grupos já cadastrados | Adicionado helper puro `collectImportGroupOptions` em `connectionImportUtils.ts`; substituído `<input>` da coluna **Grupo** por `SearchableSelect` em `ImportConnectionsModal.tsx`; ampliado `max-width` de `.south-import-modal` (`min(1120px, 94vw)`) em `global.css`; teste unitário adicionado em `tests/connectionImportUtils.test.ts` | ✅ Ajustado |
| 30-12-2026 | Homologação final concluída pelo usuário via Prancheta QA | Todos os 9 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_053_importacao_de_conexoes_de_outros_clientes_de_sgbd.md](../../recursos_implementados/rec_053_importacao_de_conexoes_de_outros_clientes_de_sgbd.md)
- **Ideia de Origem:** [IDEIA-072: Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo e Connection String)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-072)
- **Requisito Funcional:** [RF-058](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
