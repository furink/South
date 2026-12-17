import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  computeAzimuthAngle,
  formatAzimuthLabel,
  isSplashSkipKey,
  prefersReducedMotion,
  readSplashEnabled,
  SPLASH_EXIT_DURATION_MS,
  SPLASH_MAIN_DURATION_MS,
  SPLASH_REDUCED_DURATION_MS,
  SPLASH_REDUCED_EXIT_MS,
  SPLASH_TARGET_AZIMUTH,
  SPLASH_VISIBILITY_TIMEOUT_MS,
} from '../../utils/splashUtils';
import styles from './SplashScreen.module.css';

interface SplashScreenProps {
  ready: boolean;
  isDev?: boolean;
  forceShow?: boolean;
  onComplete: () => void;
}

type SplashPhase = 'waiting' | 'animating' | 'exiting';

const ORBIT_CHIPS: ReadonlyArray<{
  label: string;
  x: string;
  y: string;
  r: string;
}> = [
  { label: 'PostgreSQL', x: '-118px', y: '-68px', r: '-6deg' },
  { label: 'MySQL', x: '118px', y: '-64px', r: '5deg' },
  { label: 'MSSQL', x: '126px', y: '22px', r: '-4deg' },
  { label: 'SELECT', x: '-124px', y: '26px', r: '4deg' },
  { label: 'PK', x: '-74px', y: '92px', r: '-5deg' },
  { label: 'SSH', x: '78px', y: '90px', r: '6deg' },
];

const WORDMARK_LETTERS = ['S', 'O', 'U', 'T', 'H'] as const;
const COMPASS_TICKS = Array.from({ length: 36 }, (_, index) => index);

export function SplashScreen({
  ready,
  isDev = false,
  forceShow = false,
  onComplete,
}: SplashScreenProps) {
  const uid = useId().replace(/:/g, '');
  const bodyGradId = `south-splash-body-${uid}`;
  const leftGradId = `south-splash-left-${uid}`;
  const rightGradId = `south-splash-right-${uid}`;
  const clipId = `south-splash-clip-${uid}`;

  const reduced = useMemo(() => prefersReducedMotion(), []);
  const [phase, setPhase] = useState<SplashPhase>('waiting');
  const [minTimeElapsed, setMinTimeElapsed] = useState(false);
  const [azimuth, setAzimuth] = useState(() =>
    reduced ? SPLASH_TARGET_AZIMUTH : computeAzimuthAngle(0),
  );

  const completedRef = useRef(false);
  const phaseRef = useRef<SplashPhase>('waiting');
  phaseRef.current = phase;

  const finishSplash = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  const startExit = useCallback(() => {
    if (phaseRef.current === 'exiting') return;
    setPhase('exiting');
  }, []);

  // Verifica preferência e visibilidade inicial da janela (autostart / bandeja)
  useEffect(() => {
    if (!forceShow && !readSplashEnabled()) {
      finishSplash();
      return;
    }

    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      setPhase('animating');
      return;
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setPhase((prev) => (prev === 'waiting' ? 'animating' : prev));
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    const timeoutId = window.setTimeout(() => {
      if (phaseRef.current === 'waiting') {
        finishSplash();
      }
    }, SPLASH_VISIBILITY_TIMEOUT_MS);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearTimeout(timeoutId);
    };
  }, [forceShow, finishSplash]);

  // Cronômetro da fase principal e rAF único para calibração do azimute
  useEffect(() => {
    if (phase !== 'animating') return;

    const mainDuration = reduced ? SPLASH_REDUCED_DURATION_MS : SPLASH_MAIN_DURATION_MS;
    const minTimerId = window.setTimeout(() => {
      setMinTimeElapsed(true);
    }, mainDuration);

    if (reduced) {
      setAzimuth(SPLASH_TARGET_AZIMUTH);
      return () => window.clearTimeout(minTimerId);
    }

    let rafId = 0;
    const startTime = performance.now();
    const sweepStartMs = 650;
    const sweepDurationMs = 900;

    const step = (now: number) => {
      const elapsed = now - startTime;
      if (elapsed >= sweepStartMs) {
        const progress = Math.min(1, (elapsed - sweepStartMs) / sweepDurationMs);
        setAzimuth(computeAzimuthAngle(progress));
        if (progress >= 1) {
          return;
        }
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      window.clearTimeout(minTimerId);
      window.cancelAnimationFrame(rafId);
    };
  }, [phase, reduced]);

  // Só inicia a saída em íris quando o tempo mínimo acabou e a aplicação está pronta
  useEffect(() => {
    if (phase === 'animating' && minTimeElapsed && ready) {
      startExit();
    }
  }, [phase, minTimeElapsed, ready, startExit]);

  // Desmonta após a conclusão da animação de saída
  useEffect(() => {
    if (phase !== 'exiting') return;
    const exitDuration = reduced ? SPLASH_REDUCED_EXIT_MS : SPLASH_EXIT_DURATION_MS;
    const exitTimerId = window.setTimeout(() => {
      finishSplash();
    }, exitDuration);

    return () => window.clearTimeout(exitTimerId);
  }, [phase, reduced, finishSplash]);

  // Atalhos para pular a animação quando a aplicação já estiver pronta
  useEffect(() => {
    if (phase !== 'animating' || !ready) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isSplashSkipKey(event.key)) {
        event.preventDefault();
        startExit();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase, ready, startExit]);

  const handleContainerClick = () => {
    if (phase === 'animating' && ready) {
      startExit();
    }
  };

  const rootClassName = [
    styles.splash,
    phase !== 'waiting' ? styles.active : '',
    phase === 'exiting' ? styles.exiting : '',
    reduced ? styles.reduced : '',
  ]
    .filter(Boolean)
    .join(' ');

  const isLocked = azimuth === SPLASH_TARGET_AZIMUTH;

  return (
    <div
      className={rootClassName}
      role="status"
      aria-live="polite"
      aria-label="Inicializando South"
      onClick={handleContainerClick}
    >
      <div className={styles.grid} aria-hidden="true" />
      <div className={styles.glow} aria-hidden="true" />

      <div className={styles.stage}>
        <div className={styles.compassStage}>
          <span className={`${styles.cardinal} ${styles.cardinalN}`} aria-hidden="true">
            N
          </span>
          <span className={`${styles.cardinal} ${styles.cardinalE}`} aria-hidden="true">
            E
          </span>
          <span className={`${styles.cardinal} ${styles.cardinalW}`} aria-hidden="true">
            O
          </span>
          <span className={`${styles.cardinal} ${styles.cardinalS}`} aria-hidden="true">
            S
          </span>

          {ORBIT_CHIPS.map((chip, index) => (
            <div key={chip.label} className={styles.chipSlot} aria-hidden="true">
              <span
                className={styles.chip}
                style={
                  {
                    '--i': index,
                    '--x': chip.x,
                    '--y': chip.y,
                    '--r': chip.r,
                  } as CSSProperties
                }
              >
                {chip.label}
              </span>
            </div>
          ))}

          <svg
            className={styles.compassSvg}
            viewBox="0 0 220 220"
            aria-hidden="true"
          >
            <circle className={styles.compassRing} cx="110" cy="110" r="96" />

            {COMPASS_TICKS.map((tick) => {
              const angle = (tick * 10 * Math.PI) / 180;
              const isMajor = tick % 9 === 0;
              const isSouth = tick === 18;
              const rOuter = 96;
              const rInner = isSouth ? 83 : isMajor ? 86 : 90;
              const x1 = 110 + Math.sin(angle) * rInner;
              const y1 = 110 - Math.cos(angle) * rInner;
              const x2 = 110 + Math.sin(angle) * rOuter;
              const y2 = 110 - Math.cos(angle) * rOuter;

              return (
                <line
                  key={tick}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  className={[
                    styles.compassTick,
                    isMajor ? styles.compassTickMajor : '',
                    isSouth ? styles.compassTickSouth : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{ '--m': tick } as CSSProperties}
                />
              );
            })}

            <g className={styles.compassPointerWrap}>
              <circle className={styles.compassPointerDot} cx="206" cy="110" r="4" />
            </g>
          </svg>

          <div className={styles.sonarWave} aria-hidden="true" />

          <div className={styles.emblemStage}>
            <svg
              className={styles.emblemSvg}
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id={bodyGradId}
                  x1="16"
                  y1="6"
                  x2="48"
                  y2="46"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="#0047BB" />
                  <stop offset="55%" stopColor="#2563EB" />
                  <stop offset="100%" stopColor="#4D8EFF" />
                </linearGradient>
                <linearGradient
                  id={leftGradId}
                  x1="14"
                  y1="36"
                  x2="32"
                  y2="60"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="#38BDF8" />
                  <stop offset="100%" stopColor="#7DF9FF" />
                </linearGradient>
                <linearGradient
                  id={rightGradId}
                  x1="32"
                  y1="42"
                  x2="50"
                  y2="58"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="#67E8F9" />
                  <stop offset="100%" stopColor="#22D3EE" />
                </linearGradient>
                <clipPath id={clipId}>
                  <path d="M32 4C33.4 4 34.5 4.8 35.3 6.1L52.8 30.8C53.6 31.9 53.6 33.3 52.9 34.4L32 60L11.1 34.4C10.4 33.3 10.4 31.9 11.2 30.8L28.7 6.1C29.5 4.8 30.6 4 32 4Z" />
                </clipPath>
              </defs>

              <g clipPath={`url(#${clipId})`}>
                <path d="M10 4H54V46L32 49L10 46V4Z" fill={`url(#${bodyGradId})`} />

                <g className={styles.southTip}>
                  <path d="M10 34L32 45.5V61L10 34Z" fill={`url(#${leftGradId})`} />
                  <path d="M54 34L32 45.5V61L54 34Z" fill={`url(#${rightGradId})`} />
                </g>

                <path
                  className={styles.southBeam}
                  d="M31.2 45.5L32 45.1L32.8 45.5L32 60L31.2 45.5Z"
                  fill="#E0F7FF"
                />

                <path
                  className={`${styles.dbRing} ${styles.dbRing1}`}
                  pathLength={100}
                  d="M13 17.5C19 22 25.3 24.1 32 24.1C38.7 24.1 45 22 51 17.5"
                  stroke="#DBEAFE"
                  strokeOpacity="0.65"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />

                <path
                  className={`${styles.dbRing} ${styles.dbRing2}`}
                  pathLength={100}
                  d="M10 24.5C17 29.8 24.2 32.3 32 32.3C39.8 32.3 47 29.8 54 24.5"
                  stroke="#0B1220"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <path
                  className={`${styles.dbRing} ${styles.dbRing2}`}
                  pathLength={100}
                  d="M10 23.1C17 28.4 24.2 30.9 32 30.9C39.8 30.9 47 28.4 54 23.1"
                  stroke="#E2E8F0"
                  strokeOpacity="0.7"
                  strokeWidth="0.95"
                  strokeLinecap="round"
                />

                <path
                  className={`${styles.dbRing} ${styles.dbRing3}`}
                  pathLength={100}
                  d="M10 31.2C17 36.5 24.2 39 32 39C39.8 39 47 36.5 54 31.2"
                  stroke="#0B1220"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <path
                  className={`${styles.dbRing} ${styles.dbRing3}`}
                  pathLength={100}
                  d="M10 29.8C17 35.1 24.2 37.6 32 37.6C39.8 37.6 47 35.1 54 29.8"
                  stroke="#E2E8F0"
                  strokeOpacity="0.7"
                  strokeWidth="0.95"
                  strokeLinecap="round"
                />
              </g>
            </svg>
          </div>
        </div>

        <div className={styles.identityBlock}>
          <div className={styles.wordmark} aria-label="South">
            {WORDMARK_LETTERS.map((letter, index) => (
              <span
                key={`${letter}-${index}`}
                className={styles.letter}
                style={{ '--l': index } as CSSProperties}
              >
                {letter}
              </span>
            ))}
          </div>

          <p className={styles.tagline}>PostgreSQL • MySQL • SQL Server</p>

          <div className={styles.telemetryRow}>
            <span
              className={`${styles.statusDot} ${isLocked ? styles.statusDotLocked : ''}`}
              aria-hidden="true"
            />
            <span className={styles.azimuthValue}>{formatAzimuthLabel(azimuth)}</span>
            <span>• {isLocked && ready ? 'Pronto' : 'Calibrando'}</span>
            {isDev && <span className={styles.devPill}>Dev</span>}
          </div>
        </div>
      </div>

      {!reduced && ready && (
        <span className={styles.skipHint}>Clique ou pressione Esc para entrar</span>
      )}
    </div>
  );
}
