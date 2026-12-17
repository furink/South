export const SPLASH_ENABLED_STORAGE_KEY = 'south.splash.enabled';
export const SPLASH_MAIN_DURATION_MS = 2900;
export const SPLASH_EXIT_DURATION_MS = 650;
export const SPLASH_REDUCED_DURATION_MS = 550;
export const SPLASH_REDUCED_EXIT_MS = 250;
export const SPLASH_VISIBILITY_TIMEOUT_MS = 4000;
export const SPLASH_START_AZIMUTH = 42;
export const SPLASH_TARGET_AZIMUTH = 180;

/**
 * Lê a preferência do usuário para exibição da animação de abertura.
 */
export function readSplashEnabled(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return true;
  return window.localStorage.getItem(SPLASH_ENABLED_STORAGE_KEY) !== 'false';
}

/**
 * Persiste a preferência de exibição da animação de abertura.
 */
export function writeSplashEnabled(enabled: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.setItem(SPLASH_ENABLED_STORAGE_KEY, String(enabled));
}

/**
 * Detecta se o usuário solicitou redução de movimento no sistema operacional.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Indica se a tecla pressionada deve pular a animação de abertura.
 */
export function isSplashSkipKey(key: string): boolean {
  return key === 'Escape' || key === 'Enter' || key === ' ';
}

/**
 * Interpola o azimute da bússola de 042° até travar exatamente em 180° S,
 * simulando o amortecimento sutil de uma agulha magnética.
 */
export function computeAzimuthAngle(progress: number): number {
  if (progress <= 0) return SPLASH_START_AZIMUTH;
  if (progress >= 1) return SPLASH_TARGET_AZIMUTH;

  const eased = 1 - Math.pow(1 - progress, 3);
  const needleDamping = Math.sin(progress * Math.PI * 2.5) * (1 - progress) * 14;
  const raw =
    SPLASH_START_AZIMUTH +
    (SPLASH_TARGET_AZIMUTH - SPLASH_START_AZIMUTH) * eased +
    needleDamping;

  return Math.max(0, Math.min(359, Math.round(raw)));
}

/**
 * Formata o valor azimutal com 3 dígitos e sufixo Sul ao travar em 180°.
 */
export function formatAzimuthLabel(degrees: number): string {
  const normalized = ((Math.round(degrees) % 360) + 360) % 360;
  const padded = String(normalized).padStart(3, '0');
  return normalized === SPLASH_TARGET_AZIMUTH ? `${padded}° S` : `${padded}°`;
}
