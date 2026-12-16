import { describe, expect, it } from 'vitest';
import {
  buildIndexDdl,
  buildTableDdl,
  formatQualifiedName,
  quoteIdentifier,
} from '../src/main/adapters/ddlBuilder';
import type { ColumnMetadata, IndexMetadata } from '../src/shared/database';

describe('ddlBuilder', () => {
  it('aplica escape de identificadores conforme o dialeto SQL', () => {
    expect(quoteIdentifier('postgresql', 'my"table')).toBe('"my""table"');
    expect(quoteIdentifier('mysql', 'my`table')).toBe('`my``table`');
    expect(quoteIdentifier('mssql', 'my]table')).toBe('[my]]table]');
  });

  it('formata nome qualificado com schema opcional', () => {
    expect(formatQualifiedName('postgresql', 'users', 'public')).toBe('"public"."users"');
    expect(formatQualifiedName('mysql', 'users', 'app_db')).toBe('`app_db`.`users`');
    expect(formatQualifiedName('mssql', 'SA1010', 'dbo')).toBe('[dbo].[SA1010]');
    expect(formatQualifiedName('mssql', 'SA1010')).toBe('[SA1010]');
  });

  it('gera DDL de tabela com colunas, PK, FK e índices secundários nos três dialetos', () => {
    const columns: ColumnMetadata[] = [
      {
        name: 'id',
        dataType: 'integer',
        nullable: false,
        defaultValue: null,
        isPrimaryKey: true,
        isForeignKey: false,
      },
      {
        name: 'tenant_id',
        dataType: 'integer',
        nullable: false,
        defaultValue: '1',
        isPrimaryKey: false,
        isForeignKey: true,
        foreignKeyTarget: 'dbo.tenants.id',
      },
      {
        name: 'email',
        dataType: 'varchar(120)',
        nullable: true,
        defaultValue: null,
        isPrimaryKey: false,
        isForeignKey: false,
      },
    ];

    const indexes: IndexMetadata[] = [
      { name: 'pk_users', columns: ['id'], isUnique: true, isPrimary: true },
      { name: 'ix_users_email', columns: ['email'], isUnique: true, isPrimary: false },
    ];

    const pgDdl = buildTableDdl('postgresql', 'users', 'public', columns, indexes);
    expect(pgDdl).toContain('CREATE TABLE "public"."users"');
    expect(pgDdl).toContain('"id" integer NOT NULL');
    expect(pgDdl).toContain('"tenant_id" integer NOT NULL DEFAULT 1');
    expect(pgDdl).toContain('CONSTRAINT "pk_users" PRIMARY KEY ("id")');
    expect(pgDdl).toContain('FOREIGN KEY ("tenant_id") REFERENCES "dbo"."tenants"("id")');
    expect(pgDdl).toContain('CREATE UNIQUE INDEX "ix_users_email"');

    const mssqlDdl = buildTableDdl('mssql', 'users', 'dbo', columns, indexes);
    expect(mssqlDdl).toContain('CREATE TABLE [dbo].[users]');
    expect(mssqlDdl).toContain('CONSTRAINT [pk_users] PRIMARY KEY ([id])');
    expect(mssqlDdl).toContain('CREATE UNIQUE INDEX [ix_users_email]');

    const mysqlIdxDdl = buildIndexDdl('mysql', indexes[1], 'users', 'app');
    expect(mysqlIdxDdl).toBe('CREATE UNIQUE INDEX `ix_users_email`\n  ON `app`.`users` (`email`);');
  });
});
