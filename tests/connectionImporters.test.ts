import net from 'net';
import { describe, expect, it, vi } from 'vitest';
import {
  inferConnectionEnvironment,
  parseConnectionString,
  parseMultipleConnectionStrings,
} from '../src/shared/connectionStringParser';
import type { ConnectionConfig, ConnectionSavePayload, ImportCommitItem } from '../src/shared/database';
import { parseDataGripXml } from '../src/main/connections/importers/dataGripParser';
import { parseDbeaverDataSources } from '../src/main/connections/importers/dbeaverParser';
import { parseDockerCompose } from '../src/main/connections/importers/dockerComposeParser';
import { parseEnvFile } from '../src/main/connections/importers/envParser';
import { parseHeidiSqlExport } from '../src/main/connections/importers/heidiSqlParser';
import {
  commitImportedConnections,
  parseImportContent,
} from '../src/main/connections/importers/importService';
import { detectLocalClientSources } from '../src/main/connections/importers/localDetector';
import { parseMySqlWorkbenchXml } from '../src/main/connections/importers/mysqlWorkbenchParser';
import { parsePgAdminServers } from '../src/main/connections/importers/pgAdminParser';
import { probeTcpTargets } from '../src/main/connections/importers/tcpProbe';

describe('connectionStringParser', () => {
  it('infere ambiente e política destrutiva a partir de pistas nominais', () => {
    expect(inferConnectionEnvironment({ name: 'ERP Produção' })).toEqual({
      environment: 'production',
      destructivePolicy: 'strict_confirm',
    });
    expect(inferConnectionEnvironment({ group: 'clientes/hml', host: 'db.internal' })).toEqual({
      environment: 'staging',
      destructivePolicy: 'confirm',
    });
    expect(inferConnectionEnvironment({ name: 'Local Docker', host: 'localhost' })).toEqual({
      environment: 'development',
    });
  });

  it('interpreta URLs PostgreSQL, MySQL, MariaDB e ADO.NET MSSQL', () => {
    const pg = parseConnectionString(
      'postgres://admin:secret@db.prod.local:5433/vendas?sslmode=require',
    );
    expect(pg.ok).toBe(true);
    if (pg.ok) {
      expect(pg.value.engine).toBe('postgresql');
      expect(pg.value.host).toBe('db.prod.local');
      expect(pg.value.port).toBe(5433);
      expect(pg.value.database).toBe('vendas');
      expect(pg.value.username).toBe('admin');
      expect(pg.value.ssl).toEqual({ enabled: true, rejectUnauthorized: false });
      expect(pg.value.environment).toBe('production');
    }

    const maria = parseConnectionString('mariadb://root:pass@127.0.0.1:3307/app_db');
    expect(maria.ok).toBe(true);
    if (maria.ok) {
      expect(maria.value.engine).toBe('mysql');
      expect(maria.value.port).toBe(3307);
    }

    const mssql = parseConnectionString(
      'Server=sql.corp.local,1434;Database=Financeiro;User Id=sa;Password=abc;Encrypt=true;TrustServerCertificate=true;',
    );
    expect(mssql.ok).toBe(true);
    if (mssql.ok) {
      expect(mssql.value.engine).toBe('mssql');
      expect(mssql.value.host).toBe('sql.corp.local');
      expect(mssql.value.port).toBe(1434);
      expect(mssql.value.database).toBe('Financeiro');
      expect(mssql.value.username).toBe('sa');
      expect(mssql.value.ssl).toEqual({ enabled: true, rejectUnauthorized: false });
    }
  });

  it('interpreta múltiplas linhas ignorando comentários e reportando erros por linha', () => {
    const batch = parseMultipleConnectionStrings(`
# Conexões da equipe
postgres://user@localhost:5432/dev_db
invalida-sem-esquema
mysql://root@127.0.0.1:3306/shop
`);
    expect(batch.items).toHaveLength(2);
    expect(batch.errors).toHaveLength(1);
    expect(batch.errors[0]?.line).toBe(4);
  });
});

describe('dbeaverParser', () => {
  it('mapeia motores suportados, SSH, SSL, pasta e agrupa não suportados', () => {
    const json = JSON.stringify({
      connections: {
        'pg-prod': {
          provider: 'postgresql',
          driver: 'postgres-jdbc',
          name: 'ERP Prod',
          folder: 'Clientes',
          configuration: {
            host: 'pg.prod.internal',
            port: '5432',
            database: 'erp',
            user: 'app_user',
            handlers: {
              ssl: { enabled: true, properties: { 'ssl.mode': 'verify-full' } },
              ssh_tunnel: {
                enabled: true,
                properties: {
                  host: 'bastion.example.com',
                  port: '2222',
                  user: 'ubuntu',
                  authType: 'PUBLIC_KEY',
                  keyPath: '/home/dev/.ssh/id_ed25519',
                },
              },
            },
          },
        },
        'maria-dev': {
          provider: 'mysql',
          driver: 'mariaDB',
          name: 'Maria Local',
          configuration: {
            host: '127.0.0.1',
            port: 3307,
            database: 'portal',
            user: 'root',
          },
        },
        'mssql-hml': {
          provider: 'sqlserver',
          driver: 'microsoft',
          name: 'SQL HML',
          configuration: {
            host: 'sql.hml.internal',
            port: 1433,
            database: 'billing',
            user: 'sa',
          },
        },
        'sqlite-1': { provider: 'sqlite', driver: 'sqlite_jdbc', name: 'Cache' },
        'sqlite-2': { provider: 'sqlite', driver: 'sqlite_jdbc', name: 'Local' },
        'oracle-1': { provider: 'oracle', driver: 'oracle_thin', name: 'Legado' },
      },
    });

    const result = parseDbeaverDataSources(json, '/tmp/data-sources.json');
    expect(result.candidates).toHaveLength(3);
    expect(result.unsupported).toEqual([
      { engineName: 'SQLite', count: 2, source: 'dbeaver' },
      { engineName: 'Oracle', count: 1, source: 'dbeaver' },
    ]);

    const pg = result.candidates.find((c) => c.name === 'ERP Prod');
    expect(pg).toBeDefined();
    expect(pg?.group).toBe('Clientes');
    expect(pg?.environment).toBe('production');
    expect(pg?.destructivePolicy).toBe('strict_confirm');
    expect(pg?.ssl).toEqual({ enabled: true, rejectUnauthorized: true });
    expect(pg?.ssh).toEqual({
      enabled: true,
      host: 'bastion.example.com',
      port: 2222,
      username: 'ubuntu',
      authMethod: 'privateKey',
      privateKeyPath: '/home/dev/.ssh/id_ed25519',
    });
    expect('password' in (pg ?? {})).toBe(false);

    const maria = result.candidates.find((c) => c.name === 'Maria Local');
    expect(maria?.engine).toBe('mysql');

    const mssql = result.candidates.find((c) => c.name === 'SQL HML');
    expect(mssql?.engine).toBe('mssql');
    expect(mssql?.environment).toBe('staging');
  });

  it('recupera usuário via properties/auth-properties e avisa quando estiver ausente no DBeaver', () => {
    const json = JSON.stringify({
      connections: {
        'props-user': {
          provider: 'mysql',
          driver: 'mysql8',
          name: 'Props User',
          configuration: {
            host: '127.0.0.1',
            port: 3306,
            database: 'app',
            properties: { user: 'prop_admin' },
          },
        },
        'auth-props-user': {
          provider: 'postgresql',
          driver: 'postgres-jdbc',
          name: 'Auth Props User',
          configuration: {
            host: '127.0.0.1',
            port: 5432,
            database: 'analytics',
            'auth-properties': { username: 'auth_reader' },
          },
        },
        'missing-user': {
          provider: 'mysql',
          driver: 'mysql8',
          name: 'Sem Usuario',
          configuration: {
            host: '172.16.100.24',
            port: 3306,
            database: 'phpproject',
          },
        },
      },
    });

    const result = parseDbeaverDataSources(json, '/tmp/data-sources.json');
    expect(result.candidates.find((c) => c.name === 'Props User')?.username).toBe('prop_admin');
    expect(result.candidates.find((c) => c.name === 'Auth Props User')?.username).toBe('auth_reader');
    expect(result.candidates.find((c) => c.name === 'Sem Usuario')?.username).toBe('');
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('Preencha a coluna Usuário');
  });
});

describe('pgAdminParser', () => {
  it('extrai servidores, SSL e túnel SSH do servers.json', () => {
    const json = JSON.stringify({
      Servers: {
        '1': {
          Name: 'Analytics Prod',
          Group: 'BI',
          Host: 'analytics.db.local',
          Port: 5439,
          MaintenanceDB: 'warehouse',
          Username: 'bi_reader',
          SSLMode: 'require',
          UseSSHTunnel: 1,
          TunnelHost: 'jump.db.local',
          TunnelPort: 22,
          TunnelUsername: 'ec2-user',
          TunnelIdentityFile: 'C:/keys/jump.pem',
        },
      },
    });

    const result = parsePgAdminServers(json);
    expect(result.candidates).toHaveLength(1);
    const item = result.candidates[0];
    expect(item.engine).toBe('postgresql');
    expect(item.group).toBe('BI');
    expect(item.database).toBe('warehouse');
    expect(item.environment).toBe('production');
    expect(item.ssl).toEqual({ enabled: true, rejectUnauthorized: false });
    expect(item.ssh.enabled).toBe(true);
    expect(item.ssh.authMethod).toBe('privateKey');
    expect(item.ssh.privateKeyPath).toBe('C:/keys/jump.pem');
  });
});

describe('heidiSqlParser', () => {
  it('interpreta arquivo .txt exportado com pastas, NetType, múltiplos bancos, SSL e SSH', () => {
    const txt = [
      'Servers\\Producao\\Loja MySQL\\Host<|||>1<|||>mysql.loja.local',
      'Servers\\Producao\\Loja MySQL\\Port<|||>1<|||>3308',
      'Servers\\Producao\\Loja MySQL\\User<|||>1<|||>shop_user',
      'Servers\\Producao\\Loja MySQL\\Databases<|||>1<|||>loja_main;loja_logs',
      'Servers\\Producao\\Loja MySQL\\NetType<|||>3<|||>0',
      'Servers\\Producao\\Loja MySQL\\SSL_Active<|||>3<|||>1',
      'Servers\\Producao\\Loja MySQL\\SSHtunnel<|||>3<|||>1',
      'Servers\\Producao\\Loja MySQL\\SSHtunnelHost<|||>1<|||>ssh.loja.local',
      'Servers\\Producao\\Loja MySQL\\SSHtunnelPort<|||>1<|||>2200',
      'Servers\\Producao\\Loja MySQL\\SSHtunnelUser<|||>1<|||>deploy',
      'Servers\\MSSQL ERP\\Host<|||>1<|||>10.0.0.5',
      'Servers\\MSSQL ERP\\NetType<|||>3<|||>5',
      'Servers\\MSSQL ERP\\User<|||>1<|||>sa',
      'Servers\\PG Core\\Host<|||>1<|||>10.0.0.8',
      'Servers\\PG Core\\NetType<|||>3<|||>8',
      'Servers\\PG Core\\User<|||>1<|||>postgres',
      'Servers\\Local SQLite\\Host<|||>1<|||>C:\\db\\app.sqlite',
      'Servers\\Local SQLite\\NetType<|||>3<|||>11',
    ].join('\r\n');

    const result = parseHeidiSqlExport(txt);
    expect(result.candidates).toHaveLength(3);
    expect(result.unsupported).toEqual([{ engineName: 'SQLite', count: 1, source: 'heidisql' }]);

    const mysql = result.candidates.find((c) => c.name === 'Loja MySQL');
    expect(mysql?.engine).toBe('mysql');
    expect(mysql?.group).toBe('Producao');
    expect(mysql?.database).toBe('loja_main');
    expect(mysql?.port).toBe(3308);
    expect(mysql?.ssl.enabled).toBe(true);
    expect(mysql?.ssh).toEqual({
      enabled: true,
      host: 'ssh.loja.local',
      port: 2200,
      username: 'deploy',
      authMethod: 'password',
    });

    expect(result.candidates.find((c) => c.name === 'MSSQL ERP')?.engine).toBe('mssql');
    expect(result.candidates.find((c) => c.name === 'PG Core')?.engine).toBe('postgresql');
  });
});

describe('dataGripParser', () => {
  it('interpreta dataSources.xml com drivers suportados, entidades XML, SSH e não suportados', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<project version="4">
  <component name="DataSourceManagerImpl">
    <data-source name="Core PG" group="Backend">
      <jdbc-driver>org.postgresql.Driver</jdbc-driver>
      <jdbc-url>jdbc:postgresql://pg.local:5432/core?sslmode=require&amp;application_name=dg</jdbc-url>
      <user-name>core_user</user-name>
      <ssh-properties enabled="true">
        <host>bastion.local</host>
        <port>22</port>
        <username>dev</username>
        <auth-type>KEY_PAIR</auth-type>
        <key-file>/keys/id_rsa</key-file>
      </ssh-properties>
    </data-source>
    <data-source name="ERP MSSQL">
      <jdbc-driver>com.microsoft.sqlserver.jdbc.SQLServerDriver</jdbc-driver>
      <jdbc-url>jdbc:sqlserver://mssql.local:1433;databaseName=ERP;encrypt=true;trustServerCertificate=true</jdbc-url>
      <user-name>sa</user-name>
    </data-source>
    <data-source name="Local SQLite">
      <jdbc-driver>org.sqlite.JDBC</jdbc-driver>
      <jdbc-url>jdbc:sqlite:/tmp/test.db</jdbc-url>
    </data-source>
  </component>
</project>`;

    const result = parseDataGripXml(xml);
    expect(result.candidates).toHaveLength(2);
    expect(result.unsupported).toEqual([{ engineName: 'SQLite', count: 1, source: 'datagrip' }]);

    const pg = result.candidates[0];
    expect(pg.engine).toBe('postgresql');
    expect(pg.group).toBe('Backend');
    expect(pg.database).toBe('core');
    expect(pg.ssl).toEqual({ enabled: true, rejectUnauthorized: false });
    expect(pg.ssh.enabled).toBe(true);
    expect(pg.ssh.privateKeyPath).toBe('/keys/id_rsa');

    const mssql = result.candidates[1];
    expect(mssql.engine).toBe('mssql');
    expect(mssql.database).toBe('ERP');
    expect(mssql.username).toBe('sa');
  });
});

describe('envParser', () => {
  it('extrai URLs, variáveis DB_* e nativas PG*/MYSQL_* sem persistir senhas', () => {
    const env = `
# Comentário
DATABASE_URL="postgres://admin:supersecret@db.staging.local:5432/app_stg?sslmode=require"
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=legacy
DB_USERNAME=legacy_user
DB_PASSWORD=should_never_be_saved
PGHOST=pg-native.local
PGPORT=5435
PGDATABASE=native_pg
PGUSER=pguser
PGPASSWORD=secret_pg
MYSQL_HOST=mysql-native.local
MYSQL_DATABASE=native_mysql
MYSQL_USER=muser
`;

    const result = parseEnvFile(env, '.env.local');
    expect(result.candidates).toHaveLength(4);
    for (const candidate of result.candidates) {
      expect('password' in candidate).toBe(false);
    }

    expect(result.candidates[0]?.environment).toBe('staging');
    expect(result.candidates.some((c) => c.engine === 'mysql' && c.host === '127.0.0.1')).toBe(true);
    expect(result.candidates.some((c) => c.engine === 'postgresql' && c.port === 5435)).toBe(true);
    expect(result.candidates.some((c) => c.engine === 'mysql' && c.database === 'native_mysql')).toBe(true);
  });
});

describe('dockerComposeParser', () => {
  it('resolve portas curtas/longas, environment mapa/lista e interpolações com default', () => {
    const yaml = `
version: "3.9"
services:
  postgres:
    image: postgres:16-alpine
    ports:
      - "127.0.0.1:\${PG_PORT:-5433}:5432"
    environment:
      POSTGRES_DB: \${PG_DB:-south_dev}
      POSTGRES_USER: south_user
      POSTGRES_PASSWORD: ignored
  mariadb:
    image: mariadb:11
    ports:
      - target: 3306
        published: 3309
        host_ip: 0.0.0.0
    environment:
      - MARIADB_DATABASE=loja
      - MARIADB_USER=loja_user
  sqlserver:
    image: mcr.microsoft.com/mssql/server:2022-latest
    ports:
      - "1433:1433"
    environment:
      SA_PASSWORD: "StrongPassword!1"
      MSSQL_DATABASE: erp_local
  redis:
    image: redis:7
    ports:
      - "6379:6379"
`;

    const result = parseDockerCompose(yaml, 'docker-compose.yml');
    expect(result.candidates).toHaveLength(3);

    const pg = result.candidates.find((c) => c.name === 'postgres');
    expect(pg?.engine).toBe('postgresql');
    expect(pg?.host).toBe('127.0.0.1');
    expect(pg?.port).toBe(5433);
    expect(pg?.database).toBe('south_dev');
    expect(pg?.username).toBe('south_user');

    const maria = result.candidates.find((c) => c.name === 'mariadb');
    expect(maria?.engine).toBe('mysql');
    expect(maria?.host).toBe('localhost');
    expect(maria?.port).toBe(3309);
    expect(maria?.database).toBe('loja');
    expect(maria?.username).toBe('loja_user');

    const mssql = result.candidates.find((c) => c.name === 'sqlserver');
    expect(mssql?.engine).toBe('mssql');
    expect(mssql?.username).toBe('sa');
    expect(mssql?.database).toBe('erp_local');
  });
});

describe('localDetector', () => {
  it('detecta caminhos padrão em win32, darwin e linux e avisa sobre pgadmin4.db', () => {
    const winResult = detectLocalClientSources({
      platform: 'win32',
      homeDir: 'C:\\Users\\dev',
      env: { APPDATA: 'C:\\Users\\dev\\AppData\\Roaming' },
      existsSync: (p) =>
        p === 'C:\\Users\\dev\\AppData\\Roaming\\DBeaverData\\workspace6\\General\\.dbeaver\\data-sources.json' ||
        p === 'C:\\Users\\dev\\AppData\\Roaming\\pgAdmin\\pgadmin4.db' ||
        p === 'C:\\Users\\dev\\AppData\\Roaming\\JetBrains' ||
        p === 'C:\\Users\\dev\\AppData\\Roaming\\JetBrains\\DataGrip2025.1\\options\\dataSources.xml',
      readdirSync: (dir) =>
        dir === 'C:\\Users\\dev\\AppData\\Roaming\\JetBrains' ? ['DataGrip2025.1'] : [],
    });

    expect(winResult.sources).toEqual([
      {
        source: 'dbeaver',
        path: 'C:\\Users\\dev\\AppData\\Roaming\\DBeaverData\\workspace6\\General\\.dbeaver\\data-sources.json',
      },
      {
        source: 'datagrip',
        path: 'C:\\Users\\dev\\AppData\\Roaming\\JetBrains\\DataGrip2025.1\\options\\dataSources.xml',
      },
    ]);
    expect(winResult.warnings).toHaveLength(1);
    expect(winResult.warnings[0]).toContain('pgadmin4.db');

    const macResult = detectLocalClientSources({
      platform: 'darwin',
      homeDir: '/Users/dev',
      env: {},
      existsSync: (p) =>
        p === '/Users/dev/Library/DBeaverData/workspace6/General/.dbeaver/data-sources.json' ||
        p === '/Users/dev/.pgadmin/servers.json',
      readdirSync: () => [],
    });
    expect(macResult.sources).toHaveLength(2);

    const linuxResult = detectLocalClientSources({
      platform: 'linux',
      homeDir: '/home/dev',
      env: { XDG_DATA_HOME: '/home/dev/.local/share', XDG_CONFIG_HOME: '/home/dev/.config' },
      existsSync: (p) =>
        p === '/home/dev/.config/JetBrains' ||
        p === '/home/dev/.config/JetBrains/IntelliJIdea2025.1/options/dataSources.xml' ||
        p === '/home/dev/.mysql/workbench/connections.xml',
      readdirSync: (dir) =>
        dir === '/home/dev/.config/JetBrains' ? ['IntelliJIdea2025.1'] : [],
    });
    expect(linuxResult.sources).toEqual([
      {
        source: 'datagrip',
        path: '/home/dev/.config/JetBrains/IntelliJIdea2025.1/options/dataSources.xml',
      },
      {
        source: 'mysql-workbench',
        path: '/home/dev/.mysql/workbench/connections.xml',
      },
    ]);
  });

  it('detecta MySQL Workbench em Windows e macOS', () => {
    const winWb = detectLocalClientSources({
      platform: 'win32',
      homeDir: 'C:\\Users\\dev',
      env: { APPDATA: 'C:\\Users\\dev\\AppData\\Roaming' },
      existsSync: (p) => p === 'C:\\Users\\dev\\AppData\\Roaming\\MySQL\\Workbench\\connections.xml',
      readdirSync: () => [],
    });
    expect(winWb.sources).toEqual([
      {
        source: 'mysql-workbench',
        path: 'C:\\Users\\dev\\AppData\\Roaming\\MySQL\\Workbench\\connections.xml',
      },
    ]);

    const macWb = detectLocalClientSources({
      platform: 'darwin',
      homeDir: '/Users/dev',
      env: {},
      existsSync: (p) =>
        p === '/Users/dev/Library/Application Support/MySQL/Workbench/connections.xml',
      readdirSync: () => [],
    });
    expect(macWb.sources).toEqual([
      {
        source: 'mysql-workbench',
        path: '/Users/dev/Library/Application Support/MySQL/Workbench/connections.xml',
      },
    ]);
  });
});

describe('mysqlWorkbenchParser', () => {
  it('extrai conexões, grupo, usuário, SSL e túnel SSH do connections.xml', () => {
    const xml = `<?xml version="1.0"?>
<data grt_format="2.0">
  <value _ptr_="0001" type="list" content-type="object" content-struct-name="db.mgmt.Connection">
    <value type="object" struct-name="db.mgmt.Connection" id="conn-1">
      <link type="object" struct-name="db.mgmt.Driver" key="driver">com.mysql.rdbms.mysql.driver.native</link>
      <value type="dict" key="parameterValues">
        <value type="string" key="hostName">mysql.prod.local</value>
        <value type="int" key="port">3308</value>
        <value type="string" key="userName">app_prod</value>
        <value type="string" key="schema">vendas_core</value>
        <value type="int" key="useSSL">3</value>
      </value>
      <value type="string" key="name">Produção/Vendas &amp; ERP</value>
    </value>
    <value type="object" struct-name="db.mgmt.Connection" id="conn-2">
      <link type="object" struct-name="db.mgmt.Driver" key="driver">com.mysql.rdbms.mysql.driver.native_sshtun</link>
      <value type="dict" key="parameterValues">
        <value type="string" key="hostName">127.0.0.1</value>
        <value type="int" key="port">3306</value>
        <value type="string" key="userName">hml_user</value>
        <value type="string" key="sshHost">bastion.corp.local:2222</value>
        <value type="string" key="sshUserName">ubuntu</value>
        <value type="string" key="sshKeyFile">/home/dev/.ssh/id_rsa</value>
        <value type="int" key="useSSL">1</value>
      </value>
      <value type="string" key="name">Portal HML</value>
    </value>
  </value>
</data>`;

    const result = parseMySqlWorkbenchXml(xml, '/tmp/connections.xml');
    expect(result.candidates).toHaveLength(2);
    expect(result.warnings).toHaveLength(0);

    const prod = result.candidates[0];
    expect(prod?.source).toBe('mysql-workbench');
    expect(prod?.sourceLabel).toBe('MySQL Workbench');
    expect(prod?.engine).toBe('mysql');
    expect(prod?.group).toBe('Produção');
    expect(prod?.name).toBe('Vendas & ERP');
    expect(prod?.host).toBe('mysql.prod.local');
    expect(prod?.port).toBe(3308);
    expect(prod?.username).toBe('app_prod');
    expect(prod?.database).toBe('vendas_core');
    expect(prod?.environment).toBe('production');
    expect(prod?.destructivePolicy).toBe('strict_confirm');
    expect(prod?.ssl).toEqual({ enabled: true, rejectUnauthorized: true });
    expect(prod?.ssh.enabled).toBe(false);

    const hml = result.candidates[1];
    expect(hml?.environment).toBe('staging');
    expect(hml?.ssl).toEqual({ enabled: true, rejectUnauthorized: false });
    expect(hml?.ssh).toEqual({
      enabled: true,
      host: 'bastion.corp.local',
      port: 2222,
      username: 'ubuntu',
      authMethod: 'privateKey',
      privateKeyPath: '/home/dev/.ssh/id_rsa',
    });

    const viaService = parseImportContent(xml, 'connections.xml');
    expect(viaService.candidates).toHaveLength(2);
    expect(viaService.candidates[0]?.source).toBe('mysql-workbench');
  });
});

describe('tcpProbe', () => {
  it('verifica porta aberta e fechada preservando a ordem dos alvos', async () => {
    const server = net.createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const openAddress = server.address();
    const openPort = typeof openAddress === 'object' && openAddress ? openAddress.port : 0;

    const closedProbeServer = net.createServer();
    await new Promise<void>((resolve) => closedProbeServer.listen(0, '127.0.0.1', resolve));
    const closedAddress = closedProbeServer.address();
    const closedPort =
      typeof closedAddress === 'object' && closedAddress ? closedAddress.port : 0;
    await new Promise<void>((resolve) => closedProbeServer.close(() => resolve()));

    try {
      const results = await probeTcpTargets(
        [
          { candidateId: 'closed', host: '127.0.0.1', port: closedPort },
          { candidateId: 'open', host: '127.0.0.1', port: openPort },
        ],
        { timeoutMs: 800, concurrency: 5 },
      );

      expect(results.map((r) => r.candidateId)).toEqual(['closed', 'open']);
      expect(results[0]?.reachable).toBe(false);
      expect(results[0]?.message).toBe('Inacessível ou requer VPN');
      expect(results[1]?.reachable).toBe(true);
      expect(results[1]?.message).toBe('Acessível');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('importService', () => {
  it('despacha conteúdo heuristicamente e comita via saveConnection', () => {
    const parsed = parseImportContent('postgres://dev@localhost:5432/south');
    expect(parsed.candidates).toHaveLength(1);
    expect(parsed.candidates[0]?.source).toBe('connection-string');

    const stored: ConnectionConfig[] = [];
    const saveConnection = vi.fn((payload: ConnectionSavePayload) => {
      if (payload.name === 'Inválida') {
        throw new Error('Falha simulada');
      }
      const record: ConnectionConfig = {
        id: payload.id ?? `gen-${stored.length + 1}`,
        name: payload.name,
        engine: payload.engine,
        environment: payload.environment,
        host: payload.host,
        port: payload.port,
        database: payload.database,
        username: payload.username,
        ssl: payload.ssl,
        ssh: payload.ssh,
        hasPassword: false,
        hasSshSecret: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      stored.push(record);
      return record;
    });

    const basePayload: ConnectionSavePayload = {
      name: 'Nova',
      engine: 'postgresql',
      environment: 'development',
      host: 'localhost',
      port: 5432,
      database: 'dev',
      username: 'postgres',
      ssl: { enabled: false, rejectUnauthorized: true },
      ssh: { enabled: false, host: '', port: 22, username: '', authMethod: 'password' },
    };

    const items: ImportCommitItem[] = [
      { candidateId: 'c1', action: 'create', payload: { ...basePayload, id: 'ignorado' } },
      {
        candidateId: 'c2',
        action: 'update',
        existingConnectionId: 'existing-1',
        payload: { ...basePayload, name: 'Atualizada' },
      },
      { candidateId: 'c3', action: 'copy', payload: { ...basePayload, name: 'Inválida' } },
    ];

    const result = commitImportedConnections(items, {
      saveConnection,
      listConnections: () => stored,
    });

    expect(saveConnection).toHaveBeenCalledTimes(3);
    expect(saveConnection.mock.calls[0]?.[0].id).toBeUndefined();
    expect(saveConnection.mock.calls[1]?.[0].id).toBe('existing-1');
    expect(result.importedCount).toBe(1);
    expect(result.updatedCount).toBe(1);
    expect(result.failed).toEqual([
      { candidateId: 'c3', name: 'Inválida', message: 'Falha simulada' },
    ]);
    expect(result.connections).toHaveLength(2);
  });
});
