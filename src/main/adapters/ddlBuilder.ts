import type {
  ColumnMetadata,
  DatabaseObjectNode,
  IndexMetadata,
} from '../../shared/database';
import type { DatabaseEngine } from '../../shared/ipc';

/**
 * Aplica escape de identificador conforme o dialeto SQL do motor.
 */
export function quoteIdentifier(engine: DatabaseEngine, identifier: string): string {
  switch (engine) {
    case 'postgresql':
      return `"${identifier.replace(/"/g, '""')}"`;
    case 'mysql':
      return `\`${identifier.replace(/`/g, '``')}\``;
    case 'mssql':
      return `[${identifier.replace(/\]/g, ']]')}]`;
  }
}

/**
 * Formata nome qualificado com schema quando informado.
 */
export function formatQualifiedName(
  engine: DatabaseEngine,
  name: string,
  schema?: string,
): string {
  if (!schema) {
    return quoteIdentifier(engine, name);
  }
  return `${quoteIdentifier(engine, schema)}.${quoteIdentifier(engine, name)}`;
}

/**
 * Gera DDL legível de criação de índice para o dialeto informado.
 */
export function buildIndexDdl(
  engine: DatabaseEngine,
  index: IndexMetadata,
  tableName: string,
  schema?: string,
): string {
  const qualifiedTable = formatQualifiedName(engine, tableName, schema);
  const quotedCols = index.columns.map((col) => quoteIdentifier(engine, col)).join(', ');

  if (index.isPrimary) {
    const constraintName = quoteIdentifier(engine, index.name);
    return `ALTER TABLE ${qualifiedTable}\n  ADD CONSTRAINT ${constraintName} PRIMARY KEY (${quotedCols});`;
  }

  const uniqueKeyword = index.isUnique ? 'UNIQUE ' : '';
  const quotedIndexName = quoteIdentifier(engine, index.name);
  return `CREATE ${uniqueKeyword}INDEX ${quotedIndexName}\n  ON ${qualifiedTable} (${quotedCols});`;
}

/**
 * Constrói o DDL completo de uma tabela a partir de seus metadados estruturais.
 */
export function buildTableDdl(
  engine: DatabaseEngine,
  name: string,
  schema: string | undefined,
  columns: ColumnMetadata[],
  indexes: IndexMetadata[],
): string {
  const qualifiedTable = formatQualifiedName(engine, name, schema);
  const lines: string[] = [];

  for (const col of columns) {
    const parts: string[] = [`  ${quoteIdentifier(engine, col.name)} ${col.dataType}`];
    if (!col.nullable) {
      parts.push('NOT NULL');
    }
    if (col.defaultValue !== null && col.defaultValue !== '') {
      parts.push(`DEFAULT ${col.defaultValue}`);
    }
    lines.push(parts.join(' '));
  }

  const primaryIndex = indexes.find((idx) => idx.isPrimary);
  const pkColumns =
    primaryIndex && primaryIndex.columns.length > 0
      ? primaryIndex.columns
      : columns.filter((c) => c.isPrimaryKey).map((c) => c.name);

  if (pkColumns.length > 0) {
    const quotedPk = pkColumns.map((col) => quoteIdentifier(engine, col)).join(', ');
    if (primaryIndex?.name) {
      lines.push(
        `  CONSTRAINT ${quoteIdentifier(engine, primaryIndex.name)} PRIMARY KEY (${quotedPk})`,
      );
    } else {
      lines.push(`  PRIMARY KEY (${quotedPk})`);
    }
  }

  for (const col of columns) {
    if (col.isForeignKey && col.foreignKeyTarget) {
      const targetParts = col.foreignKeyTarget.split('.');
      const formattedTarget =
        targetParts.length === 3
          ? `${formatQualifiedName(engine, targetParts[1], targetParts[0])}(${quoteIdentifier(engine, targetParts[2])})`
          : targetParts.length === 2
            ? `${quoteIdentifier(engine, targetParts[0])}(${quoteIdentifier(engine, targetParts[1])})`
            : col.foreignKeyTarget;

      lines.push(
        `  FOREIGN KEY (${quoteIdentifier(engine, col.name)}) REFERENCES ${formattedTarget}`,
      );
    }
  }

  const createStatement =
    lines.length > 0
      ? `CREATE TABLE ${qualifiedTable} (\n${lines.join(',\n')}\n);`
      : `CREATE TABLE ${qualifiedTable} ();`;

  const secondaryIndexes = indexes.filter((idx) => !idx.isPrimary);
  if (secondaryIndexes.length === 0) {
    return createStatement;
  }

  const indexStatements = secondaryIndexes.map((idx) =>
    buildIndexDdl(engine, idx, name, schema),
  );
  return `${createStatement}\n\n${indexStatements.join('\n\n')}`;
}

/**
 * Pastas padrão exibidas ao expandir um schema na árvore de objetos.
 */
export function buildSchemaFolders(schema: string): DatabaseObjectNode[] {
  return [
    {
      id: `folder:${schema}:tables`,
      name: 'Tabelas',
      kind: 'folder',
      schema,
      folderCategory: 'tables',
      hasChildren: true,
    },
    {
      id: `folder:${schema}:views`,
      name: 'Views',
      kind: 'folder',
      schema,
      folderCategory: 'views',
      hasChildren: true,
    },
  ];
}

/**
 * Pastas padrão exibidas ao expandir uma tabela na árvore de objetos.
 */
export function buildTableFolders(schema: string, tableName: string): DatabaseObjectNode[] {
  return [
    {
      id: `folder:${schema}:${tableName}:columns`,
      name: 'Colunas',
      kind: 'folder',
      schema,
      parentObject: tableName,
      folderCategory: 'columns',
      hasChildren: true,
    },
    {
      id: `folder:${schema}:${tableName}:indexes`,
      name: 'Índices',
      kind: 'folder',
      schema,
      parentObject: tableName,
      folderCategory: 'indexes',
      hasChildren: true,
    },
    {
      id: `folder:${schema}:${tableName}:triggers`,
      name: 'Triggers',
      kind: 'folder',
      schema,
      parentObject: tableName,
      folderCategory: 'triggers',
      hasChildren: true,
    },
  ];
}

/**
 * Pastas padrão exibidas ao expandir uma view na árvore de objetos.
 */
export function buildViewFolders(schema: string, viewName: string): DatabaseObjectNode[] {
  return [
    {
      id: `folder:${schema}:${viewName}:columns`,
      name: 'Colunas',
      kind: 'folder',
      schema,
      parentObject: viewName,
      folderCategory: 'columns',
      hasChildren: true,
    },
  ];
}
