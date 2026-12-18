import { readdirSync, readFileSync, statSync } from 'fs';
import { join, resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { computeTooltipPosition } from '../src/renderer/utils/tooltipPosition';

function collectRendererSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      files.push(...collectRendererSourceFiles(fullPath));
    } else if (fullPath.endsWith('.ts') || fullPath.endsWith('.tsx')) {
      files.push(fullPath);
    }
  }

  return files;
}

describe('Tooltip Estilizada e Regra Anti-Regressão (REC-001)', () => {
  const viewport = { width: 1000, height: 700 };
  const tooltipSize = { width: 140, height: 32 };

  it('posiciona centralizado acima do gatilho quando há espaço', () => {
    const trigger = { top: 200, left: 400, right: 440, bottom: 230, width: 40, height: 30 };
    const result = computeTooltipPosition(trigger, tooltipSize, viewport, 'top');

    expect(result.placement).toBe('top');
    expect(result.top).toBe(160);
    expect(result.left).toBe(350);
  });

  it('inverte automaticamente para baixo quando ultrapassa a borda superior', () => {
    const trigger = { top: 10, left: 400, right: 440, bottom: 40, width: 40, height: 30 };
    const result = computeTooltipPosition(trigger, tooltipSize, viewport, 'top');

    expect(result.placement).toBe('bottom');
    expect(result.top).toBe(48);
  });

  it('inverte automaticamente da direita para a esquerda próximo à borda direita', () => {
    const trigger = { top: 200, left: 950, right: 990, bottom: 230, width: 40, height: 30 };
    const result = computeTooltipPosition(trigger, tooltipSize, viewport, 'right');

    expect(result.placement).toBe('left');
    expect(result.left).toBe(802);
  });

  it('mantém coordenadas contidas dentro da viewport (clamp lateral)', () => {
    const trigger = { top: 200, left: 2, right: 22, bottom: 230, width: 20, height: 30 };
    const result = computeTooltipPosition(trigger, tooltipSize, viewport, 'top');

    expect(result.left).toBeGreaterThanOrEqual(8);
    expect(result.left + tooltipSize.width).toBeLessThanOrEqual(viewport.width - 8);
  });

  it('proíbe qualquer atributo HTML nativo title= nos arquivos de interface em src/renderer/', () => {
    const rendererDir = resolve(__dirname, '../src/renderer');
    const files = collectRendererSourceFiles(rendererDir);
    const violations: string[] = [];

    // Detecta atributo JSX nativo title="..." ou title={...} (inclusive em tags multilinha), ignorando document.title
    const nativeTitleAttrRegex = /<[A-Za-z0-9_.]+(?:\s+[^>]*?)?\s+title\s*=\s*(?:["'{])/;

    for (const file of files) {
      const content = readFileSync(file, 'utf-8');
      if (nativeTitleAttrRegex.test(content)) {
        violations.push(file);
      }
    }

    expect(violations).toEqual([]);
  });
});
