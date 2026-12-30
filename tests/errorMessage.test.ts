import { describe, expect, it } from 'vitest';
import { sanitizeDatabaseError } from '../src/main/adapters/adapterRegistry';
import { cleanErrorMessage } from '../src/renderer/utils/errorMessage';

describe('cleanErrorMessage', () => {
  it('remove prefixo técnico de invocação remota do Electron', () => {
    const err = new Error(
      "Error invoking remote method 'south:query:execute': Error: Não foi possível concluir a operação no servidor de banco de dados.",
    );
    expect(cleanErrorMessage(err, 'Erro padrão')).toBe(
      'Não foi possível concluir a operação no servidor de banco de dados.',
    );
  });

  it('usa fallback quando o erro está vazio', () => {
    expect(cleanErrorMessage(new Error('   '), 'Falha genérica.')).toBe('Falha genérica.');
    expect(cleanErrorMessage(null, 'Falha genérica.')).toBe('Falha genérica.');
  });
});

describe('sanitizeDatabaseError', () => {
  it('preserva mensagem detalhada do SGBD acima de 180 caracteres e trunca apenas acima de 320', () => {
    const mediumMsg = `Incorrect datetime value: '' for column 'created_at' at row 1 ${'x'.repeat(160)}`;
    expect(mediumMsg.length).toBeGreaterThan(180);
    expect(mediumMsg.length).toBeLessThanOrEqual(320);
    expect(sanitizeDatabaseError(new Error(mediumMsg))).toBe(mediumMsg);

    const longMsg = `Erro longo: ${'a'.repeat(350)}`;
    const sanitized = sanitizeDatabaseError(new Error(longMsg));
    expect(sanitized).toHaveLength(320);
    expect(sanitized.endsWith('…')).toBe(true);
  });

  it('normaliza quebras de linha e descarta linhas de stack trace', () => {
    const multiLine = new Error(
      "Incorrect time value: '18:88'\nfor column 'hora_fim' at row 1\n  at PromisePool.execute (node_modules/mysql2/index.js:10:5)",
    );
    expect(sanitizeDatabaseError(multiLine)).toBe(
      "Incorrect time value: '18:88' for column 'hora_fim' at row 1",
    );
  });
});
