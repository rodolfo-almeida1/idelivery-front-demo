'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { createProduct, createProductVariant, createProductExtra } from '@/server/actions/product'
import { getCategoriesForSelect } from '@/server/actions/category'
import { useTenantId } from '@/contexts/TenantContext'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { ImageUpload } from '@/components/shared/ImageUpload'
import { AIProductHelper } from '@/components/ai/AIProductHelper'
import { CategoryStarterModal } from '@/components/tenant/CategoryStarterModal'
import { getStarterCatalogForCategoryName } from '@/lib/catalog/starter-catalogs'
import { X, Trash2, ChevronDown, ChevronUp, ListPlus } from 'lucide-react'
import { ProductCatalogDiscountFields } from '@/components/tenant/ProductCatalogDiscountFields'
import { resolveProductDiscountSave, type CatalogDiscountType } from '@/lib/menu/product-catalog-discount'
import { toast } from '@/hooks/useToast'

interface CreateProductModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
  /** Categorias para o select (carregadas pela página de produtos). Se não passar, o modal tenta carregar sozinho. */
  categories?: Array<{ id: string; name: string }>
}

type CustomGroupRule = {
  key: string
  name: string
  minRequired: string
  maxIncluded: string
  pricePerExtra: string
}

type CustomGroupItem = {
  name: string
  price: string
  isOutOfStock: boolean
}

function makeGroupKey(label: string) {
  return label
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function CreateProductModal({ isOpen, onClose, onSuccess, categories: categoriesProp = [] }: CreateProductModalProps) {
  const router = useRouter()
  const tenantId = useTenantId()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [categoriesState, setCategoriesState] = useState<Array<{ id: string; name: string }>>([])
  const categories = categoriesProp.length > 0 ? categoriesProp : categoriesState
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    image: '',
    price: '',
    discountEnabled: false,
    discountType: 'PERCENTAGE' as CatalogDiscountType,
    discountPercent: '',
    discountFixedAmount: '',
    trackStock: false,
    stockQty: '',
    lowStockThreshold: '',
    isActive: true,
    isFeatured: false,
    order: 0,
    categoryId: '',
    tags: [] as string[],
    isBuildYourOwn: false,
    autoScrollGroups: false,
    buildYourOwnRecheiosLabel: '',
    buildYourOwnBasePrice: '',
    buildYourOwnMinRecheios: '',
    buildYourOwnMaxRecheiosIncluded: '',
    buildYourOwnPricePerExtraRecheio: '',
    buildYourOwnMaxExtrasIncluded: '',
    buildYourOwnPricePerExtraAdicional: '',
  })
  const [variants, setVariants] = useState<Array<{ name: string; variantGroup: string; price: string }>>([])
  const [recheios, setRecheios] = useState<Array<{ name: string; price: string; isOutOfStock: boolean }>>([])
  const [extrasAdicionais, setExtrasAdicionais] = useState<Array<{ name: string; price: string; isOutOfStock: boolean }>>([])
  const [customGroups, setCustomGroups] = useState<Array<{
    config: CustomGroupRule
    items: CustomGroupItem[]
  }>>([])
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})
  const [variantGroups, setVariantGroups] = useState<string[]>([])
  const [tagInput, setTagInput] = useState('')
  const [businessType, setBusinessType] = useState<string>('')
  const [starterListOpen, setStarterListOpen] = useState(false)
  const buildMainLabel = formData.buildYourOwnRecheiosLabel?.trim() || 'Recheios'
  const buildMainLabelLower = buildMainLabel.toLowerCase()

  useEffect(() => {
    if (isOpen && categoriesProp.length === 0) {
      async function loadCategories() {
        try {
          const result = await getCategoriesForSelect()
          setCategoriesState(result.categories ?? [])
        } catch (error) {
          console.error('Error loading categories:', error)
          setCategoriesState([])
        }
      }
      loadCategories()
    }
  }, [isOpen, categoriesProp.length])

  useEffect(() => {
    if (isOpen) {
      async function loadBusinessType() {
        try {
          const response = await fetch('/api/tenant')
          if (response.ok) {
            const data = await response.json()
            setBusinessType(data.businessType || '')
          }
        } catch (error) {
          console.error('Error loading business type:', error)
        }
      }
      loadBusinessType()
    }
  }, [isOpen])

  const refrigerantesStarterItems = useMemo(() => {
    if (!formData.categoryId) return null
    const cat = categories.find((c) => c.id === formData.categoryId)
    if (!cat?.name) return null
    return getStarterCatalogForCategoryName(cat.name)
  }, [categories, formData.categoryId])

  useEffect(() => {
    if (!isOpen) setStarterListOpen(false)
  }, [isOpen])

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      image: '',
      price: '',
      discountEnabled: false,
      discountType: 'PERCENTAGE',
      discountPercent: '',
      discountFixedAmount: '',
      trackStock: false,
      stockQty: '',
      lowStockThreshold: '',
      isActive: true,
      isFeatured: false,
      order: 0,
      categoryId: '',
      tags: [],
      isBuildYourOwn: false,
      autoScrollGroups: false,
      buildYourOwnRecheiosLabel: '',
      buildYourOwnBasePrice: '',
      buildYourOwnMinRecheios: '',
      buildYourOwnMaxRecheiosIncluded: '',
      buildYourOwnPricePerExtraRecheio: '',
      buildYourOwnMaxExtrasIncluded: '',
      buildYourOwnPricePerExtraAdicional: '',
    })
    setVariants([])
    setRecheios([])
    setExtrasAdicionais([])
    setCustomGroups([])
    setCollapsedGroups({})
    setVariantGroups([])
    setTagInput('')
    setError('')
    setStarterListOpen(false)
  }

  const handleClose = () => {
    resetForm()
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    if (!tenantId) {
      setError('Sessão inválida')
      setLoading(false)
      return
    }

    if (!formData.categoryId) {
      setError('Selecione uma categoria')
      setLoading(false)
      return
    }

    if (formData.isBuildYourOwn) {
      const hasRecheios = recheios.some((e) => e.name.trim())
      const hasExtras = extrasAdicionais.some((e) => e.name.trim())
      const hasCustomGroupItems = customGroups.some((group) => group.items.some((item) => item.name.trim()))

      if (!hasRecheios && !hasExtras && !hasCustomGroupItems) {
        setError('Em "Montar do seu jeito" é obrigatório cadastrar ao menos uma opção (seção principal, extras/adicionais ou grupos personalizados).')
        setLoading(false)
        return
      }
    }

    const listPrice = formData.isBuildYourOwn ? 0 : parseFloat(formData.price)
    if (!formData.isBuildYourOwn && (isNaN(listPrice) || listPrice < 0)) {
      setError('Informe um preço válido.')
      setLoading(false)
      return
    }
    const discountSave = resolveProductDiscountSave(
      listPrice,
      formData.discountEnabled,
      formData.discountType,
      formData.discountType === 'FIXED' ? formData.discountFixedAmount : formData.discountPercent
    )
    const price = formData.isBuildYourOwn ? 0 : discountSave.price

    try {
      const productResult = await createProduct({
        ...formData,
        image: formData.image || null,
        price,
        comparePrice: formData.isBuildYourOwn ? null : discountSave.comparePrice,
        discountPercent: formData.isBuildYourOwn ? null : discountSave.discountPercent,
        catalogDiscountType: formData.isBuildYourOwn ? null : discountSave.catalogDiscountType,
        discountFixedAmount: formData.isBuildYourOwn ? null : discountSave.discountFixedAmount,
        stockQty: formData.trackStock && formData.stockQty ? parseInt(formData.stockQty) : undefined,
        lowStockThreshold: formData.trackStock && formData.lowStockThreshold ? parseInt(formData.lowStockThreshold) : undefined,
        isBuildYourOwn: formData.isBuildYourOwn,
        autoScrollGroups: formData.autoScrollGroups,
        buildYourOwnRecheiosLabel: formData.buildYourOwnRecheiosLabel ? formData.buildYourOwnRecheiosLabel.trim() : null,
        buildYourOwnBasePrice: formData.buildYourOwnBasePrice ? parseFloat(formData.buildYourOwnBasePrice) : null,
        buildYourOwnMinRecheios: formData.buildYourOwnMinRecheios ? parseInt(formData.buildYourOwnMinRecheios, 10) : null,
        buildYourOwnMaxRecheiosIncluded: formData.buildYourOwnMaxRecheiosIncluded ? parseInt(formData.buildYourOwnMaxRecheiosIncluded, 10) : null,
        buildYourOwnPricePerExtraRecheio: formData.buildYourOwnPricePerExtraRecheio ? parseFloat(formData.buildYourOwnPricePerExtraRecheio) : null,
        buildYourOwnMaxExtrasIncluded: formData.buildYourOwnMaxExtrasIncluded ? parseInt(formData.buildYourOwnMaxExtrasIncluded, 10) : null,
        buildYourOwnPricePerExtraAdicional: formData.buildYourOwnPricePerExtraAdicional ? parseFloat(formData.buildYourOwnPricePerExtraAdicional) : null,
        buildYourOwnCustomGroups: customGroups.map((g, index) => ({
          key: g.config.key,
          name: g.config.name,
          minRequired: g.config.minRequired ? parseInt(g.config.minRequired, 10) : null,
          maxIncluded: g.config.maxIncluded ? parseInt(g.config.maxIncluded, 10) : null,
          pricePerExtra: g.config.pricePerExtra ? parseFloat(g.config.pricePerExtra) : null,
          order: index,
        })),
      }, tenantId)

      if (productResult.error) {
        setError(productResult.error)
        setLoading(false)
        return
      }

      const productId = productResult.data?.id

      if (!productId) {
        setError('Erro ao criar produto')
        setLoading(false)
        return
      }

      // Cria variações
      for (const variant of variants) {
        if (variant.name.trim()) {
          await createProductVariant({
            name: variant.name,
            variantGroup: variant.variantGroup || null,
            price: parseFloat(variant.price) || 0,
            productId,
          }, tenantId)
        }
      }

      // Cria recheios (no modo "Montar do seu jeito")
      for (const recheio of recheios) {
        if (recheio.name.trim()) {
          await createProductExtra({
            name: recheio.name,
            price: parseFloat(recheio.price) || 0,
            productId,
            kind: 'RECHEIO',
            isOutOfStock: recheio.isOutOfStock ?? false,
          }, tenantId)
        }
      }

      // Cria extras/adicionais (sempre opcionais)
      for (const extra of extrasAdicionais) {
        if (extra.name.trim()) {
          await createProductExtra({
            name: extra.name,
            price: parseFloat(extra.price) || 0,
            productId,
            kind: 'EXTRA',
            isOutOfStock: extra.isOutOfStock ?? false,
          }, tenantId)
        }
      }

      // Cria itens dos grupos personalizados (ex.: Molhos)
      for (const group of customGroups) {
        for (const item of group.items) {
          if (item.name.trim()) {
            await createProductExtra({
              name: item.name,
              price: parseFloat(item.price) || 0,
              productId,
              kind: 'GROUP',
              groupKey: group.config.key,
              isOutOfStock: item.isOutOfStock ?? false,
            }, tenantId)
          }
        }
      }

      toast({
        title: 'Sucesso!',
        description: 'Produto criado com sucesso.',
      })

      resetForm()
      onSuccess?.()
      router.refresh()
      handleClose()
    } catch (err) {
      console.error('Erro ao criar produto:', err)
      setError('Erro ao criar produto. Tente novamente.')
      setLoading(false)
    }
  }

  const addVariant = () => {
    setVariants([...variants, { name: '', variantGroup: '', price: '0' }])
  }

  const removeVariant = (index: number) => {
    setVariants(variants.filter((_, i) => i !== index))
  }

  const updateVariant = (index: number, field: 'name' | 'variantGroup' | 'price', value: string) => {
    const updated = [...variants]
    updated[index][field] = value
    setVariants(updated)
    
    const groups = Array.from(new Set(updated.map(v => v.variantGroup).filter(Boolean)))
    setVariantGroups(groups)
  }

  const addVariantGroup = () => {
    const groupName = prompt('Nome do grupo de variações (ex: "Ponto da Carne", "Tamanho"):')
    if (groupName && groupName.trim()) {
      setVariantGroups([...variantGroups, groupName.trim()])
    }
  }

  const addRecheio = () => {
    setRecheios([...recheios, { name: '', price: '0', isOutOfStock: false }])
  }

  const removeRecheio = (index: number) => {
    setRecheios(recheios.filter((_, i) => i !== index))
  }

  const updateRecheio = (index: number, field: 'name' | 'price' | 'isOutOfStock', value: string | boolean) => {
    const updated = [...recheios]
    ;(updated[index] as any)[field] = value
    setRecheios(updated)
  }

  const addExtraAdicional = () => {
    setExtrasAdicionais([...extrasAdicionais, { name: '', price: '0', isOutOfStock: false }])
  }

  const removeExtraAdicional = (index: number) => {
    setExtrasAdicionais(extrasAdicionais.filter((_, i) => i !== index))
  }

  const updateExtraAdicional = (index: number, field: 'name' | 'price' | 'isOutOfStock', value: string | boolean) => {
    const updated = [...extrasAdicionais]
    ;(updated[index] as any)[field] = value
    setExtrasAdicionais(updated)
  }

  const addCustomGroup = () => {
    const name = prompt('Nome da nova aba (ex.: Molhos):')?.trim()
    if (!name) return
    const key = makeGroupKey(name)
    if (!key) return
    if (customGroups.some((g) => g.config.key === key)) {
      toast({
        title: 'Grupo já existe',
        description: 'Já existe um grupo com esse nome.',
        variant: 'destructive',
      })
      return
    }
    setCustomGroups([
      ...customGroups,
      {
        config: { key, name, minRequired: '', maxIncluded: '', pricePerExtra: '' },
        items: [],
      },
    ])
    setCollapsedGroups((prev) => ({ ...prev, [key]: false }))
  }

  const removeCustomGroup = (groupIndex: number) => {
    const group = customGroups[groupIndex]
    const next = customGroups.filter((_, idx) => idx !== groupIndex)
    setCustomGroups(next)
    if (group?.config?.key) {
      setCollapsedGroups((prev) => {
        const cloned = { ...prev }
        delete cloned[group.config.key]
        return cloned
      })
    }
  }

  const updateCustomGroupConfig = (
    groupIndex: number,
    field: keyof Omit<CustomGroupRule, 'key'>,
    value: string
  ) => {
    const updated = [...customGroups]
    updated[groupIndex].config[field] = value
    if (field === 'name') {
      const newKey = makeGroupKey(value) || updated[groupIndex].config.key
      updated[groupIndex].config.key = newKey
    }
    setCustomGroups(updated)
  }

  const toggleGroupCollapsed = (groupKey: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }))
  }

  const addCustomGroupItem = (groupIndex: number) => {
    const updated = [...customGroups]
    updated[groupIndex].items.push({ name: '', price: '0', isOutOfStock: false })
    setCustomGroups(updated)
  }

  const removeCustomGroupItem = (groupIndex: number, itemIndex: number) => {
    const updated = [...customGroups]
    updated[groupIndex].items = updated[groupIndex].items.filter((_, idx) => idx !== itemIndex)
    setCustomGroups(updated)
  }

  const updateCustomGroupItem = (groupIndex: number, itemIndex: number, field: keyof CustomGroupItem, value: string | boolean) => {
    const updated = [...customGroups]
    ;(updated[groupIndex].items[itemIndex] as any)[field] = value
    setCustomGroups(updated)
  }

  if (!isOpen) return null

  return (
    <>
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-lg max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Novo Produto</h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            aria-label="Fechar"
          >
            <X className="h-5 w-5 text-gray-700 dark:text-gray-300" />
          </button>
        </div>

        {/* Content - Scrollable */}
        <div className="flex-1 overflow-y-auto p-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 px-4 py-3 rounded">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <Label htmlFor="name">Nome do Produto *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
                {formData.name && businessType && (
                  <div className="mt-2">
                    <AIProductHelper
                      productName={formData.name}
                      businessType={businessType}
                      onDescriptionGenerated={(description) => {
                        setFormData({ ...formData, description })
                      }}
                      onPriceSuggested={(price) => {
                        setFormData({ ...formData, price: price.toFixed(2) })
                      }}
                    />
                  </div>
                )}
              </div>

              <div>
                <Label htmlFor="categoryId">Categoria *</Label>
                <select
                  id="categoryId"
                  value={formData.categoryId}
                  onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                  className="w-full h-10 rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-3 py-2 text-sm"
                  required
                >
                  <option value="">Selecione uma categoria</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>

              {refrigerantesStarterItems && formData.categoryId ? (
                <div className="md:col-span-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/25 px-3 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <p className="text-sm text-emerald-900 dark:text-emerald-200">
                    Esta categoria tem uma <strong>lista pronta de refrigerantes</strong> com imagem. Adicione vários produtos
                    de uma vez e informe só o preço de cada um.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0 border-emerald-300 dark:border-emerald-700"
                    onClick={() => setStarterListOpen(true)}
                  >
                    <ListPlus className="h-4 w-4 mr-2" />
                    Usar lista pronta
                  </Button>
                </div>
              ) : null}

              <div className="md:col-span-2">
                <Label htmlFor="description">Descrição</Label>
                <textarea
                  id="description"
                  className="flex min-h-[80px] w-full rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-3 py-2 text-sm"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={3}
                />
              </div>

              <div className="md:col-span-2">
                <ImageUpload
                  value={formData.image}
                  onChange={(url) => setFormData({ ...formData, image: url ?? '' })}
                  type="product"
                  label="Imagem do Produto"
                />
              </div>

              {!formData.isBuildYourOwn && (
                <div>
                  <Label htmlFor="price">Preço *</Label>
                  <Input
                    id="price"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    required
                  />
                </div>
              )}

              {!formData.isBuildYourOwn ? (
                <ProductCatalogDiscountFields
                  discountEnabled={formData.discountEnabled}
                  onDiscountEnabledChange={(discountEnabled) =>
                    setFormData({ ...formData, discountEnabled })
                  }
                  discountType={formData.discountType}
                  onDiscountTypeChange={(discountType) => setFormData({ ...formData, discountType })}
                  discountPercent={formData.discountPercent}
                  onDiscountPercentChange={(discountPercent) =>
                    setFormData({ ...formData, discountPercent })
                  }
                  discountFixedAmount={formData.discountFixedAmount}
                  onDiscountFixedAmountChange={(discountFixedAmount) =>
                    setFormData({ ...formData, discountFixedAmount })
                  }
                  listPrice={parseFloat(formData.price || '0') || 0}
                />
              ) : null}

              <div>
                <Label htmlFor="order">Ordem de Exibição</Label>
                <Input
                  id="order"
                  type="number"
                  min="0"
                  value={formData.order}
                  onChange={(e) => setFormData({ ...formData, order: parseInt(e.target.value) || 0 })}
                />
              </div>
            </div>

            <div className="border-t pt-6">
              <div className="flex items-center gap-4 mb-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.trackStock}
                    onChange={(e) => setFormData({ ...formData, trackStock: e.target.checked })}
                  />
                  <span>Controlar estoque</span>
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  />
                  <span>Produto ativo</span>
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.isFeatured}
                    onChange={(e) => setFormData({ ...formData, isFeatured: e.target.checked })}
                  />
                  <span>Destaque</span>
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.isBuildYourOwn}
                    onChange={(e) => {
                      const checked = e.target.checked
                      setFormData({
                        ...formData,
                        isBuildYourOwn: checked,
                        ...(checked ? { price: '0' } : {}),
                      })
                    }}
                  />
                  <span>Montar do seu jeito</span>
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.autoScrollGroups}
                    onChange={(e) => setFormData({ ...formData, autoScrollGroups: e.target.checked })}
                  />
                  <span>Auto-avançar entre grupos no cardápio</span>
                </label>
              </div>
              {formData.isBuildYourOwn && (
                <div className="mt-4 space-y-4 p-4 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
                  <div className="rounded-md border border-amber-300/70 dark:border-amber-700 bg-amber-100/70 dark:bg-amber-900/30 p-3 text-xs sm:text-sm text-amber-900 dark:text-amber-100">
                    <p className="font-semibold mb-1">Montar do seu jeito - configuração rápida</p>
                    <p>Defina o nome da seção principal e as regras de inclusos/excedente. O sistema calcula o total automaticamente.</p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <Label htmlFor="buildYourOwnRecheiosLabel" className="text-amber-900 dark:text-amber-100">Nome da seção principal</Label>
                      <Input
                        id="buildYourOwnRecheiosLabel"
                        type="text"
                        placeholder="Ex: Recheios, Complementos"
                        value={formData.buildYourOwnRecheiosLabel}
                        onChange={(e) => setFormData({ ...formData, buildYourOwnRecheiosLabel: e.target.value })}
                        className="mt-1 dark:bg-gray-700 dark:border-amber-700"
                      />
                      <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">Esse nome aparece para o cliente no cardápio e no pedido manual.</p>
                    </div>
                    <div>
                      <Label htmlFor="buildYourOwnBasePrice" className="text-amber-900 dark:text-amber-100">Preço fixo (R$)</Label>
                      <Input
                        id="buildYourOwnBasePrice"
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Ex: 15"
                        value={formData.buildYourOwnBasePrice}
                        onChange={(e) => setFormData({ ...formData, buildYourOwnBasePrice: e.target.value })}
                        className="mt-1 dark:bg-gray-700 dark:border-amber-700"
                      />
                      <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">Preço inicial do item antes dos adicionais.</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="rounded-md border border-amber-300/70 dark:border-amber-700 p-3 space-y-3">
                      <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">{buildMainLabel}</p>
                      <div>
                        <Label htmlFor="buildYourOwnMinRecheios" className="text-amber-900 dark:text-amber-100">Mín. obrigatório</Label>
                        <Input
                          id="buildYourOwnMinRecheios"
                          type="number"
                          min="1"
                          placeholder="Ex: 1"
                          value={formData.buildYourOwnMinRecheios}
                          onChange={(e) => setFormData({ ...formData, buildYourOwnMinRecheios: e.target.value })}
                          className="mt-1 dark:bg-gray-700 dark:border-amber-700"
                        />
                      </div>
                      <div>
                        <Label htmlFor="buildYourOwnMaxRecheiosIncluded" className="text-amber-900 dark:text-amber-100">{buildMainLabel} inclusos</Label>
                        <Input
                          id="buildYourOwnMaxRecheiosIncluded"
                          type="number"
                          min="1"
                          placeholder="Ex: 3"
                          value={formData.buildYourOwnMaxRecheiosIncluded}
                          onChange={(e) => setFormData({ ...formData, buildYourOwnMaxRecheiosIncluded: e.target.value })}
                          className="mt-1 dark:bg-gray-700 dark:border-amber-700"
                        />
                        <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">Ate essa quantidade nao soma valor.</p>
                      </div>
                      <div>
                        <Label htmlFor="buildYourOwnPricePerExtraRecheio" className="text-amber-900 dark:text-amber-100">Preco por {buildMainLabelLower} extra (R$)</Label>
                        <Input
                          id="buildYourOwnPricePerExtraRecheio"
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="Ex: 2"
                          value={formData.buildYourOwnPricePerExtraRecheio}
                          onChange={(e) => setFormData({ ...formData, buildYourOwnPricePerExtraRecheio: e.target.value })}
                          className="mt-1 dark:bg-gray-700 dark:border-amber-700"
                        />
                      </div>
                    </div>
                    <div className="rounded-md border border-amber-300/70 dark:border-amber-700 p-3 space-y-3">
                      <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">Extras/Adicionais</p>
                      <div>
                        <Label htmlFor="buildYourOwnMaxExtrasIncluded" className="text-amber-900 dark:text-amber-100">Extras inclusos</Label>
                        <Input
                          id="buildYourOwnMaxExtrasIncluded"
                          type="number"
                          min="0"
                          placeholder="Ex: 2"
                          value={formData.buildYourOwnMaxExtrasIncluded}
                          onChange={(e) => setFormData({ ...formData, buildYourOwnMaxExtrasIncluded: e.target.value })}
                          className="mt-1 dark:bg-gray-700 dark:border-amber-700"
                        />
                        <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">Ate essa quantidade nao soma valor.</p>
                      </div>
                      <div>
                        <Label htmlFor="buildYourOwnPricePerExtraAdicional" className="text-amber-900 dark:text-amber-100">Preco por extra (R$)</Label>
                        <Input
                          id="buildYourOwnPricePerExtraAdicional"
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="Ex: 1"
                          value={formData.buildYourOwnPricePerExtraAdicional}
                          onChange={(e) => setFormData({ ...formData, buildYourOwnPricePerExtraAdicional: e.target.value })}
                          className="mt-1 dark:bg-gray-700 dark:border-amber-700"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {formData.trackStock && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="stockQty">Quantidade em Estoque</Label>
                    <Input
                      id="stockQty"
                      type="number"
                      min="0"
                      value={formData.stockQty}
                      onChange={(e) => setFormData({ ...formData, stockQty: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="lowStockThreshold">Alerta de Estoque Baixo</Label>
                    <Input
                      id="lowStockThreshold"
                      type="number"
                      min="0"
                      value={formData.lowStockThreshold}
                      onChange={(e) => setFormData({ ...formData, lowStockThreshold: e.target.value })}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Variações - esconder quando for Montar do seu jeito */}
            {!formData.isBuildYourOwn && (
            <div className="border-t pt-6">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h3 className="text-lg font-semibold dark:text-white mb-1">Variações</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Crie grupos de variações (ex: &quot;Ponto da Carne&quot; com opções: Mal passada, Ao ponto, Bem passada)
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={addVariantGroup}>
                    Novo Grupo
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={addVariant}>
                    Adicionar Variação
                  </Button>
                </div>
              </div>
              
              {variantGroups.length > 0 && (
                <div className="mb-4 space-y-4">
                  {variantGroups.map((group) => {
                    const groupVariants = variants
                      .map((v, idx) => ({ variant: v, index: idx }))
                      .filter(({ variant }) => variant.variantGroup === group)
                    
                    if (groupVariants.length === 0) return null
                    
                    return (
                      <div key={group} className="bg-gray-50 dark:bg-gray-700 p-4 rounded-lg border border-gray-200 dark:border-gray-600">
                        <div className="flex justify-between items-center mb-3">
                          <h4 className="font-semibold text-gray-900 dark:text-white">{group}</h4>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setVariantGroups(variantGroups.filter(g => g !== group))
                              setVariants(variants.map(v => v.variantGroup === group ? { ...v, variantGroup: '' } : v))
                            }}
                            className="text-red-600 hover:text-red-700"
                          >
                            Remover Grupo
                          </Button>
                        </div>
                        <div className="space-y-2">
                          {groupVariants.map(({ variant, index }) => (
                            <div key={index} className="flex flex-col gap-2 sm:flex-row sm:gap-2">
                              <Input
                                placeholder={`Opção (ex: Mal passada, Ao ponto...)`}
                                value={variant.name}
                                onChange={(e) => updateVariant(index, 'name', e.target.value)}
                                className="flex-1 min-w-0 w-full min-h-[44px]"
                              />
                              <div className="flex gap-2 w-full sm:w-auto">
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder="Preço"
                                  value={variant.price}
                                  onChange={(e) => updateVariant(index, 'price', e.target.value)}
                                  className="w-24 sm:w-28 flex-shrink-0 min-h-[44px]"
                                />
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="icon"
                                  onClick={() => removeVariant(index)}
                                  aria-label="Remover"
                                  className="flex-shrink-0 min-h-[44px] min-w-[44px]"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const newVariant = { name: '', variantGroup: group, price: '0' }
                            setVariants([...variants, newVariant])
                          }}
                          className="mt-2"
                        >
                          + Adicionar opção em {group}
                        </Button>
                      </div>
                    )
                  })}
                </div>
              )}
              
              {variants.filter((v, idx) => !v.variantGroup).length > 0 && (
                <div className="mb-4">
                  <h4 className="font-semibold text-gray-700 dark:text-gray-300 mb-2">Variações Individuais</h4>
                  <div className="space-y-2">
                    {variants
                      .map((variant, index) => ({ variant, index }))
                      .filter(({ variant }) => !variant.variantGroup)
                      .map(({ variant, index }) => (
                        <div key={index} className="flex flex-col gap-2 sm:flex-row sm:gap-2">
                          <Input
                            placeholder="Nome da variação (ex: Tamanho Grande)"
                            value={variant.name}
                            onChange={(e) => updateVariant(index, 'name', e.target.value)}
                            className="flex-1 min-w-0 w-full min-h-[44px]"
                          />
                          <div className="flex gap-2 w-full sm:w-auto">
                            <Input
                              type="number"
                              step="0.01"
                              placeholder="Preço adicional"
                              value={variant.price}
                              onChange={(e) => updateVariant(index, 'price', e.target.value)}
                              className="w-24 sm:w-28 flex-shrink-0 min-h-[44px]"
                            />
                            <select
                              value={variant.variantGroup || ''}
                              onChange={(e) => {
                                updateVariant(index, 'variantGroup', e.target.value)
                                if (e.target.value && !variantGroups.includes(e.target.value)) {
                                  setVariantGroups([...variantGroups, e.target.value])
                                }
                              }}
                              className="flex-1 min-w-[100px] sm:w-36 rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-3 py-2 text-sm min-h-[44px]"
                            >
                              <option value="">Sem grupo</option>
                              {variantGroups.map(group => (
                                <option key={group} value={group}>{group}</option>
                              ))}
                            </select>
                            <Button
                              type="button"
                              variant="destructive"
                              size="icon"
                              onClick={() => removeVariant(index)}
                              aria-label="Remover"
                              className="flex-shrink-0 min-h-[44px] min-w-[44px]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
              
              {variants.length === 0 && (
                <p className="text-sm text-gray-500 dark:text-gray-400 italic">
                  Clique em &quot;Novo Grupo&quot; para criar grupos de variações ou &quot;Adicionar Variação&quot; para variações individuais
                </p>
              )}
            </div>
            )}

            {formData.isBuildYourOwn ? (
              <>
                {/* Recheios */}
                <div className="border-t dark:border-gray-700 pt-6">
                  <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-semibold dark:text-white">{formData.buildYourOwnRecheiosLabel?.trim() || 'Recheios'}</h3>
                    <Button type="button" variant="outline" size="sm" onClick={addRecheio}>
                    Adicionar {formData.buildYourOwnRecheiosLabel?.trim() || 'Recheio'}
                    </Button>
                  </div>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
                    Dentro do limite: inclusos. Além do limite: soma o preço do recheio; se for 0, usa o &quot;Preço por recheio extra&quot;.
                  </p>
                  {recheios.map((recheio, index) => (
                    <div key={index} className="flex flex-col gap-2 sm:flex-row sm:gap-2 mb-2">
                      <Input
                        placeholder={`Nome do ${((formData.buildYourOwnRecheiosLabel?.trim() || 'recheio').toLowerCase())} (ex: Queijo, Carne seca)`}
                        value={recheio.name}
                        onChange={(e) => updateRecheio(index, 'name', e.target.value)}
                        className="flex-1 min-w-0 w-full min-h-[44px]"
                      />
                      <div className="flex gap-2 w-full sm:w-auto">
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Preço"
                          value={recheio.price}
                          onChange={(e) => updateRecheio(index, 'price', e.target.value)}
                          className="w-24 sm:w-28 flex-shrink-0 min-h-[44px]"
                        />
                        <label className="flex items-center gap-1 text-xs px-2 rounded border dark:border-gray-600">
                          <input
                            type="checkbox"
                            checked={!!recheio.isOutOfStock}
                            onChange={(e) => updateRecheio(index, 'isOutOfStock', e.target.checked)}
                          />
                          Em falta
                        </label>
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon"
                          onClick={() => removeRecheio(index)}
                          aria-label="Remover"
                          className="flex-shrink-0 min-h-[44px] min-w-[44px]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Extras/Adicionais */}
                <div className="border-t dark:border-gray-700 pt-6">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-semibold dark:text-white">Extras/Adicionais</h3>
                    <Button type="button" variant="outline" size="sm" onClick={addExtraAdicional}>
                      Adicionar Extra
                    </Button>
                  </div>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
                    Itens opcionais como molhos e maioneses. Você define se é cobrado ou grátis (preço 0).
                  </p>
                  {extrasAdicionais.map((extra, index) => (
                    <div key={index} className="flex flex-col gap-2 sm:flex-row sm:gap-2 mb-2">
                      <Input
                        placeholder="Nome do extra (ex: Maionese verde, Molho especial)"
                        value={extra.name}
                        onChange={(e) => updateExtraAdicional(index, 'name', e.target.value)}
                        className="flex-1 min-w-0 w-full min-h-[44px]"
                      />
                      <div className="flex gap-2 w-full sm:w-auto">
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Preço"
                          value={extra.price}
                          onChange={(e) => updateExtraAdicional(index, 'price', e.target.value)}
                          className="w-24 sm:w-28 flex-shrink-0 min-h-[44px]"
                        />
                        <label className="flex items-center gap-1 text-xs px-2 rounded border dark:border-gray-600">
                          <input
                            type="checkbox"
                            checked={!!extra.isOutOfStock}
                            onChange={(e) => updateExtraAdicional(index, 'isOutOfStock', e.target.checked)}
                          />
                          Em falta
                        </label>
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon"
                          onClick={() => removeExtraAdicional(index)}
                          aria-label="Remover"
                          className="flex-shrink-0 min-h-[44px] min-w-[44px]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Grupos personalizados */}
                <div className="border-t dark:border-gray-700 pt-6">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-semibold dark:text-white">Grupos personalizados</h3>
                    <Button type="button" variant="outline" size="sm" onClick={addCustomGroup}>
                      Adicionar seção
                    </Button>
                  </div>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
                    Ex.: Complementos, Saladas, Carnes. Você pode criar quantas seções quiser com as mesmas regras de cobrança.
                  </p>

                  {customGroups.map((group, groupIndex) => (
                    <div key={group.config.key || `group-${groupIndex}`} className="mb-4 rounded-lg border dark:border-gray-700 p-4">
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold dark:text-white truncate">{group.config.name || `Seção ${groupIndex + 1}`}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            Min: {group.config.minRequired || '0'} • Inclusos: {group.config.maxIncluded || '0'} • Itens: {group.items.length}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => toggleGroupCollapsed(group.config.key)}
                        >
                          {collapsedGroups[group.config.key] ? (
                            <>
                              <ChevronDown className="h-4 w-4 mr-1" />
                              Expandir
                            </>
                          ) : (
                            <>
                              <ChevronUp className="h-4 w-4 mr-1" />
                              Minimizar
                            </>
                          )}
                        </Button>
                      </div>

                      {!collapsedGroups[group.config.key] && (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
                            <div>
                              <Label className="text-xs">Nome da seção</Label>
                              <Input
                                value={group.config.name}
                                onChange={(e) => updateCustomGroupConfig(groupIndex, 'name', e.target.value)}
                                placeholder="Ex.: Saladas"
                              />
                            </div>
                            <div>
                              <Label className="text-xs">Mín. obrigatório</Label>
                              <Input
                                type="number"
                                min="0"
                                value={group.config.minRequired}
                                onChange={(e) => updateCustomGroupConfig(groupIndex, 'minRequired', e.target.value)}
                                placeholder="Ex.: 0"
                              />
                            </div>
                            <div>
                              <Label className="text-xs">Itens inclusos</Label>
                              <Input
                                type="number"
                                min="0"
                                value={group.config.maxIncluded}
                                onChange={(e) => updateCustomGroupConfig(groupIndex, 'maxIncluded', e.target.value)}
                                placeholder="Ex.: 2"
                              />
                            </div>
                            <div>
                              <Label className="text-xs">Preço por extra (R$)</Label>
                              <Input
                                type="number"
                                step="0.01"
                                min="0"
                                value={group.config.pricePerExtra}
                                onChange={(e) => updateCustomGroupConfig(groupIndex, 'pricePerExtra', e.target.value)}
                                placeholder="Ex.: 1.50"
                              />
                            </div>
                          </div>

                          <div className="flex justify-between items-center mb-2">
                            <p className="text-sm font-medium dark:text-gray-200">Itens de {group.config.name || 'novo grupo'}</p>
                            <div className="flex gap-2">
                              <Button type="button" variant="outline" size="sm" onClick={() => addCustomGroupItem(groupIndex)}>
                                Adicionar item
                              </Button>
                              <Button type="button" variant="destructive" size="sm" onClick={() => removeCustomGroup(groupIndex)}>
                                Remover seção
                              </Button>
                            </div>
                          </div>

                          {group.items.map((item, itemIndex) => (
                            <div key={`item-${itemIndex}`} className="flex flex-col gap-2 sm:flex-row sm:gap-2 mb-2">
                              <Input
                                placeholder="Nome do item"
                                value={item.name}
                                onChange={(e) => updateCustomGroupItem(groupIndex, itemIndex, 'name', e.target.value)}
                                className="flex-1 min-w-0 w-full min-h-[44px]"
                              />
                              <div className="flex gap-2 w-full sm:w-auto">
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder="Preço"
                                  value={item.price}
                                  onChange={(e) => updateCustomGroupItem(groupIndex, itemIndex, 'price', e.target.value)}
                                  className="w-24 sm:w-28 flex-shrink-0 min-h-[44px]"
                                />
                                <label className="flex items-center gap-1 text-xs px-2 rounded border dark:border-gray-600">
                                  <input
                                    type="checkbox"
                                    checked={!!item.isOutOfStock}
                                    onChange={(e) => updateCustomGroupItem(groupIndex, itemIndex, 'isOutOfStock', e.target.checked)}
                                  />
                                  Em falta
                                </label>
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="icon"
                                  onClick={() => removeCustomGroupItem(groupIndex, itemIndex)}
                                  aria-label="Remover item"
                                  className="flex-shrink-0 min-h-[44px] min-w-[44px]"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </>
                      )}
                      {collapsedGroups[group.config.key] && (
                        <div className="flex justify-end">
                          <Button type="button" variant="destructive" size="sm" onClick={() => removeCustomGroup(groupIndex)}>
                            Remover seção
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="border-t dark:border-gray-700 pt-6">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-semibold dark:text-white">Extras/Adicionais</h3>
                  <Button type="button" variant="outline" size="sm" onClick={addExtraAdicional}>
                    Adicionar Extra
                  </Button>
                </div>
                {extrasAdicionais.map((extra, index) => (
                  <div key={index} className="flex flex-col gap-2 sm:flex-row sm:gap-2 mb-2">
                    <Input
                      placeholder="Nome do extra (ex: Bacon extra)"
                      value={extra.name}
                      onChange={(e) => updateExtraAdicional(index, 'name', e.target.value)}
                      className="flex-1 min-w-0 w-full min-h-[44px]"
                    />
                    <div className="flex gap-2 w-full sm:w-auto">
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="Preço"
                        value={extra.price}
                        onChange={(e) => updateExtraAdicional(index, 'price', e.target.value)}
                        className="w-24 sm:w-28 flex-shrink-0 min-h-[44px]"
                      />
                      <label className="flex items-center gap-1 text-xs px-2 rounded border dark:border-gray-600">
                        <input
                          type="checkbox"
                          checked={!!extra.isOutOfStock}
                          onChange={(e) => updateExtraAdicional(index, 'isOutOfStock', e.target.checked)}
                        />
                        Em falta
                      </label>
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        onClick={() => removeExtraAdicional(index)}
                        aria-label="Remover"
                        className="flex-shrink-0 min-h-[44px] min-w-[44px]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Footer */}
            <div className="flex justify-end gap-4 pt-6 border-t dark:border-gray-700">
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? 'Criando...' : 'Criar Produto'}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>

    {formData.categoryId && refrigerantesStarterItems ? (
      <CategoryStarterModal
        open={starterListOpen}
        categoryId={formData.categoryId}
        categoryName={categories.find((c) => c.id === formData.categoryId)?.name || ''}
        title="Lista pronta: refrigerantes"
        subtitle="Marque o que você vende, preencha os preços e adicione à categoria de uma vez."
        items={refrigerantesStarterItems}
        onClose={() => setStarterListOpen(false)}
        onSuccess={() => {
          setStarterListOpen(false)
          onSuccess?.()
          handleClose()
        }}
      />
    ) : null}
    </>
  )
}
