import { useId } from 'react';

/** Sello de la plataforma (casa + flecha + barras). Decorativo: el nombre va en el texto. */
export default function Logo({ size = 44 }) {
  const id = useId();
  const roof = `${id}-roof`;
  const body = `${id}-body`;
  const bars = `${id}-bars`;
  const arrow = `${id}-arrow`;
  return (
    <svg
      className="logo-mark"
      width={size}
      height={size}
      viewBox="640 545 655 590"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={roof} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#00d9c0" />
          <stop offset="1" stopColor="#1aa7d8" />
        </linearGradient>
        <linearGradient id={body} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f9fe0" />
          <stop offset="1" stopColor="#3b7cf0" />
        </linearGradient>
        <linearGradient id={bars} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbc93e" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
        <linearGradient id={arrow} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#3b82f6" />
          <stop offset="0.5" stopColor="#14b8d4" />
          <stop offset="1" stopColor="#1fb5c8" />
        </linearGradient>
      </defs>
      {/* Cuerpo de la casa */}
      <path
        d="M1262 852 L1182 772 L1180 1100 L1015 1100 M918 1100 L755 1100 L755 800"
        fill="none"
        stroke={`url(#${body})`}
        strokeWidth="48"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Barras */}
      <g fill={`url(#${bars})`}>
        <polygon points="780,1070 780,1000 838,945 838,1070" />
        <polygon points="862,1070 862,885 905,875 987,945 1070,870 1070,1070 1015,1070 1015,985 1000,980 930,980 918,985 918,1070" />
        <polygon points="1095,1070 1095,835 1150,805 1150,1070" />
      </g>
      {/* Techo y chimenea */}
      <path
        d="M675 848 L965 575 L1085 690"
        fill="none"
        stroke={`url(#${roof})`}
        strokeWidth="50"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path d="M765 730 V622 a15 15 0 0 1 15-15 h40 a15 15 0 0 1 15 15 V730 Z" fill={`url(#${roof})`} />
      {/* Flecha de tendencia */}
      <path
        d="M755 990 L907 790 L987 862 L1175 668"
        fill="none"
        stroke={`url(#${arrow})`}
        strokeWidth="42"
        strokeLinejoin="miter"
      />
      <polygon points="1265,585 1135,625 1238,722" fill={`url(#${arrow})`} />
    </svg>
  );
}
