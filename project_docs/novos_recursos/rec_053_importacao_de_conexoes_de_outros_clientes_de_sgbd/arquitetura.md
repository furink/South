---
tipo: arquitetura
rec: REC-053
titulo: Arquitetura — Importação de Conexões de Outros Clientes de SGBD
criado: 2026-12-30
atualizado: 2026-12-30
---
# Arquitetura: REC-053 — Importação de Conexões

## Separação de Processos Electron
- **`src/shared/` (contratos puros):**
  - `connectionStringParser.ts`: parser puro de URIs (`postgres://`, `mysql://`, `mariadb://`, `mssql://`, `sqlserver://`) e formato ADO.NET (`Server=...`), além de `inferConnectionEnvironment()`.
  - `database.ts`: DTOs de importação, probe TCP e `ConnectDatabaseOptions` (`transientPassword`).
  - `ipc.ts`: 6 canais IPC tipados (`CONNECTIONS_IMPORT_*`).
- **`src/main/connections/importers/` (exclusivo `main`):**
  - Parsers puros e isolados: `dbeaverParser.ts`, `pgAdminParser.ts`, `heidiSqlParser.ts`, `dataGripParser.ts`, `envParser.ts`, `dockerComposeParser.ts`.
  - `localDetector.ts`: resolução de diretórios padrão Windows/macOS/Linux com injeção de dependências para testes.
  - `tcpProbe.ts`: verificação TCP em lote via `net.createConnection` (timeout 2s, concorrência 5).
  - `importService.ts`: orquestração de scan, parse, probe e persistência via `ConnectionRepository.save()`.
- **`src/preload/index.ts`:** exposição mínima e tipada via `contextBridge` (`sandbox: true`).
- **`src/renderer/`:** utilitário puro `connectionImportUtils.ts`, `ImportConnectionsModal.tsx`, integração em `ConnectionModal.tsx`, `ConnectionsSidebar.tsx`, `SettingsModal.tsx` e prompt rápido de senha em `App.tsx`.

## Segurança
- Zero leitura/descriptografia de cofres de terceiros (`credentials-config.json`, SQLite criptografado do pgAdmin, Registro do Windows).
- Senhas transitórias informadas no prompt rápido ficam apenas em memória na chamada IPC quando "Salvar no cofre seguro" não estiver marcado.
- Quando marcado, a senha é cifrada exclusivamente via `SecretStore` (`safeStorage`).
