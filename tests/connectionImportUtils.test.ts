import { describe, expect, it } from 'vitest';
import type { ConnectionConfig, ImportedConnectionCandidate } from '../src/shared/database';
import {
  applyBatchDuplicateResolution,
  buildConnectionDuplicateKey,
  buildImportCommitPayload,
  collectImportGroupOptions,
  formatUnsupportedEnginesSummary,
  prepareImportPreviewRows,
} from '../src/renderer/utils/connectionImportUtils';

function makeCandidate(
  overrides: Partial<ImportedConnectionCandidate> = {},
): ImportedConnectionCandidate {
  return {
    candidateId: 'cand-1',
    source: 'dbeaver',
    sourceLabel: 'DBeaver',
    name: 'ERP Principal',
    engine: 'postgresql',
    environment: 'development',
    group: 'Clientes',
    host: 'db.exemplo.com',
    port: 5432,
    database: 'erp',
    username: 'postgres',
    ssl: { enabled: false, rejectUnauthorized: true },
    ssh: {
      enabled: false,
      host: '',
      port: 22,
      username: '',
      authMethod: 'password',
    },
    ...overrides,
  };
}

function makeExisting(overrides: Partial<ConnectionConfig> = {}): ConnectionConfig {
  return {
    id: 'conn-existing-1',
    name: 'ERP Existente',
    engine: 'postgresql',
    environment: 'production',
    group: 'Producao',
    host: 'DB.EXEMPLO.COM',
    port: 5432,
    database: 'ERP',
    username: 'POSTGRES',
    ssl: { enabled: true, rejectUnauthorized: true },
    ssh: {
      enabled: false,
      host: '',
      port: 22,
      username: '',
      authMethod: 'password',
    },
    hasPassword: true,
    hasSshSecret: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('connectionImportUtils', () => {
  it('normaliza chave de duplicidade com trim e lowercase', () => {
    const keyA = buildConnectionDuplicateKey({
      engine: 'PostgreSQL ',
      host: '  DB.Exemplo.COM ',
      port: 5432,
      database: ' ERP ',
      username: ' Admin ',
    });
    const keyB = buildConnectionDuplicateKey({
      engine: 'postgresql',
      host: 'db.exemplo.com',
      port: 5432,
      database: 'erp',
      username: 'admin',
    });

    expect(keyA).toBe(keyB);
    expect(keyA).toBe('postgresql|db.exemplo.com|5432|erp|admin');
  });

  it('prepara linhas marcando duplicadas como desmarcadas e skip, e novas como selecionadas', () => {
    const dupCandidate = makeCandidate({ candidateId: 'c-dup' });
    const newCandidate = makeCandidate({
      candidateId: 'c-new',
      name: 'Analytics',
      database: 'analytics',
      group: 'BI',
    });

    const rows = prepareImportPreviewRows([dupCandidate, newCandidate], [makeExisting()]);

    expect(rows[0].isDuplicate).toBe(true);
    expect(rows[0].selected).toBe(false);
    expect(rows[0].duplicateResolution).toBe('skip');
    expect(rows[0].existingConnectionId).toBe('conn-existing-1');
    expect(rows[0].existingConnectionName).toBe('ERP Existente');

    expect(rows[1].isDuplicate).toBe(false);
    expect(rows[1].selected).toBe(true);
    expect(rows[1].group).toBe('BI');
  });

  it('aplica resolução em lote somente para linhas duplicadas', () => {
    const rows = prepareImportPreviewRows(
      [
        makeCandidate({ candidateId: 'c-dup' }),
        makeCandidate({ candidateId: 'c-new', database: 'novo' }),
      ],
      [makeExisting()],
    );

    const asCopy = applyBatchDuplicateResolution(rows, 'copy');
    expect(asCopy[0].duplicateResolution).toBe('copy');
    expect(asCopy[0].selected).toBe(true);
    expect(asCopy[1].selected).toBe(true);

    const asUpdate = applyBatchDuplicateResolution(asCopy, 'update');
    expect(asUpdate[0].duplicateResolution).toBe('update');
    expect(asUpdate[0].selected).toBe(true);

    const asSkip = applyBatchDuplicateResolution(asUpdate, 'skip');
    expect(asSkip[0].duplicateResolution).toBe('skip');
    expect(asSkip[0].selected).toBe(false);
    expect(asSkip[1].selected).toBe(true);
  });

  it('constrói payload de commit respeitando create, copy, update, skip e preservação de grupo', () => {
    const rows = prepareImportPreviewRows(
      [
        makeCandidate({ candidateId: 'c-create', database: 'novo', name: 'Novo Banco', group: 'Equipe A' }),
        makeCandidate({ candidateId: 'c-copy', name: 'ERP Principal', group: 'Equipe B' }),
        makeCandidate({ candidateId: 'c-copy-suffix', name: 'ERP Principal (Cópia)', group: 'Equipe B' }),
        makeCandidate({ candidateId: 'c-update', name: 'ERP Atualizado', group: 'Equipe C' }),
        makeCandidate({ candidateId: 'c-skip', name: 'ERP Ignorado' }),
      ],
      [makeExisting()],
    );

    rows[1] = { ...rows[1], selected: true, duplicateResolution: 'copy' };
    rows[2] = { ...rows[2], selected: true, duplicateResolution: 'copy' };
    rows[3] = { ...rows[3], selected: true, duplicateResolution: 'update' };
    // Even if selected is toggled manually on skip, buildImportCommitPayload must ignore it
    rows[4] = { ...rows[4], selected: true, duplicateResolution: 'skip' };

    const payload = buildImportCommitPayload(rows);
    expect(payload).toHaveLength(4);

    expect(payload[0].action).toBe('create');
    expect(payload[0].payload.name).toBe('Novo Banco');
    expect(payload[0].payload.group).toBe('Equipe A');

    expect(payload[1].action).toBe('copy');
    expect(payload[1].payload.name).toBe('ERP Principal (Cópia)');
    expect(payload[1].payload.group).toBe('Equipe B');

    expect(payload[2].action).toBe('copy');
    expect(payload[2].payload.name).toBe('ERP Principal (Cópia)');

    expect(payload[3].action).toBe('update');
    expect(payload[3].existingConnectionId).toBe('conn-existing-1');
    expect(payload[3].payload.id).toBe('conn-existing-1');
    expect(payload[3].payload.group).toBe('Equipe C');
  });

  it('formata resumo de motores não suportados em português amigável', () => {
    expect(formatUnsupportedEnginesSummary([])).toBeNull();
    expect(
      formatUnsupportedEnginesSummary([
        { engineName: 'Oracle', count: 1, source: 'dbeaver' },
      ]),
    ).toBe('1 conexão ignorada (Oracle: 1)');
    expect(
      formatUnsupportedEnginesSummary([
        { engineName: 'Oracle', count: 2, source: 'dbeaver' },
        { engineName: 'SQLite', count: 1, source: 'datagrip' },
        { engineName: 'Oracle', count: 1, source: 'env' },
      ]),
    ).toBe('4 conexões ignoradas (Oracle: 3, SQLite: 1)');
  });

  it('reúne grupos existentes e detectados com deduplicação e ordenação em pt-BR', () => {
    const options = collectImportGroupOptions(
      [
        makeExisting({ id: 'e1', group: 'Produção' }),
        makeExisting({ id: 'e2', group: 'Clientes' }),
        makeExisting({ id: 'e3', group: 'Geral' }),
      ],
      [
        { group: 'clientes' },
        { group: 'Analytics' },
        { group: '  ' },
        { group: 'geral' },
      ],
    );

    expect(options).toEqual([
      { value: '', label: 'Geral' },
      { value: 'Analytics', label: 'Analytics' },
      { value: 'Clientes', label: 'Clientes' },
      { value: 'Produção', label: 'Produção' },
    ]);
  });
});
