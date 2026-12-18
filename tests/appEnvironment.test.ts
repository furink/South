import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { describe, expect, it } from 'vitest';
import {
  detectIsDev,
  formatAppTitle,
  resolveDevUserDataPath,
  resolveIconAssetPath,
} from '../src/main/appEnvironment';

describe('Modo Dev e Ativos de Identidade Visual (REC-002 e REC-003)', () => {
  it('identifica ambiente Dev quando não empacotado ou NODE_ENV=development', () => {
    expect(detectIsDev(false, 'production')).toBe(true);
    expect(detectIsDev(true, 'development')).toBe(true);
    expect(detectIsDev(true, 'production')).toBe(false);
    expect(detectIsDev(true, undefined)).toBe(false);
  });

  it('isola userData em South-Dev apenas em modo Dev', () => {
    const appData = resolve('/tmp/appdata');
    expect(resolveDevUserDataPath(appData, true)).toBe(join(appData, 'South-Dev'));
    expect(resolveDevUserDataPath(appData, false)).toBeNull();
  });

  it('aplica sufixo [Dev] no título apenas em desenvolvimento', () => {
    expect(formatAppTitle('South', true)).toBe('South [Dev]');
    expect(formatAppTitle('South', false)).toBe('South');
  });

  it('resolve caminho de ícones conforme app.isPackaged', () => {
    const projectRoot = resolve('/repo/south');
    const resourcesPath = resolve('/app/resources');

    expect(
      resolveIconAssetPath({
        isPackaged: false,
        projectRoot,
        resourcesPath,
        filename: 'icon.ico',
      }),
    ).toBe(join(projectRoot, 'build', 'icon.ico'));

    expect(
      resolveIconAssetPath({
        isPackaged: true,
        projectRoot,
        resourcesPath,
        filename: 'tray-icon-16.png',
      }),
    ).toBe(join(resourcesPath, 'icons', 'tray-icon-16.png'));
  });

  it('garante geração e assinaturas binárias válidas dos ícones oficiais em build/', () => {
    const buildDir = resolve(__dirname, '../build');
    const requiredFiles = [
      'icon.svg',
      'icon-tray.svg',
      'icon.png',
      'icons/256x256.png',
      'tray-icon.png',
      'tray-icon-16.png',
      'icon.ico',
      'icon.icns',
    ];

    for (const rel of requiredFiles) {
      expect(existsSync(join(buildDir, rel))).toBe(true);
    }

    const pngHeader = readFileSync(join(buildDir, 'icon.png')).subarray(0, 8);
    expect(Array.from(pngHeader)).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);

    const icoHeader = readFileSync(join(buildDir, 'icon.ico')).subarray(0, 4);
    expect(Array.from(icoHeader)).toEqual([0, 0, 1, 0]);

    const icnsHeader = readFileSync(join(buildDir, 'icon.icns')).subarray(0, 4).toString('ascii');
    expect(icnsHeader).toBe('icns');
  });
});
