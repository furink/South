import { useId } from 'react';

interface SouthLogoProps {
  size?: number;
  className?: string;
}

/**
 * Marca oficial do South (Conceito A: Bússola Sul + Camadas de Banco).
 */
export function SouthLogo({ size = 20, className }: SouthLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bodyGradId = `south-body-${uid}`;
  const southLeftGradId = `south-left-${uid}`;
  const southRightGradId = `south-right-${uid}`;
  const clipId = `south-clip-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bodyGradId} x1="16" y1="6" x2="48" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0047BB" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#4D8EFF" />
        </linearGradient>
        <linearGradient id={southLeftGradId} x1="14" y1="36" x2="32" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#7DF9FF" />
        </linearGradient>
        <linearGradient id={southRightGradId} x1="32" y1="42" x2="50" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
        <clipPath id={clipId}>
          <path d="M32 4C33.4 4 34.5 4.8 35.3 6.1L52.8 30.8C53.6 31.9 53.6 33.3 52.9 34.4L32 60L11.1 34.4C10.4 33.3 10.4 31.9 11.2 30.8L28.7 6.1C29.5 4.8 30.6 4 32 4Z" />
        </clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        {/* Corpo principal em azul royal */}
        <path
          d="M10 4H54V46L32 49L10 46V4Z"
          fill={`url(#${bodyGradId})`}
        />

        {/* Ponta Sul facetada em ciano iluminado */}
        <path d="M10 34L32 45.5V61L10 34Z" fill={`url(#${southLeftGradId})`} />
        <path d="M54 34L32 45.5V61L54 34Z" fill={`url(#${southRightGradId})`} />

        {/* Realce vertical central da ponta Sul */}
        <path d="M31.2 45.5L32 45.1L32.8 45.5L32 60L31.2 45.5Z" fill="#E0F7FF" opacity="0.85" />

        {/* Recortes dos anéis curvos de banco de dados */}
        <path
          d="M10 24.5C17 29.8 24.2 32.3 32 32.3C39.8 32.3 47 29.8 54 24.5"
          stroke="#0B1220"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M10 23.1C17 28.4 24.2 30.9 32 30.9C39.8 30.9 47 28.4 54 23.1"
          stroke="#E2E8F0"
          strokeOpacity="0.65"
          strokeWidth="0.9"
          strokeLinecap="round"
        />

        <path
          d="M10 31.2C17 36.5 24.2 39 32 39C39.8 39 47 36.5 54 31.2"
          stroke="#0B1220"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M10 29.8C17 35.1 24.2 37.6 32 37.6C39.8 37.6 47 35.1 54 29.8"
          stroke="#E2E8F0"
          strokeOpacity="0.65"
          strokeWidth="0.9"
          strokeLinecap="round"
        />

        {/* Arco superior sutil de brilho */}
        <path
          d="M13 17.5C19 22 25.3 24.1 32 24.1C38.7 24.1 45 22 51 17.5"
          stroke="#DBEAFE"
          strokeOpacity="0.55"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
