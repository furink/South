import { readdirSync, readFileSync, statSync } from 'fs';
import { join, resolve } from 'path';
import { describe, expect, it } from 'vitest';
import {
  computeSelectDropdownPosition,
  filterSelectOptions,
  type SearchableSelectOption,
} from '../src/renderer/utils/searchableSelectUtils';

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

describe('Selects Estilizados e Pesquisáveis (SearchableSelect)', () => {
  const sampleOptions: SearchableSelectOption[] = [
    { value: 'development', label: 'Desenvolvimento', keywords: 'dev local' },
    { value: 'staging', label: 'Homologação', keywords: 'hml qa' },
    { value: 'production', label: 'Produção', keywords: 'prod live' },
  ];

  it('retorna todas as opções quando a consulta está vazia', () => {
    expect(filterSelectOptions(sampleOptions, '')).toEqual(sampleOptions);
    expect(filterSelectOptions(sampleOptions, '   ')).toEqual(sampleOptions);
  });

  it('filtra opções ignorando maiúsculas, minúsculas e acentuação', () => {
    const result = filterSelectOptions(sampleOptions, 'producao');
    expect(result).toHaveLength(1);
    expect(result[0]?.value).toBe('production');

    const stagingResult = filterSelectOptions(sampleOptions, 'HOMOLOG');
    expect(stagingResult).toHaveLength(1);
    expect(stagingResult[0]?.value).toBe('staging');
  });

  it('filtra opções usando palavras-chave auxiliares e retorna vazio sem correspondência', () => {
    const byKeyword = filterSelectOptions(sampleOptions, 'prod');
    expect(byKeyword.map((o) => o.value)).toEqual(['production']);

    expect(filterSelectOptions(sampleOptions, 'inexistente')).toEqual([]);
  });

  it('posiciona o dropdown abaixo do gatilho respeitando minWidth', () => {
    const trigger = { top: 100, left: 200, right: 320, bottom: 132, width: 120, height: 32 };
    const viewport = { width: 1000, height: 700 };

    const pos = computeSelectDropdownPosition(trigger, viewport, { minWidth: 210 });

    expect(pos.placement).toBe('bottom');
    expect(pos.top).toBe(136);
    expect(pos.left).toBe(200);
    expect(pos.width).toBe(210);
  });

  it('inverte automaticamente para cima quando próximo à borda inferior', () => {
    const trigger = { top: 620, left: 200, right: 360, bottom: 652, width: 160, height: 32 };
    const viewport = { width: 1000, height: 700 };

    const pos = computeSelectDropdownPosition(trigger, viewport);

    expect(pos.placement).toBe('top');
    expect(pos.bottom).toBe(84);
  });

  it('aplica clamp horizontal para não vazar da viewport à direita', () => {
    const trigger = { top: 100, left: 900, right: 980, bottom: 132, width: 80, height: 32 };
    const viewport = { width: 1000, height: 700 };

    const pos = computeSelectDropdownPosition(trigger, viewport, { minWidth: 210 });

    expect(pos.width).toBe(210);
    expect(pos.left).toBe(782);
    expect(pos.left + pos.width).toBeLessThanOrEqual(viewport.width - 8);
  });

  it('proíbe qualquer elemento HTML nativo <select> nos arquivos de interface em src/renderer/', () => {
    const rendererDir = resolve(__dirname, '../src/renderer');
    const files = collectRendererSourceFiles(rendererDir);
    const violations: string[] = [];

    const nativeSelectRegex = /<select(?:\s|>)/;

    for (const file of files) {
      const content = readFileSync(file, 'utf-8');
      if (nativeSelectRegex.test(content)) {
        violations.push(file);
      }
    }

    expect(violations).toEqual([]);
  });
});
