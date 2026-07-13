'use client'

import Image from 'next/image'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronRight, Menu, Search, Share2, ShoppingCart, User, X } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import { cn } from '@/lib/utils'

type CategoryTab = {
  id: string
  name: string
  count: number
}

type ScrollPhase = 'hero' | 'search' | 'nav'

type Props = {
  tenant: {
    name: string
    logo?: string | null
    locationLabel?: string | null
    menuHeaderShowStoreName?: boolean | null
    menuHeaderBackgroundImage?: string | null
    menuHeaderBackgroundImageMobile?: string | null
    minOrderValue?: number | null
    loyaltyProgram?: { pointsPerReal: number } | null
  }
  isDark: boolean
  primaryColor: string
  estimatedDeliveryTime: string | null
  estimatedPickupTime: string | null
  isClosed: boolean
  operatingStatus?: {
    nextOpenTime?: string
    closeTime?: string
    message?: string
  } | null
  itemCount: number
  searchOpen: boolean
  onToggleSearch: () => void
  searchTerm: string
  onSearchTermChange: (value: string) => void
  searchInputRef: React.RefObject<HTMLInputElement>
  searchNormalized: string
  categoryTabs: CategoryTab[]
  showOffersTab: boolean
  offersCount: number
  activeMenuSection: string
  onScrollToSection: (elementId: string, activeId: string) => void
  onOffersClick: () => void
  onShare: () => void
  onOpenCart: () => void
  onLoginClick: () => void
  popularQuickLinks?: { id: string; label: string }[]
  searchQuickCategories?: CategoryTab[]
  onSearchPickProduct?: (productId: string) => void
  searchResultProducts?: { id: string; name: string; unavailable?: boolean }[]
}

/** Quando o hero sai do topo, mostra busca; após ~160px a mais, mostra abas + hambúrguer */
const NAV_SCROLL_AFTER_HERO_PX = 160

export function PublicMenuBrendiHeader({
  tenant,
  isDark,
  primaryColor,
  estimatedDeliveryTime,
  estimatedPickupTime,
  isClosed,
  operatingStatus,
  itemCount,
  searchOpen,
  onToggleSearch,
  searchTerm,
  onSearchTermChange,
  searchInputRef,
  searchNormalized,
  categoryTabs,
  showOffersTab,
  offersCount,
  activeMenuSection,
  onScrollToSection,
  onOffersClick,
  onShare,
  onOpenCart,
  onLoginClick,
  popularQuickLinks = [],
  searchQuickCategories = [],
  searchResultProducts = [],
  onSearchPickProduct,
}: Props) {
  const heroRef = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<ScrollPhase>('hero')
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false)

  const hasBanner = Boolean(tenant.menuHeaderBackgroundImage || tenant.menuHeaderBackgroundImageMobile)
  const showName = tenant.menuHeaderShowStoreName !== false
  const pointsPerReal = tenant.loyaltyProgram?.pointsPerReal ?? 0
  const showLoyalty = pointsPerReal > 0

  const minOrderLabel =
    tenant.minOrderValue != null && tenant.minOrderValue > 0
      ? formatCurrency(tenant.minOrderValue)
      : null

  const deliveryLabel = estimatedDeliveryTime
    ? (/\d/.test(estimatedDeliveryTime) && !/min/i.test(estimatedDeliveryTime)
        ? `${estimatedDeliveryTime.trim()} min`
        : estimatedDeliveryTime.trim())
    : '—'

  const pickupLabel = estimatedPickupTime
    ? (/\d/.test(estimatedPickupTime) && !/min/i.test(estimatedPickupTime)
        ? `${estimatedPickupTime.trim()} min`
        : estimatedPickupTime.trim())
    : null

  const statusHint = isClosed
    ? operatingStatus?.nextOpenTime
      ? `Reabre ${operatingStatus.nextOpenTime}`
      : 'Fechado agora'
    : operatingStatus?.closeTime
      ? `Aberto até ${operatingStatus.closeTime}`
      : null

  const updatePhaseFromScroll = useCallback(() => {
    const heroBottom = heroRef.current?.getBoundingClientRect().bottom ?? 999
    if (heroBottom > 4) {
      setPhase('hero')
      return
    }
    const heroH = heroRef.current?.offsetHeight ?? 280
    const scrolledPastHero = window.scrollY - (heroH - heroBottom)
    if (scrolledPastHero >= NAV_SCROLL_AFTER_HERO_PX) {
      setPhase('nav')
      return
    }
    setPhase('search')
  }, [])

  useEffect(() => {
    updatePhaseFromScroll()
    window.addEventListener('scroll', updatePhaseFromScroll, { passive: true })
    window.addEventListener('resize', updatePhaseFromScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', updatePhaseFromScroll)
      window.removeEventListener('resize', updatePhaseFromScroll)
    }
  }, [updatePhaseFromScroll])

  useEffect(() => {
    if (searchOpen && phase === 'hero') {
      setPhase('search')
    }
  }, [searchOpen, phase])

  const revealStickySearch = useCallback(() => {
    const heroH = heroRef.current?.offsetHeight ?? 280
    window.scrollTo({ top: heroH - 48, behavior: 'smooth' })
    setPhase('search')
    setTimeout(() => searchInputRef.current?.focus(), 280)
  }, [searchInputRef])

  const handleHeroSearchClick = useCallback(() => {
    if (phase === 'hero') {
      revealStickySearch()
      return
    }
    onToggleSearch()
    searchInputRef.current?.focus()
  }, [phase, revealStickySearch, onToggleSearch, searchInputRef])

  const stickyVisible = phase !== 'hero'
  const showCategoryBar = phase === 'nav'

  const pickCategory = (elementId: string, activeId: string) => {
    setCategoryMenuOpen(false)
    onScrollToSection(elementId, activeId)
  }

  const allNavItems: { id: string; label: string; elementId: string }[] = [
    ...(showOffersTab
      ? [{ id: 'menu-offers-promotions', label: 'Promoções', elementId: 'menu-offers-promotions' }]
      : []),
    ...categoryTabs.map((t) => ({
      id: t.id,
      label: t.name,
      elementId: `category-${t.id}`,
    })),
  ]

  return (
    <>
      {/* —— Hero (rola com a página) —— */}
      <div ref={heroRef} className={cn('relative', isDark ? 'bg-[#0f172a]' : 'bg-white')}>
        <div
          className={cn(
            'relative overflow-hidden',
            hasBanner ? 'h-[148px] sm:h-[168px]' : 'min-h-[52px]'
          )}
        >
          {hasBanner && (
            <>
              {(tenant.menuHeaderBackgroundImageMobile || tenant.menuHeaderBackgroundImage) && (
                <Image
                  src={tenant.menuHeaderBackgroundImageMobile || tenant.menuHeaderBackgroundImage!}
                  alt=""
                  fill
                  className="object-cover sm:hidden"
                  priority
                  sizes="100vw"
                />
              )}
              {tenant.menuHeaderBackgroundImage && (
                <Image
                  src={tenant.menuHeaderBackgroundImage}
                  alt=""
                  fill
                  className="hidden object-cover sm:block"
                  priority
                  sizes="100vw"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/20 to-black/50" />
            </>
          )}

          <div
            className={cn(
              'absolute right-4 top-3 z-10 flex items-center gap-2.5',
              !hasBanner && 'relative right-auto top-auto justify-end px-4 pt-3'
            )}
          >
            <button
              type="button"
              onClick={handleHeroSearchClick}
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-full',
                hasBanner
                  ? 'bg-black/25 text-white backdrop-blur-sm'
                  : isDark
                    ? 'text-gray-200'
                    : 'text-[#4b5563]'
              )}
              aria-label="Buscar"
            >
              <Search className="h-[22px] w-[22px]" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={onLoginClick}
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-full',
                hasBanner
                  ? 'bg-black/25 text-white backdrop-blur-sm'
                  : isDark
                    ? 'text-gray-200'
                    : 'text-[#4b5563]'
              )}
              aria-label="Entrar"
            >
              <User className="h-[22px] w-[22px]" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={onShare}
              className={cn(
                'hidden h-9 w-9 items-center justify-center rounded-full border sm:flex',
                isDark
                  ? 'border-gray-600 bg-gray-800 text-gray-200'
                  : 'border-gray-200 bg-white text-gray-600'
              )}
              aria-label="Compartilhar"
            >
              <Share2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenCart}
              className="relative hidden h-9 w-9 items-center justify-center rounded-full sm:flex"
              style={{ backgroundColor: primaryColor, color: '#fff' }}
              aria-label="Carrinho"
            >
              <ShoppingCart className="h-4 w-4" />
              {itemCount > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[9px] font-bold text-white">
                  {Math.min(itemCount, 9)}
                </span>
              ) : null}
            </button>
          </div>
        </div>

        <div className="mx-auto w-full max-w-2xl px-4">
          <div
            className={cn(
              'relative rounded-xl border shadow-[0_2px_12px_rgba(0,0,0,0.08)]',
              hasBanner ? '-mt-10 mb-0' : 'mt-0',
              isDark
                ? 'border-gray-700 bg-gray-800 shadow-[0_2px_12px_rgba(0,0,0,0.35)]'
                : 'border-[#ebebeb] bg-white'
            )}
          >
            <button
              type="button"
              onClick={onLoginClick}
              className="flex w-full items-center gap-3 p-4 text-left"
            >
              {tenant.logo ? (
                <div
                  className={cn(
                    'relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border',
                    isDark ? 'border-gray-600' : 'border-[#eee]'
                  )}
                >
                  <Image src={tenant.logo} alt="" fill className="object-cover" sizes="48px" />
                </div>
              ) : (
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-lg font-bold text-white"
                  style={{ backgroundColor: primaryColor }}
                >
                  {tenant.name.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                {statusHint ? (
                  <p
                    className={cn(
                      'text-[13px] font-semibold leading-tight',
                      isClosed ? 'text-amber-600' : 'text-emerald-600'
                    )}
                  >
                    {statusHint}
                  </p>
                ) : null}
                {showName ? (
                  <p
                    className={cn(
                      'mt-0.5 text-[15px] font-semibold leading-tight',
                      isDark ? 'text-white' : 'text-[#1a1a1a]'
                    )}
                  >
                    {tenant.name}
                  </p>
                ) : null}
                {tenant.locationLabel ? (
                  <p
                    className={cn(
                      'mt-0.5 text-[13px]',
                      isDark ? 'text-gray-400' : 'text-[#8b8b8b]'
                    )}
                  >
                    {tenant.locationLabel}
                  </p>
                ) : null}
              </div>
              <ChevronRight
                className={cn('h-4 w-4 shrink-0', isDark ? 'text-gray-500' : 'text-[#c4c4c4]')}
              />
            </button>

            <div
              className={cn(
                'grid border-t text-center',
                showLoyalty ? 'grid-cols-3' : 'grid-cols-2',
                isDark ? 'border-gray-700' : 'border-[#eeeeee]'
              )}
            >
              {showLoyalty ? (
                <div
                  className={cn(
                    'flex flex-col justify-center px-2 py-2.5',
                    isDark ? 'border-r border-gray-700' : 'border-r border-[#eeeeee]'
                  )}
                >
                  <p className="text-[11px] font-medium text-emerald-600">
                    R$1 = {pointsPerReal} {pointsPerReal === 1 ? 'ponto' : 'pontos'}
                  </p>
                </div>
              ) : null}
              <div
                className={cn(
                  'flex flex-col justify-center px-2 py-2.5',
                  showLoyalty || pickupLabel
                    ? isDark
                      ? 'border-r border-gray-700'
                      : 'border-r border-[#eeeeee]'
                    : ''
                )}
              >
                <p className={cn('text-[11px]', isDark ? 'text-gray-400' : 'text-[#8b8b8b]')}>
                  Entrega
                </p>
                <p
                  className={cn(
                    'mt-0.5 text-[12px] font-semibold',
                    isDark ? 'text-white' : 'text-[#1a1a1a]'
                  )}
                >
                  {deliveryLabel}
                </p>
              </div>
              {pickupLabel ? (
                <div
                  className={cn(
                    'flex flex-col justify-center px-2 py-2.5',
                    showLoyalty
                      ? isDark
                        ? 'border-r border-gray-700'
                        : 'border-r border-[#eeeeee]'
                      : ''
                  )}
                >
                  <p className={cn('text-[11px]', isDark ? 'text-gray-400' : 'text-[#8b8b8b]')}>
                    Retirada
                  </p>
                  <p
                    className={cn(
                      'mt-0.5 text-[12px] font-semibold',
                      isDark ? 'text-white' : 'text-[#1a1a1a]'
                    )}
                  >
                    {pickupLabel}
                  </p>
                </div>
              ) : null}
              <div className="flex flex-col justify-center px-2 py-2.5">
                <p className={cn('text-[11px]', isDark ? 'text-gray-400' : 'text-[#8b8b8b]')}>
                  {minOrderLabel ? 'Pedido mínimo' : 'Sem pedido'}
                </p>
                <p
                  className={cn(
                    'mt-0.5 text-[12px] font-semibold',
                    isDark ? 'text-white' : 'text-[#1a1a1a]'
                  )}
                >
                  {minOrderLabel ?? 'mínimo'}
                </p>
              </div>
            </div>
          </div>

          {showLoyalty ? (
            <div className="flex items-center justify-end py-3">
              <button
                type="button"
                onClick={onLoginClick}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
                  isDark
                    ? 'border-blue-800 bg-blue-950/60 text-blue-300'
                    : 'border-[#93c5fd] bg-[#eff6ff] text-[#2563eb]'
                )}
              >
                🎁 Aproveite benefícios!
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* —— Barra fixa: busca → depois categorias (Brendi mobile) —— */}
      <div
        className={cn(
          'fixed inset-x-0 top-0 z-50 flex justify-center transition-[transform,opacity] duration-200 ease-out',
          stickyVisible
            ? 'translate-y-0 opacity-100 pointer-events-none'
            : '-translate-y-full opacity-0 pointer-events-none'
        )}
      >
        <div
          data-menu-sticky-header
          className={cn(
            'pointer-events-auto w-full max-w-2xl border-b shadow-[0_1px_4px_rgba(0,0,0,0.06)]',
            isDark
              ? 'border-gray-800 bg-gray-900 shadow-[0_1px_4px_rgba(0,0,0,0.25)]'
              : 'border-[#ebebeb] bg-white'
          )}
        >
          <div className="px-4 py-2.5">
            <div
              className={cn(
                'flex items-center gap-2 rounded-lg border px-3 py-2.5',
                isDark ? 'border-gray-700 bg-gray-800' : 'border-[#e5e5e5] bg-[#fafafa]'
              )}
            >
              <Search className="h-4 w-4 shrink-0 text-[#9ca3af]" strokeWidth={2} />
              <input
                ref={searchInputRef}
                type="search"
                value={searchTerm}
                onChange={(e) => onSearchTermChange(e.target.value)}
                placeholder="Buscar na loja"
                className={cn(
                  'min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-[#9ca3af]',
                  isDark && 'text-white'
                )}
              />
              {searchTerm ? (
                <button
                  type="button"
                  onClick={() => onSearchTermChange('')}
                  aria-label="Limpar busca"
                >
                  <X className="h-4 w-4 text-[#9ca3af]" />
                </button>
              ) : null}
            </div>

            {searchNormalized && searchResultProducts.length > 0 && (
              <div className="mt-2 flex gap-2 overflow-x-auto pb-0.5 scrollbar-hide">
                {searchResultProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={p.unavailable}
                    onClick={() => onSearchPickProduct?.(p.id)}
                    className={cn(
                      'shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium disabled:opacity-50',
                      isDark
                        ? 'border-gray-600 text-gray-300'
                        : 'border-gray-200 text-gray-600'
                    )}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}
            {!searchNormalized &&
              (popularQuickLinks.length > 0 || searchQuickCategories.length > 0) && (
                <div className="mt-2 flex gap-2 overflow-x-auto pb-0.5 scrollbar-hide">
                  {popularQuickLinks.map((link) => (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() => onScrollToSection(link.id, link.id)}
                      className={cn(
                        'shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium',
                        isDark
                          ? 'border-gray-600 text-gray-300'
                          : 'border-gray-200 text-gray-600'
                      )}
                    >
                      {link.label}
                    </button>
                  ))}
                  {searchQuickCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => onScrollToSection(`category-${cat.id}`, cat.id)}
                      className={cn(
                        'shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium',
                        isDark
                          ? 'border-gray-600 text-gray-300'
                          : 'border-gray-200 text-gray-600'
                      )}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              )}
          </div>

          <nav
            className={cn(
              'flex items-stretch border-t overflow-hidden transition-[max-height,opacity] duration-200',
              showCategoryBar ? 'max-h-14 opacity-100' : 'max-h-0 opacity-0 border-t-0',
              isDark ? 'border-gray-800' : 'border-[#ebebeb]'
            )}
            aria-hidden={!showCategoryBar}
          >
            <button
              type="button"
              onClick={() => setCategoryMenuOpen(true)}
              className={cn(
                'flex shrink-0 items-center justify-center border-r px-4 py-3',
                isDark ? 'border-gray-700 text-gray-200' : 'border-[#ebebeb] text-[#1a1a1a]'
              )}
              aria-label="Menu de categorias"
            >
              <Menu className="h-5 w-5" strokeWidth={2} />
            </button>

            <div className="flex min-w-0 flex-1 gap-0 overflow-x-auto scrollbar-hide scroll-smooth overscroll-x-contain">
              {showOffersTab && (
                <button
                  type="button"
                  onClick={onOffersClick}
                  className={cn(
                    'relative shrink-0 whitespace-nowrap px-4 py-3 text-[14px] font-semibold transition-colors',
                    activeMenuSection === 'menu-offers-promotions'
                      ? isDark
                        ? 'text-white'
                        : 'text-[#1a1a1a]'
                      : isDark
                        ? 'text-gray-400'
                        : 'text-[#8b8b8b]'
                  )}
                >
                  Ofertas
                  {activeMenuSection === 'menu-offers-promotions' && (
                    <span
                      className={cn(
                        'absolute bottom-0 left-4 right-4 h-[2px] rounded-full',
                        isDark ? 'bg-white' : 'bg-[#1a1a1a]'
                      )}
                    />
                  )}
                </button>
              )}
              {categoryTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => pickCategory(`category-${tab.id}`, tab.id)}
                  className={cn(
                    'relative shrink-0 whitespace-nowrap px-4 py-3 text-[14px] font-semibold transition-colors',
                    activeMenuSection === tab.id
                      ? isDark
                        ? 'text-white'
                        : 'text-[#1a1a1a]'
                      : isDark
                        ? 'text-gray-400'
                        : 'text-[#8b8b8b]'
                  )}
                >
                  {tab.name}
                  {activeMenuSection === tab.id && (
                    <span
                      className={cn(
                        'absolute bottom-0 left-4 right-4 h-[2px] rounded-full',
                        isDark ? 'bg-white' : 'bg-[#1a1a1a]'
                      )}
                    />
                  )}
                </button>
              ))}
            </div>
          </nav>
        </div>
      </div>

      {/* Drawer categorias (hambúrguer) */}
      {categoryMenuOpen ? (
        <div className="fixed inset-0 z-[60]" role="presentation">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="Fechar menu"
            onClick={() => setCategoryMenuOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            className={cn(
              'absolute left-0 top-0 flex h-full w-[min(88vw,300px)] flex-col shadow-xl',
              isDark ? 'bg-gray-900' : 'bg-white'
            )}
          >
            <div
              className={cn(
                'flex items-center justify-between border-b px-4 py-4',
                isDark ? 'border-gray-700' : 'border-[#ebebeb]'
              )}
            >
              <p
                className={cn(
                  'text-[15px] font-semibold',
                  isDark ? 'text-white' : 'text-[#1a1a1a]'
                )}
              >
                Categorias
              </p>
              <button
                type="button"
                onClick={() => setCategoryMenuOpen(false)}
                className={cn(
                  'rounded-full p-1 text-gray-400',
                  isDark ? 'hover:bg-gray-800' : 'hover:bg-gray-100'
                )}
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-2">
              {allNavItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => pickCategory(item.elementId, item.id)}
                  className={cn(
                    'flex w-full px-5 py-3.5 text-left text-[15px] font-medium transition-colors',
                    activeMenuSection === item.id
                      ? isDark
                        ? 'bg-gray-800 text-white'
                        : 'bg-[#f5f5f5] text-[#1a1a1a]'
                      : isDark
                        ? 'text-gray-300 hover:bg-gray-800/60'
                        : 'text-[#4b5563] hover:bg-[#fafafa]'
                  )}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>
        </div>
      ) : null}
    </>
  )
}
