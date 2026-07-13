'use client'

import React, { useState } from 'react'

interface LogoProps {
  className?: string
  variant?: 'full' | 'icon' | 'text'
  /** `hero`: login / destaque — maior e com limite de largura */
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | 'hero'
  showText?: boolean
  onDarkBackground?: boolean
}

const sizeClasses = {
  sm: 'h-8',
  md: 'h-10',
  lg: 'h-14',
  xl: 'h-20',
  '2xl': 'h-28',
  '3xl': 'h-36',
  hero: 'h-32 sm:h-40 md:h-48 w-auto max-w-[min(100%,480px)]',
}
const iconSizeClasses = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-14 w-14',
  xl: 'h-20 w-20',
  '2xl': 'h-28 w-28',
  '3xl': 'h-36 w-36',
  hero: 'h-32 w-32 sm:h-40 sm:w-40 md:h-44 md:w-44',
}
const textSizeClasses = {
  sm: 'text-lg',
  md: 'text-xl',
  lg: 'text-2xl',
  xl: 'text-4xl',
  '2xl': 'text-5xl',
  '3xl': 'text-6xl',
  hero: 'text-6xl',
}

/**
 * Logo clara (texto escuro): ideal para fundo claro.
 * Logo escura (texto branco): ideal para fundo escuro.
 * O ícone (favicon azul) é usado para variant="icon".
 */
const LOGO_DARK_BG = '/logo-dark.png'   // texto branco → fundo escuro
const LOGO_LIGHT_BG = '/logo-light.png' // texto escuro → fundo claro
const LOGO_ICON_SRC = '/favicon-icon.png'

/** Altura máxima em px se o Tailwind não carregar (evita SVG gigante no painel). */
const FULL_LOGO_MAX_HEIGHT_PX: Record<NonNullable<LogoProps['size']>, number> = {
  sm: 32,
  md: 40,
  lg: 56,
  xl: 80,
  '2xl': 112,
  '3xl': 144,
  hero: 192,
}

function LogoFallback({ className, textClass, textSize }: { className?: string; textClass: string; textSize: string }) {
  return <span className={`font-bold ${textClass} ${textSize} ${className || ''}`}>iDelivery</span>
}

export function Logo({
  className = '',
  variant = 'full',
  size = 'md',
  showText: _showText = false,
  onDarkBackground = false,
}: LogoProps) {
  const [imgError, setImgError] = useState(false)
  const sizeClass = sizeClasses[size] ?? sizeClasses.md
  const iconSizeClass = iconSizeClasses[size] ?? iconSizeClasses.md
  const textSize = textSizeClasses[size] ?? textSizeClasses.md
  const textClass = onDarkBackground ? 'text-white' : 'text-blue-600 dark:text-white'

  if (variant === 'text') {
    return (
      <div className={`flex items-center ${className}`}>
        <LogoFallback textClass={textClass} textSize={textSize} />
      </div>
    )
  }

  if (variant === 'icon') {
    if (imgError) return <LogoFallback className={className} textClass={textClass} textSize={textSize} />
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={LOGO_ICON_SRC}
        alt="iDelivery"
        className={`${iconSizeClass} object-contain ${className}`}
        onError={() => setImgError(true)}
      />
    )
  }

  // variant === 'full'
  // Usa PNG claro ou escuro conforme o contexto.
  // Para suporte a modo escuro automático via CSS, renderizamos as duas imagens
  // e alternamos com dark: — assim funciona mesmo sem a prop onDarkBackground.
  const maxH = FULL_LOGO_MAX_HEIGHT_PX[size] ?? FULL_LOGO_MAX_HEIGHT_PX.md
  if (imgError) return <LogoFallback className={className} textClass={textClass} textSize={textSize} />

  if (onDarkBackground) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={LOGO_DARK_BG}
        alt="iDelivery"
        className={`${sizeClass} block w-auto max-w-full object-contain ${className}`}
        style={{ maxHeight: maxH, height: 'auto' }}
        onError={() => setImgError(true)}
      />
    )
  }

  // Modo automático: imagem escura para fundo claro, branca para fundo escuro (dark mode)
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={LOGO_LIGHT_BG}
        alt="iDelivery"
        className={`${sizeClass} block w-auto max-w-full object-contain dark:hidden ${className}`}
        style={{ maxHeight: maxH, height: 'auto' }}
        onError={() => setImgError(true)}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={LOGO_DARK_BG}
        alt="iDelivery"
        className={`${sizeClass} hidden w-auto max-w-full object-contain dark:block ${className}`}
        style={{ maxHeight: maxH, height: 'auto' }}
        onError={() => setImgError(true)}
      />
    </>
  )
}
