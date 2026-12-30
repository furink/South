---
tipo: especificacao
rec: REC-053
titulo: Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo e Connection String)
ideia:
  - IDEIA-072
rf:
  - RF-058
status: concluido
criado: 2026-12-30
atualizado: 2026-12-30
---
# Especificação: Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo e Connection String)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-072`  
> **Requisito Funcional:** `RF-058`

## Visão Geral
Assistente completo de importação de conexões de banco de dados a partir de outros clientes de SGBD instalados localmente, arquivos exportados pelo usuário, arquivos de configuração de projetos locais (`.env` e `docker-compose.yml`) e cadeias de conexão (*Connection Strings*). Reaproveita o repositório existente `ConnectionRepository` (`src/main/connections/connectionRepository.ts`) e o cofre cifrado `SecretStore` (`src/main/security/secretStore.ts`), sem tentar descriptografar cofres externos.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-058 | Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo, `.env`, `docker-compose.yml` e Connection String) | Alta |

### Fontes Suportadas
1. **DBeaver:** leitura de `data-sources.json` (nome, motor, host, porta, banco padrão, usuário, pasta/grupo, SSL e túnel SSH). Nunca lê `credentials-config.json`.
2. **MySQL Workbench:** detecção local e leitura de `connections.xml` (`grt_format="2.0"`, incluindo usuário em texto plano, grupo no padrão `Grupo/Nome`, banco padrão, SSL e túnel SSH com chave privada).
3. **pgAdmin 4:** leitura de `servers.json` exportado (sem dependência SQLite interna).
4. **HeidiSQL:** leitura de arquivo `.txt` exportado nativamente pelo HeidiSQL (sem leitura direta do Registro do Windows nesta versão).
5. **DataGrip / JetBrains:** leitura de metadados em `dataSources.xml` (URLs JDBC `postgresql`, `mysql`, `mariadb`, `sqlserver`).
6. **Arquivos `.env` e `.env.*`:** reconhecimento de `DATABASE_URL`, `DB_URL`, `POSTGRES_URL`, `MYSQL_URL`, variáveis `DB_HOST`/`DB_PORT`/`DB_DATABASE`/`DB_USERNAME`/`DB_CONNECTION` e variáveis nativas do PostgreSQL (`PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`) e MySQL (`MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`).
7. **`docker-compose.yml` / `compose.yml`:** detecção de serviços `postgres`, `mysql`, `mariadb` e `mssql` (`mcr.microsoft.com/mssql/server`), resolvendo porta publicada no host e variáveis de ambiente padrão.
8. **String de Conexão (*Connection String*):** parser puro compartilhado (`src/shared/connectionStringParser.ts`) para `postgres://`, `postgresql://`, `mysql://`, `mysql2://`, `mariadb://`, `mssql://`, `sqlserver://` e formato ADO.NET (`Server=...;Database=...;User Id=...;...`). Reutilizado também pelo botão **"Colar string de conexão"** em `ConnectionModal.tsx` sem IPC adicional.

### Funcionalidades de ROI Incorporadas
- **Inferência automática de ambiente e proteção destrutiva:** palavras-chave no nome, grupo, host ou banco (`prod`/`prd`/`live`/`producao` → `production` + `destructivePolicy: 'strict_confirm'`; `hml`/`homol`/`stg`/`staging` → `staging` + `destructivePolicy: 'confirm'`; demais → `development`).
- **Prompt rápido de senha sob demanda:** ao conectar em uma conexão com `hasPassword === false`, exibe diálogo compacto **"Informar senha para conectar"** com opção **"Salvar no cofre seguro"** (`SecretStore`) ou conexão temporária em memória sem persistir.
- **Preservação de grupos e resumo de motores ignorados:** pastas/grupos de origem mapeiam diretamente para `group` (`groupConnections()` em `ConnectionsSidebar.tsx`); motores não suportados são contabilizados e exibidos em resumo discreto.
- **Resolução de duplicidades no *renderer*:** comparação contra `useConnectionsStore` (motor + host + porta + banco + usuário) com opção individual e em lote: **Ignorar**, **Importar como cópia** ou **Atualizar existente**.
- **Verificação de disponibilidade de rede (TCP) em lote:** botão **"Verificar disponibilidade"** na prévia usando `net.createConnection` no processo `main` (timeout ~2s, concorrência limitada a 5), retornando `Acessível` ou `Inacessível ou requer VPN` sem autenticar no banco.
- **Pontos de entrada naturais:** estado vazio de `ConnectionsSidebar.tsx` (e botão discreto no cabeçalho), fluxo de nova conexão (`ConnectionModal.tsx`) e aba Backup de `SettingsModal.tsx`.

## Requisitos Técnicos
- Separação estrita de processos Electron: parsers de arquivo, detector local e probe TCP exclusivamente em `src/main/connections/importers/`; contratos IPC tipados em `src/shared/` e `src/preload/index.ts`.
- Nenhuma dependência externa adicionada (parsers XML/YAML/INI/ENV puros e leves).
- Zero descriptografia de cofres de terceiros e zero acesso ao Registro do Windows.
- Persistência exclusivamente via `ConnectionRepository.save()`.

## Interface / UX
- Tokens CSS semânticos com paridade total entre Clean e Dark (zero cores hardcoded).
- Uso estrito de `Tooltip` (zero `title=` nativo) e `SearchableSelect` (zero `<select>` nativo).
- Blindagem total de detalhes técnicos na interface (linguagem corporativa e amigável em pt-BR).

## Critérios de Aceite
- [x] Especificação e contrato compartilhado congelados.
- [x] Parsers puros, detector local, probe TCP e handlers IPC implementados e testados.
- [x] Modal de importação, botão em `ConnectionModal`, pontos de entrada e prompt rápido de senha implementados e testados.
- [x] `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` concluídos com 0 erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `ConnectionRepository` (`src/main/connections/connectionRepository.ts`)
- `ConnectionManager` (`src/main/connections/connectionManager.ts`)
- `SecretStore` (`src/main/security/secretStore.ts`)
- `useConnectionsStore` (`src/renderer/stores/useConnectionsStore.ts`)

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_053_importacao_de_conexoes_de_outros_clientes_de_sgbd.md](../../recursos_implementados/rec_053_importacao_de_conexoes_de_outros_clientes_de_sgbd.md)
- **Ideia de Origem:** [IDEIA-072: Importação de Conexões de Outros Clientes de SGBD (Detecção Local, Arquivo e Connection String)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-072)
- **Requisito Funcional:** [RF-058](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
