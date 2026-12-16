/**
 * Remove prefixos técnicos do Electron IPC (ex.: "Error invoking remote method 'south:...': Error:")
 * preservando apenas a mensagem funcional para exibição ao usuário.
 */
export function cleanErrorMessage(error: unknown, fallback: string): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';

  if (!raw.trim()) {
    return fallback;
  }

  const cleaned = raw
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim();

  return cleaned || fallback;
}
