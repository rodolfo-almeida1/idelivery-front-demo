'use client'

import { useId, type CSSProperties } from 'react'

/**
 * Logomarca vetorial iDelivery — sacola + wordmark (SVG nativo = transparência real).
 */
export function IdeliveryLogoMark({
  className = '',
  style,
}: {
  className?: string
  style?: CSSProperties
}) {
  const uid = useId().replace(/:/g, '')
  const bagGrad = `idl-bag-${uid}`
  const handleGrad = `idl-handle-${uid}`

  /* viewBox ajustado ao desenho real (sem faixa vazia à esquerda) para centralizar no layout */
  return (
    <svg
      className={className}
      style={style}
      viewBox="0 0 142 48"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="iDelivery"
    >
      <defs>
        <linearGradient id={bagGrad} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="40%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#1e3a8a" />
        </linearGradient>
        <linearGradient id={handleGrad} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#93c5fd" />
        </linearGradient>
      </defs>

      <g transform="translate(0 1)">
        <ellipse cx="17" cy="14" rx="11" ry="7.5" fill={`url(#${bagGrad})`} />
        <rect x="6" y="16" width="22" height="26" rx="4" fill={`url(#${bagGrad})`} />
        <path
          d="M10 17.5 V13 Q10 6.5 17 6.5 Q24 6.5 24 13 V17.5"
          fill="none"
          stroke={`url(#${handleGrad})`}
          strokeWidth="2.15"
          strokeLinecap="round"
        />
      </g>

      <text
        x="32"
        y="33"
        fill="currentColor"
        className="select-none font-bold tracking-tight"
        style={{
          fontFamily:
            'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
          fontSize: '22px',
          letterSpacing: '-0.04em',
        }}
      >
        iDelivery
      </text>
    </svg>
  )
}
