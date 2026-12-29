export type LiveDiffEffectMode = 'solid' | 'smooth' | 'flash' | 'border' | 'off';

export interface LiveDiffEffectOption {
  value: LiveDiffEffectMode;
  label: string;
  description: string;
}

export const DEFAULT_LIVE_DIFF_EFFECT_MODE: LiveDiffEffectMode = 'flash';

export const LIVE_DIFF_EFFECT_OPTIONS: readonly LiveDiffEffectOption[] = [
  {
    value: 'flash',
    label: 'Flash gradual',
    description: 'Realce destacado que suaviza até desaparecer antes da próxima atualização',
  },
  {
    value: 'smooth',
    label: 'Piscar suave',
    description: 'Pulso contínuo e delicado de opacidade enquanto o destaque estiver ativo',
  },
  {
    value: 'solid',
    label: 'Fixo',
    description: 'Realce estático sem animação até a próxima atualização automática',
  },
  {
    value: 'border',
    label: 'Borda discreta',
    description: 'Destaca apenas o contorno da célula ou linha alterada, preservando o fundo',
  },
  {
    value: 'off',
    label: 'Desativado',
    description: 'Mantém apenas o indicador numérico na barra da grade, sem realce nas células',
  },
] as const;

const VALID_MODES = new Set<LiveDiffEffectMode>(
  LIVE_DIFF_EFFECT_OPTIONS.map((opt) => opt.value),
);

const CYCLE_ORDER: readonly LiveDiffEffectMode[] = ['flash', 'smooth', 'solid', 'border', 'off'];

export function isLiveDiffEffectMode(value: unknown): value is LiveDiffEffectMode {
  return typeof value === 'string' && VALID_MODES.has(value as LiveDiffEffectMode);
}

export function getLiveDiffEffectLabel(mode: LiveDiffEffectMode): string {
  return (
    LIVE_DIFF_EFFECT_OPTIONS.find((opt) => opt.value === mode)?.label ??
    LIVE_DIFF_EFFECT_OPTIONS[0].label
  );
}

export function getNextLiveDiffEffectMode(current: LiveDiffEffectMode): LiveDiffEffectMode {
  const index = CYCLE_ORDER.indexOf(current);
  if (index === -1) return DEFAULT_LIVE_DIFF_EFFECT_MODE;
  return CYCLE_ORDER[(index + 1) % CYCLE_ORDER.length];
}
