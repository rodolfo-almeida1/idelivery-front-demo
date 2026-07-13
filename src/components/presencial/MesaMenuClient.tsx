'use client'

import { useCallback, useEffect, useState } from 'react'
import Image from 'next/image'
import { Minus, Plus, ShoppingBag, UtensilsCrossed, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  PublicMenuBrendiCategoryTitle,
  PublicMenuBrendiMenuSurface,
  PublicMenuBrendiProductList,
  PublicMenuBrendiRow,
  PublicMenuBrendiSection,
  PublicMenuBrendiThemeProvider,
  PUBLIC_MENU_BRENDI_GUTTER,
} from '@/components/client/PublicMenuBrendiRow'
import {
  formatMenuProductCardPriceLabel,
  getMenuProductCardPrice,
} from '@/lib/menu/menu-product-price-display'
import {
  publicMenuThemePageStyle,
  resolvePublicMenuTheme,
} from '@/lib/menu/public-menu-theme'
import type {
  PublicMenuCatalogCategory,
  PublicMenuCatalogTenant,
} from '@/lib/menu/load-public-menu-catalog'
import { formatCurrency } from '@/lib/utils/format'
import { cn } from '@/lib/utils'
import {
  isMesaQrOrderableProduct,
  mesaQrNeedsCustomizationPicker,
} from '@/lib/presencial/mesa-qr-product'
import { mesaQrHasComplexGroupPricing } from '@/lib/presencial/mesa-qr-item-build'
import {
  MesaQrCustomizeSheet,
  type MesaQrCustomizeResult,
} from '@/components/presencial/MesaQrCustomizeSheet'
import { MesaQrBottomNav, type MesaQrTab } from '@/components/presencial/MesaQrBottomNav'
import {
  MesaQrComandaTab,
  type MesaQrComandaItem,
  type MesaQrComandaState,
} from '@/components/presencial/MesaQrComandaTab'

type CartLine = {
  productId: string
  name: string
  unitPrice: number
  quantity: number
  notes: string
  variantIds?: string[]
  extraIds?: string[]
}

type CatalogProduct = PublicMenuCatalogCategory['products'][number]

type Props = {
  slug: string
  tenant: PublicMenuCatalogTenant
  mesa: { id: string; name: string }
  categories: PublicMenuCatalogCategory[]
  qrExigeMesaAberta?: boolean
  qrPermitePersonalizar?: boolean
}

export function MesaMenuClient({
  slug,
  tenant,
  mesa,
  categories,
  qrExigeMesaAberta = false,
  qrPermitePersonalizar = false,
}: Props) {
  const theme = resolvePublicMenuTheme(tenant)
  const hideZero = Boolean(tenant.menuHideZeroPrices)
  const showImages = tenant.menuShowProductImages !== false

  const [tab, setTab] = useState<MesaQrTab>('menu')
  const [activeCategory, setActiveCategory] = useState(categories[0]?.id ?? '')
  const [comanda, setComanda] = useState<MesaQrComandaState | null>(null)
  const [comandaLoading, setComandaLoading] = useState(false)
  const [cart, setCart] = useState<CartLine[]>([])
  const [cartOpen, setCartOpen] = useState(false)
  const [picker, setPicker] = useState<CatalogProduct | null>(null)
  const [customizeProduct, setCustomizeProduct] = useState<CatalogProduct | null>(null)
  const [customizeCategory, setCustomizeCategory] = useState<PublicMenuCatalogCategory | null>(null)
  const [pickerNotes, setPickerNotes] = useState('')
  const [pickerQty, setPickerQty] = useState(1)
  const [submitting, setSubmitting] = useState(false)
  const [requestingBill, setRequestingBill] = useState(false)

  const loadComanda = useCallback(async () => {
    setComandaLoading(true)
    try {
      const res = await fetch(
        `/api/presencial/mesa-order/comanda?slug=${encodeURIComponent(slug)}&mesaId=${encodeURIComponent(mesa.id)}`,
        { cache: 'no-store' }
      )
      if (!res.ok) return
      const data = await res.json()
      setComanda(data.comanda ?? null)
    } catch {
      /* ignore */
    } finally {
      setComandaLoading(false)
    }
  }, [slug, mesa.id])

  useEffect(() => {
    void loadComanda()
    const poll = () => {
      if (document.visibilityState === 'visible') void loadComanda()
    }
    const id = setInterval(poll, 5_000)
    const onVis = () => {
      if (document.visibilityState === 'visible') void loadComanda()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [loadComanda])

  const cartTotal = cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0)
  const cartCount = cart.reduce((s, i) => s + i.quantity, 0)
  const mesaAguardandoAbertura = qrExigeMesaAberta && !comanda
  const comandaItemCount = comanda?.items.reduce((s, i) => s + i.quantity, 0) ?? 0

  const addLineToCart = (line: Omit<CartLine, 'productId'> & { productId: string }) => {
    setCart((prev) => {
      const key = `${line.productId}:${line.notes}:${(line.variantIds ?? []).join(',')}:${(line.extraIds ?? []).join(',')}`
      const existing = prev.find(
        (l) =>
          `${l.productId}:${l.notes}:${(l.variantIds ?? []).join(',')}:${(l.extraIds ?? []).join(',')}` ===
          key
      )
      if (existing) {
        return prev.map((l) =>
          l === existing ? { ...l, quantity: l.quantity + line.quantity } : l
        )
      }
      return [...prev, line]
    })
  }

  const openPicker = (product: CatalogProduct, category: PublicMenuCatalogCategory) => {
    if (product.isBuildYourOwn || category.pizzaMultiFlavorEnabled) {
      toast.message('Peça ao garçom', {
        description: 'Este item precisa ser montado pela equipe do salão.',
      })
      return
    }
    if (qrPermitePersonalizar && mesaQrNeedsCustomizationPicker(product, category)) {
      const forBuild = {
        id: product.id,
        name: product.name,
        price: product.price,
        variants: product.variants ?? [],
        extras: product.extras ?? [],
      }
      if (mesaQrHasComplexGroupPricing(forBuild)) {
        toast.message('Personalização avançada', {
          description: 'Peça este item ao garçom.',
        })
        return
      }
      setCustomizeProduct(product)
      setCustomizeCategory(category)
      return
    }
    if (!isMesaQrOrderableProduct(product, category, { permitePersonalizar: qrPermitePersonalizar })) {
      toast.message('Item com opções', {
        description: 'Peça ao garçom ou escolha um item sem personalização no cardápio.',
      })
      return
    }
    setPicker(product)
    setPickerNotes('')
    setPickerQty(1)
  }

  const onCustomizeConfirm = (result: MesaQrCustomizeResult) => {
    addLineToCart({
      productId: result.productId,
      name: result.name,
      unitPrice: result.unitPrice,
      quantity: result.quantity,
      notes: result.notes,
      variantIds: result.variantIds,
      extraIds: result.extraIds,
    })
    setCustomizeProduct(null)
    setCustomizeCategory(null)
    setCartOpen(true)
  }

  const addPickerToCart = () => {
    if (!picker) return
    const notes = pickerNotes.trim()
    addLineToCart({
      productId: picker.id,
      name: picker.name,
      unitPrice: picker.price,
      quantity: pickerQty,
      notes,
    })
    setPicker(null)
    setCartOpen(true)
  }

  const submitOrder = async () => {
    if (cart.length === 0) return
    if (mesaAguardandoAbertura) {
      toast.error('Aguarde a equipe abrir sua mesa para enviar o pedido.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/presencial/mesa-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug,
          mesaId: mesa.id,
          items: cart.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            notes: i.notes || null,
            variantIds: i.variantIds?.length ? i.variantIds : undefined,
            extraIds: i.extraIds?.length ? i.extraIds : undefined,
          })),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar pedido')
      setCart([])
      setCartOpen(false)
      await loadComanda()
      setTab('comanda')
      toast.success('Pedido enviado!', {
        description: 'Acompanhe na aba Comanda e peça de novo com um toque.',
      })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao enviar')
    } finally {
      setSubmitting(false)
    }
  }

  const requestBill = async () => {
    if (!comanda?.items.length) {
      toast.error('Faça um pedido antes de solicitar a conta.')
      return
    }
    setRequestingBill(true)
    try {
      const res = await fetch('/api/presencial/mesa-order/request-bill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, mesaId: mesa.id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao pedir conta')
      await loadComanda()
      toast.success(
        data.alreadyRequested ? 'Conta já estava solicitada' : 'Conta solicitada!',
        {
          description: 'A equipe foi avisada e pode trazer o fechamento na mesa.',
        }
      )
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro')
    } finally {
      setRequestingBill(false)
    }
  }

  const reorderItem = (item: MesaQrComandaItem) => {
    addLineToCart({
      productId: item.productId,
      name: item.product.name,
      unitPrice: item.unitPrice,
      quantity: 1,
      notes: item.notes?.trim() ?? '',
    })
    toast.message(`${item.product.name} adicionado`, {
      description: 'Revise o carrinho e envie quando quiser.',
    })
    setCartOpen(true)
  }

  return (
    <PublicMenuBrendiThemeProvider isDark={theme.isDark}>
      <div className="min-h-screen pb-28" style={publicMenuThemePageStyle(theme)}>
        <header
          className="sticky top-0 z-30 border-b backdrop-blur-md"
          style={{
            backgroundColor: theme.isDark ? 'rgba(15,15,15,0.92)' : 'rgba(255,255,255,0.92)',
            borderColor: theme.cardBorder,
          }}
        >
          <div className={cn('flex items-center gap-3 py-3', PUBLIC_MENU_BRENDI_GUTTER)}>
            {tenant.logo ? (
              <Image
                src={tenant.logo}
                alt={tenant.name}
                width={44}
                height={44}
                className="rounded-full object-cover shrink-0"
              />
            ) : (
              <div
                className="h-11 w-11 rounded-full flex items-center justify-center shrink-0 text-white"
                style={{ backgroundColor: theme.accentColor }}
              >
                <UtensilsCrossed className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="font-bold truncate" style={{ color: theme.textPrimary }}>
                {tenant.name}
              </p>
              <p className="text-sm font-medium" style={{ color: theme.accentColor }}>
                {mesa.name}
                {comanda && comanda.total > 0 ? (
                  <span className="tabular-nums"> · {formatCurrency(comanda.total)}</span>
                ) : (
                  ' · Pedido pelo QR'
                )}
              </p>
            </div>
            {cartCount > 0 && tab === 'menu' && (
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="relative h-11 w-11 rounded-full flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: theme.accentColor }}
              >
                <ShoppingBag className="h-5 w-5" />
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold rounded-full h-5 w-5 flex items-center justify-center">
                  {cartCount}
                </span>
              </button>
            )}
          </div>
          {tab === 'menu' ? (
            <div className="overflow-x-auto scrollbar-none border-t" style={{ borderColor: theme.cardBorder }}>
              <div className={cn('flex gap-2 py-2', PUBLIC_MENU_BRENDI_GUTTER)}>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setActiveCategory(cat.id)
                      document.getElementById(`mesa-cat-${cat.id}`)?.scrollIntoView({ behavior: 'smooth' })
                    }}
                    className={cn(
                      'shrink-0 px-3 py-1.5 rounded-full text-sm font-semibold transition-colors',
                      activeCategory === cat.id ? 'text-white' : ''
                    )}
                    style={
                      activeCategory === cat.id
                        ? { backgroundColor: theme.accentColor }
                        : { backgroundColor: theme.surfaceMuted, color: theme.textSecondary }
                    }
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </header>

        {tab === 'comanda' ? (
          <MesaQrComandaTab
            theme={theme}
            mesaName={mesa.name}
            comanda={comanda}
            loading={comandaLoading}
            requestingBill={requestingBill}
            onRefresh={() => void loadComanda()}
            onRequestBill={() => void requestBill()}
            onReorder={reorderItem}
            onGoMenu={() => setTab('menu')}
          />
        ) : (
          <>
            {mesaAguardandoAbertura ? (
              <div className={cn(PUBLIC_MENU_BRENDI_GUTTER, 'max-w-lg mx-auto pb-3 pt-3')}>
                <div
                  className="rounded-2xl border px-4 py-3 text-sm"
                  style={{
                    borderColor: theme.cardBorder,
                    backgroundColor: theme.surfaceMuted,
                    color: theme.textSecondary,
                  }}
                >
                  <p className="font-semibold" style={{ color: theme.textPrimary }}>
                    Mesa aguardando atendimento
                  </p>
                  <p className="mt-1 text-xs leading-relaxed">
                    Peça ao garçom para abrir a {mesa.name}. Depois você poderá pedir pelo QR.
                  </p>
                </div>
              </div>
            ) : null}

            <PublicMenuBrendiMenuSurface as="main" className="max-w-lg mx-auto">
              {categories.map((cat, idx) => (
                <PublicMenuBrendiSection key={cat.id} id={`mesa-cat-${cat.id}`} showDivider={idx > 0}>
                  <PublicMenuBrendiCategoryTitle name={cat.name} />
                  <PublicMenuBrendiProductList>
                    {cat.products.map((product) => {
                      const cardPrice = getMenuProductCardPrice(product, hideZero)
                      const priceLabel = formatMenuProductCardPriceLabel(cardPrice)
                      const orderable = isMesaQrOrderableProduct(product, cat, {
                        permitePersonalizar: qrPermitePersonalizar,
                      })
                      const disabled = product.availabilityUnavailable || !orderable
                      return (
                        <PublicMenuBrendiRow
                          key={product.id}
                          title={product.name}
                          subtitle={product.description}
                          detailLines={
                            !orderable
                              ? [
                                  qrPermitePersonalizar &&
                                  mesaQrNeedsCustomizationPicker(product, cat)
                                    ? 'Toque para escolher opções'
                                    : 'Peça ao garçom para personalizar',
                                ]
                              : undefined
                          }
                          priceLabel={priceLabel ?? ''}
                          prefixFrom={cardPrice.prefixFrom}
                          imageUrl={showImages ? product.image : null}
                          disabled={disabled}
                          onClick={() => openPicker(product, cat)}
                        />
                      )
                    })}
                  </PublicMenuBrendiProductList>
                </PublicMenuBrendiSection>
              ))}
            </PublicMenuBrendiMenuSurface>

            {cartCount > 0 && !cartOpen && (
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="fixed inset-x-4 z-30 flex items-center justify-between gap-3 rounded-2xl px-5 py-3.5 text-white shadow-lg sm:inset-x-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2"
                style={{
                  bottom: 'calc(4.5rem + env(safe-area-inset-bottom))',
                  backgroundColor: theme.accentColor,
                }}
              >
                <span className="font-bold">Enviar pedido ({cartCount})</span>
                <span className="font-bold tabular-nums">{formatCurrency(cartTotal)}</span>
              </button>
            )}
          </>
        )}

        <MesaQrBottomNav
          tab={tab}
          onTabChange={setTab}
          theme={theme}
          comandaTotal={comanda?.total ?? null}
          comandaItemCount={comandaItemCount}
          cartCount={cartCount}
          onOpenCart={() => {
            setTab('menu')
            setCartOpen(true)
          }}
        />

        {customizeProduct && customizeCategory ? (
          <MesaQrCustomizeSheet
            product={customizeProduct}
            category={customizeCategory}
            theme={theme}
            onClose={() => {
              setCustomizeProduct(null)
              setCustomizeCategory(null)
            }}
            onConfirm={onCustomizeConfirm}
          />
        ) : null}

        {picker && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4">
            <div
              className="w-full max-w-lg rounded-2xl p-5 shadow-xl border"
              style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder }}
            >
              <div className="flex justify-between items-start gap-2 mb-3">
                <h3 className="font-bold text-lg" style={{ color: theme.textPrimary }}>
                  {picker.name}
                </h3>
                <button type="button" onClick={() => setPicker(null)} aria-label="Fechar">
                  <X className="h-5 w-5" style={{ color: theme.textMuted }} />
                </button>
              </div>
              <p className="text-sm font-semibold mb-4" style={{ color: theme.accentColor }}>
                {formatCurrency(picker.price)}
              </p>
              <label className="text-xs font-medium block mb-1" style={{ color: theme.textSecondary }}>
                Observações (opcional)
              </label>
              <input
                value={pickerNotes}
                onChange={(e) => setPickerNotes(e.target.value)}
                placeholder="Ex.: sem cebola"
                className="w-full rounded-xl border px-3 py-2 text-sm mb-4"
                style={{
                  backgroundColor: theme.inputBg,
                  borderColor: theme.inputBorder,
                  color: theme.textPrimary,
                }}
              />
              <div className="flex items-center justify-center gap-4 mb-4">
                <button
                  type="button"
                  className="h-10 w-10 rounded-full border flex items-center justify-center"
                  style={{ borderColor: theme.inputBorder }}
                  onClick={() => setPickerQty((q) => Math.max(1, q - 1))}
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="text-xl font-bold tabular-nums" style={{ color: theme.textPrimary }}>
                  {pickerQty}
                </span>
                <button
                  type="button"
                  className="h-10 w-10 rounded-full border flex items-center justify-center"
                  style={{ borderColor: theme.inputBorder }}
                  onClick={() => setPickerQty((q) => q + 1)}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={addPickerToCart}
                className="w-full py-3 rounded-xl text-white font-semibold"
                style={{ backgroundColor: theme.accentColor }}
              >
                Adicionar ao pedido
              </button>
            </div>
          </div>
        )}

        {cartOpen && (
          <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50">
            <div
              className="max-h-[85vh] rounded-t-3xl flex flex-col border-t"
              style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder }}
            >
              <div
                className={cn('flex items-center justify-between py-4 border-b', PUBLIC_MENU_BRENDI_GUTTER)}
                style={{ borderColor: theme.cardBorder }}
              >
                <h3 className="font-bold text-lg" style={{ color: theme.textPrimary }}>
                  Seu pedido
                </h3>
                <button type="button" onClick={() => setCartOpen(false)}>
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ul className={cn('flex-1 overflow-y-auto py-2 space-y-3', PUBLIC_MENU_BRENDI_GUTTER)}>
                {cart.map((line, i) => (
                  <li key={`${line.productId}-${line.notes}-${i}`} className="flex justify-between gap-2 text-sm">
                    <span style={{ color: theme.textPrimary }}>
                      {line.quantity}× {line.name}
                      {line.notes ? (
                        <span className="block text-xs" style={{ color: theme.textMuted }}>
                          {line.notes}
                        </span>
                      ) : null}
                    </span>
                    <span className="font-semibold tabular-nums" style={{ color: theme.textPrimary }}>
                      {formatCurrency(line.unitPrice * line.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
              <div
                className={cn('p-4 border-t safe-area-pb', PUBLIC_MENU_BRENDI_GUTTER)}
                style={{ borderColor: theme.cardBorder }}
              >
                <p className="flex justify-between font-bold text-lg mb-3" style={{ color: theme.textPrimary }}>
                  <span>Total</span>
                  <span>{formatCurrency(cartTotal)}</span>
                </p>
                <button
                  type="button"
                  disabled={submitting || mesaAguardandoAbertura}
                  onClick={() => void submitOrder()}
                  className="w-full py-3.5 rounded-xl text-white font-semibold disabled:opacity-60"
                  style={{ backgroundColor: theme.accentColor }}
                >
                  {submitting
                    ? 'Enviando…'
                    : mesaAguardandoAbertura
                      ? 'Aguardando abertura da mesa'
                      : 'Enviar para a mesa'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PublicMenuBrendiThemeProvider>
  )
}
