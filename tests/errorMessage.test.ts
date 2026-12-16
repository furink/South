import { describe, expect, it } from 'vitest';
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
