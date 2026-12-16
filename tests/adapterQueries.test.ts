import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';

describe('Regressão das consultas de introspecção dos adaptadores', () => {
  it('escapa underscore em db[_]% no MSSQL para não excluir o schema dbo', () => {
    const mssqlSource = readFileSync(
      resolve(__dirname, '../src/main/adapters/mssqlAdapter.ts'),
      'utf-8',
    );
    expect(mssqlSource).not.toContain("NOT LIKE 'db_%'");
    expect(mssqlSource).toContain("NOT LIKE 'db[_]%'");
  });

  it('usa aliases minúsculos explícitos nas consultas information_schema do MySQL', () => {
    const mysqlSource = readFileSync(
      resolve(__dirname, '../src/main/adapters/mysqlAdapter.ts'),
      'utf-8',
    );

    expect(mysqlSource).toContain('SELECT SCHEMA_NAME AS schema_name');

    const tableQueries = mysqlSource.match(/FROM information_schema\.tables/g) ?? [];
    const aliasedTableQueries = mysqlSource.match(/SELECT TABLE_NAME AS table_name/g) ?? [];
    expect(tableQueries.length).toBeGreaterThan(0);
    expect(aliasedTableQueries.length).toBe(tableQueries.length);
  });
});
