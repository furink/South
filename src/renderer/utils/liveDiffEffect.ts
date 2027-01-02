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

export type MatchHighlightEffectPreference = LiveDiffEffectMode | 'inherit';

export interface MatchHighlightEffectOption {
  value: MatchHighlightEffectPreference;
  label: string;
  description: string;
}

export const DEFAULT_MATCH_HIGHLIGHT_EFFECT_MODE: MatchHighlightEffectPreference = 'solid';

export const MATCH_HIGHLIGHT_EFFECT_OPTIONS: readonly MatchHighlightEffectOption[] = [
  {
    value: 'inherit',
    label: 'Seguir o mesmo efeito do Auto-Refresh',
    description:
      'Adota automaticamente o efeito visual configurado para o Live Diff do Auto-Refresh',
  },
  {
    value: 'flash',
    label: 'Flash gradual',
    description:
      'Pulso inicial destacado nas ocorrências iguais ao trocar o valor selecionado, assentando em realce sutil',
  },
  {
    value: 'smooth',
    label: 'Piscar suave',
    description:
      'Pulso contínuo e delicado de opacidade nas ocorrências iguais enquanto o destaque estiver ativo',
  },
  {
    value: 'solid',
    label: 'Fixo',
    description: 'Realce estático sem animação em todas as ocorrências iguais ao valor selecionado',
  },
  {
    value: 'border',
    label: 'Borda discreta',
    description:
      'Destaca apenas o contorno das ocorrências iguais, preservando o fundo original da grade',
  },
  {
    value: 'off',
    label: 'Desativado',
    description:
      'Oculta o realce visual nas células e mantém a contagem clicável disponível na barra da grade',
  },
] as const;

export function isMatchHighlightEffectPreference(
  value: unknown,
): value is MatchHighlightEffectPreference {
  return value === 'inherit' || isLiveDiffEffectMode(value);
}

export function resolveMatchHighlightEffectMode(
  preference: MatchHighlightEffectPreference,
  liveDiffEffectMode: LiveDiffEffectMode,
): LiveDiffEffectMode {
  if (preference === 'inherit') {
    return isLiveDiffEffectMode(liveDiffEffectMode)
      ? liveDiffEffectMode
      : DEFAULT_LIVE_DIFF_EFFECT_MODE;
  }
  if (isLiveDiffEffectMode(preference)) {
    return preference;
  }
  return 'solid';
}

export function getMatchHighlightEffectLabel(
  preference: MatchHighlightEffectPreference,
  liveDiffEffectMode?: LiveDiffEffectMode,
): string {
  if (preference === 'inherit') {
    return liveDiffEffectMode && isLiveDiffEffectMode(liveDiffEffectMode)
      ? `Seguir Auto-Refresh (${getLiveDiffEffectLabel(liveDiffEffectMode)})`
      : 'Seguir o mesmo efeito do Auto-Refresh';
  }
  return getLiveDiffEffectLabel(preference);
}

export function getNextMatchHighlightEffectMode(
  currentPreference: MatchHighlightEffectPreference,
  liveDiffEffectMode: LiveDiffEffectMode,
): LiveDiffEffectMode {
  const effective = resolveMatchHighlightEffectMode(currentPreference, liveDiffEffectMode);
  return getNextLiveDiffEffectMode(effective);
}
