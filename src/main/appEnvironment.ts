import path from 'path';

export interface IconAssetResolveOptions {
  isPackaged: boolean;
  projectRoot: string;
  resourcesPath: string;
  filename: string;
}

/**
 * Determina se a aplicação está rodando em ambiente de desenvolvimento.
 */
export function detectIsDev(isPackaged: boolean, nodeEnv?: string): boolean {
  return !isPackaged || nodeEnv === 'development';
}

/**
 * Retorna o diretório userData isolado para desenvolvimento (South-Dev),
 * ou null quando em execução de produção.
 */
export function resolveDevUserDataPath(appDataPath: string, isDev: boolean): string | null {
  if (!isDev) return null;
  return path.join(appDataPath, 'South-Dev');
}

/**
 * Formata o título de janela/tray adicionando o sufixo [Dev] em desenvolvimento.
 */
export function formatAppTitle(baseTitle: string, isDev: boolean): string {
  return isDev ? `${baseTitle} [Dev]` : baseTitle;
}

/**
 * Resolve o caminho de um arquivo de ícone em build/ (dev) ou resources/icons/ (empacotado).
 */
export function resolveIconAssetPath({
  isPackaged,
  projectRoot,
  resourcesPath,
  filename,
}: IconAssetResolveOptions): string {
  if (isPackaged) {
    return path.join(resourcesPath, 'icons', filename);
  }
  return path.join(projectRoot, 'build', filename);
}
