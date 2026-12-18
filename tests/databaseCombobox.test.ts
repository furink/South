import { describe, expect, it } from 'vitest';
import {
  MSSQL_LIST_DATABASES_SQL,
  parseMssqlDatabases,
} from '../src/main/adapters/mssqlAdapter';
import {
  MYSQL_LIST_DATABASES_SQL,
  parseMysqlDatabases,
} from '../src/main/adapters/mysqlAdapter';
import {
  buildPostgresMaintenanceCandidates,
  parsePostgresDatabases,
  POSTGRES_LIST_DATABASES_SQL,
} from '../src/main/adapters/postgresAdapter';
import {
  buildDatabaseCacheKey,
  filterComboboxOptions,
  type DatabaseCacheKeyParams,
} from '../src/renderer/utils/comboboxUtils';

function makeCacheParams(
  overrides: Partial<DatabaseCacheKeyParams> = {},
): DatabaseCacheKeyParams {
  return {
    connectionId: 'conn-1',
    engine: 'postgresql',
    host: 'localhost',
    port: '5432',
    username: 'postgres',
    password: 'secret',
    sslEnabled: false,
    sslRejectUnauthorized: true,
    sshEnabled: false,
    sshHost: '',
    sshPort: '22',
    sshUsername: '',
    sshAuthMethod: 'password',
    sshPrivateKeyPath: '',
    sshPassword: '',
    sshPassphrase: '',
    ...overrides,
  };
}

describe('Seletor Pesquisável de Banco de Dados (REC-008)', () => {
  it('filtra opções de forma case-insensitive e retorna tudo quando busca está vazia', () => {
    const options = ['app_core', 'Analytics_DB', 'postgres', 'vendas_prod'];

    expect(filterComboboxOptions(options, '')).toEqual(options);
    expect(filterComboboxOptions(options, '   ')).toEqual(options);
    expect(filterComboboxOptions(options, 'ANA')).toEqual(['Analytics_DB']);
    expect(filterComboboxOptions(options, 'prod')).toEqual(['vendas_prod']);
    expect(filterComboboxOptions(options, 'inexistente')).toEqual([]);
  });

  it('invalida a chave de cache ao alterar motor, servidor, porta, usuário ou SSH', () => {
    const base = buildDatabaseCacheKey(makeCacheParams());

    expect(buildDatabaseCacheKey(makeCacheParams({ engine: 'mysql' }))).not.toBe(base);
    expect(buildDatabaseCacheKey(makeCacheParams({ host: '10.0.0.1' }))).not.toBe(base);
    expect(buildDatabaseCacheKey(makeCacheParams({ port: '5433' }))).not.toBe(base);
    expect(buildDatabaseCacheKey(makeCacheParams({ username: 'admin' }))).not.toBe(base);
    expect(
      buildDatabaseCacheKey(makeCacheParams({ sshEnabled: true, sshHost: 'bastion.local' })),
    ).not.toBe(base);

    const withSsh = buildDatabaseCacheKey(
      makeCacheParams({ sshEnabled: true, sshHost: 'bastion.local', sshUsername: 'ops' }),
    );
    expect(
      buildDatabaseCacheKey(
        makeCacheParams({ sshEnabled: true, sshHost: 'bastion2.local', sshUsername: 'ops' }),
      ),
    ).not.toBe(withSsh);
  });

  it('gera candidatos de manutenção e parsing de bancos no PostgreSQL', () => {
    expect(POSTGRES_LIST_DATABASES_SQL).toContain('pg_database');
    expect(POSTGRES_LIST_DATABASES_SQL).toContain('datistemplate = false');
    expect(POSTGRES_LIST_DATABASES_SQL).toContain('datallowconn = true');

    expect(
      buildPostgresMaintenanceCandidates({ database: 'app_db', username: 'postgres' }),
    ).toEqual(['postgres', 'app_db', 'template1']);

    expect(
      parsePostgresDatabases([
        { datname: 'vendas' },
        { datname: 'app_db' },
        { datname: 'vendas' },
        { datname: '' },
        { datname: null },
      ]),
    ).toEqual(['app_db', 'vendas']);
  });

  it('filtra schemas de sistema no parsing de SHOW DATABASES do MySQL', () => {
    expect(MYSQL_LIST_DATABASES_SQL).toBe('SHOW DATABASES');

    expect(
      parseMysqlDatabases([
        { Database: 'information_schema' },
        { Database: 'mysql' },
        { Database: 'performance_schema' },
        { Database: 'sys' },
        { Database: 'loja_db' },
        { database: 'analytics' },
      ]),
    ).toEqual(['analytics', 'loja_db']);
  });

  it('consulta bancos ativos e faz parsing correto no MSSQL', () => {
    expect(MSSQL_LIST_DATABASES_SQL).toContain('sys.databases');
    expect(MSSQL_LIST_DATABASES_SQL).toContain('state = 0');

    expect(
      parseMssqlDatabases([
        { name: 'master' },
        { name: 'ERP_Prod' },
        { name: 'ERP_Prod' },
        { name: undefined },
      ]),
    ).toEqual(['ERP_Prod', 'master']);
  });
});
