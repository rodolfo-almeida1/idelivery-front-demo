'use client'

import Image from 'next/image'
import { createContext, useContext } from 'react'
import { Pizza } from 'lucide-react'
import { cn } from '@/lib/utils'

type PublicMenuBrendiTheme = {
  isDark: boolean
  /** Fundo único da coluna de cardápio (evita faixas entre seções). */
  surfaceClass: string
  borderSubtleClass: string
}

const PublicMenuBrendiThemeContext = createContext<PublicMenuBrendiTheme>({
  isDark: false,
  surfaceClass: 'bg-white',
  borderSubtleClass: 'border-[#ebebeb]',
})

export function PublicMenuBrendiThemeProvider({
  isDark,
  children,
}: {
  isDark: boolean
  children: React.ReactNode
}) {
  const value: PublicMenuBrendiTheme = {
    isDark,
    surfaceClass: isDark ? 'bg-gray-900' : 'bg-white',
    borderSubtleClass: isDark ? 'border-gray-800/70' : 'border-[#ebebeb]',
  }
  return (
    <PublicMenuBrendiThemeContext.Provider value={value}>
      {children}
    </PublicMenuBrendiThemeContext.Provider>
  )
}

/** Coluna central do cardápio — um único fundo contínuo (sem faixas entre categorias). */
export function PublicMenuBrendiMenuSurface({
  children,
  className,
  as: Component = 'div',
}: {
  children: React.ReactNode
  className?: string
  as?: 'main' | 'div'
}) {
  const { surfaceClass } = usePublicMenuBrendiTheme()
  const Tag = Component === 'main' ? 'main' : 'div'
  return <Tag className={cn(surfaceClass, className)}>{children}</Tag>
}

/** Seção de categoria — separador sutil opcional no topo. */
export function PublicMenuBrendiSection({
  children,
  className,
  id,
  showDivider = false,
}: {
  children: React.ReactNode
  className?: string
  id?: string
  showDivider?: boolean
}) {
  const { borderSubtleClass } = usePublicMenuBrendiTheme()
  return (
    <section
      id={id}
      className={cn(
        'scroll-mt-24 sm:scroll-mt-28',
        showDivider && cn('border-t', borderSubtleClass),
        className
      )}
    >
      {children}
    </section>
  )
}

function usePublicMenuBrendiTheme() {
  return useContext(PublicMenuBrendiThemeContext)
}

type Props = {
  title: string
  /** Linhas cinza abaixo do título (estilo Brendi: uma linha cada) */
  detailLines?: string[]
  /** Fallback: texto único ou "a · b" separado automaticamente */
  subtitle?: string | null
  priceLabel: string
  prefixFrom?: boolean
  imageUrl?: string | null
  disabled?: boolean
  onClick: () => void
}

function parseDetailLines(subtitle?: string | null, detailLines?: string[]): string[] {
  if (detailLines?.length) return detailLines.filter(Boolean)
  if (!subtitle?.trim()) return []
  if (subtitle.includes('·')) {
    return subtitle.split('·').map((s) => s.trim()).filter(Boolean)
  }
  return [subtitle.trim()]
}

/** Padding lateral padrão do conteúdo (igual Brendi ~16–20px) */
export const PUBLIC_MENU_BRENDI_GUTTER = 'px-5 sm:px-6'

/** Tags usadas só para promoção — não viram filtro TUDO/PROMOÇÃO no cardápio. */
export function isPromoMenuTag(tag: string): boolean {
  const t = tag.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  return /^(promocao|promo|oferta|ofertas|desconto)$/.test(t)
}

/** Lista de produtos (sem card único) — estilo Brendi */
export function PublicMenuBrendiProductList({ children }: { children: React.ReactNode }) {
  return <div>{children}</div>
}

/** Linha de item do cardápio público (estilo Brendi). */
export function PublicMenuBrendiRow({
  title,
  detailLines,
  subtitle,
  priceLabel,
  prefixFrom = true,
  imageUrl,
  disabled,
  onClick,
}: Props) {
  const { isDark, borderSubtleClass } = usePublicMenuBrendiTheme()
  const lines = parseDetailLines(subtitle, detailLines)

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-4 border-b text-left transition-colors',
        PUBLIC_MENU_BRENDI_GUTTER,
        'py-6',
        borderSubtleClass,
        isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-[#fafafa]',
        'last:border-b-0 disabled:opacity-60',
        disabled ? '' : 'cursor-pointer'
      )}
    >
      <div className="flex min-h-[76px] min-w-0 flex-1 flex-col">
        <h3
          className={cn(
            'text-[15px] font-semibold leading-[1.25]',
            isDark ? 'text-white' : 'text-[#1a1a1a]'
          )}
        >
          {title}
        </h3>

        {lines.length > 0 ? (
          <div className="mt-1 space-y-0.5">
            {lines.map((line) => (
              <p
                key={line}
                className={cn(
                  'text-[13px] font-normal leading-[1.35]',
                  isDark ? 'text-gray-400' : 'text-[#8b8b8b]'
                )}
              >
                {line}
              </p>
            ))}
          </div>
        ) : null}

        {priceLabel.trim() ? (
          <p
            className={cn(
              'mt-auto pt-5 text-[13px] font-semibold leading-snug',
              isDark ? 'text-white' : 'text-[#1a1a1a]'
            )}
          >
            {prefixFrom ? (
              <>
                <span className={cn('font-normal', isDark ? 'text-white' : 'text-[#1a1a1a]')}>
                  A partir de{' '}
                </span>
                {priceLabel}
              </>
            ) : (
              priceLabel
            )}
          </p>
        ) : null}
      </div>

      <div
        className={cn(
          'flex h-[76px] w-[76px] shrink-0 items-center justify-center overflow-hidden rounded-lg',
          isDark ? 'bg-gray-800' : 'bg-[#f3f3f3]'
        )}
      >
        {imageUrl ? (
          <Image src={imageUrl} alt="" width={76} height={76} className="h-full w-full object-cover" />
        ) : (
          <Pizza
            className={cn('h-9 w-9', isDark ? 'text-gray-600' : 'text-[#d4d4d4]')}
            strokeWidth={1.15}
          />
        )}
      </div>
    </button>
  )
}

export function PublicMenuBrendiCategoryTitle({ name }: { name: string }) {
  const { isDark } = usePublicMenuBrendiTheme()
  return (
    <h2
      className={cn(
        'pb-6 pt-10 text-center text-[17px] font-bold leading-tight',
        PUBLIC_MENU_BRENDI_GUTTER,
        isDark ? 'text-white' : 'text-[#1a1a1a]'
      )}
    >
      {name}
    </h2>
  )
}

type PromoCardProps = {
  title: string
  subtitle?: string | null
  priceLabel: string
  comparePriceLabel?: string | null
  imageUrl?: string | null
  disabled?: boolean
  onClick: () => void
}

/** Carrossel horizontal de promoções (arrasta para o lado). */
export function PublicMenuBrendiPromoCarousel({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={cn(
        'overflow-x-auto overscroll-x-contain scroll-smooth scrollbar-hide snap-x snap-mandatory'
      )}
    >
      <div className={cn('flex w-max gap-3 pb-4 pt-1', PUBLIC_MENU_BRENDI_GUTTER)}>{children}</div>
    </div>
  )
}

/** Card compacto para o carrossel de promoções. */
export function PublicMenuBrendiPromoCard({
  title,
  subtitle,
  priceLabel,
  comparePriceLabel,
  imageUrl,
  disabled,
  onClick,
}: PromoCardProps) {
  const { isDark } = usePublicMenuBrendiTheme()

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex w-[min(82vw,280px)] shrink-0 snap-start items-center gap-3 rounded-xl border p-3 text-left transition-colors',
        isDark
          ? 'border-gray-700 bg-gray-800/80 hover:bg-gray-800'
          : 'border-[#ebebeb] bg-white hover:bg-[#fafafa]',
        'disabled:opacity-60'
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <h3
          className={cn(
            'line-clamp-2 text-[15px] font-semibold leading-snug',
            isDark ? 'text-white' : 'text-[#1a1a1a]'
          )}
        >
          {title}
        </h3>
        {subtitle?.trim() ? (
          <p
            className={cn(
              'mt-1 line-clamp-2 text-[12px] leading-snug',
              isDark ? 'text-gray-400' : 'text-[#8b8b8b]'
            )}
          >
            {subtitle}
          </p>
        ) : null}
        {priceLabel.trim() || comparePriceLabel ? (
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            {comparePriceLabel ? (
              <span
                className={cn(
                  'text-[12px] line-through',
                  isDark ? 'text-gray-500' : 'text-[#9ca3af]'
                )}
              >
                {comparePriceLabel}
              </span>
            ) : null}
            {priceLabel.trim() ? (
              <span
                className={cn(
                  'text-[14px] font-bold tabular-nums',
                  isDark ? 'text-white' : 'text-[#1a1a1a]'
                )}
              >
                {priceLabel}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      <div
        className={cn(
          'flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-lg',
          isDark ? 'bg-gray-700' : 'bg-[#f3f3f3]'
        )}
      >
        {imageUrl ? (
          <Image src={imageUrl} alt="" width={72} height={72} className="h-full w-full object-cover" />
        ) : (
          <Pizza
            className={cn('h-8 w-8', isDark ? 'text-gray-600' : 'text-[#d4d4d4]')}
            strokeWidth={1.15}
          />
        )}
      </div>
    </button>
  )
}
