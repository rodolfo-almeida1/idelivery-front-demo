'use client'

import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/useToast'
import { UploadCloud, Link2, Bot, Loader2, CheckCircle2, Pencil, ChevronDown, ChevronUp, Sparkles } from 'lucide-react'
import { compressMenuImageForUpload } from '@/lib/menu/compress-menu-image'

type ImportMethod = 'API' | 'FILE' | 'AI_SCRAPING'

type EditableMenu = {
  categories: Array<{
    name: string
    description?: string
    products: Array<{
      name: string
      description?: string
      price: number
      image?: string
      variants?: Array<{ name: string; price?: number; group?: string }>
      extras?: Array<{ name: string; price?: number; kind?: 'RECHEIO' | 'EXTRA' | 'GROUP'; groupKey?: string }>
    }>
  }>
}

interface MenuImportAssistantProps {
  title?: string
  description?: string
  compact?: boolean
  onImported?: () => void
  allowedMethods?: ImportMethod[]
}

export function MenuImportAssistant({
  title = 'Importar cardápio de outro sistema',
  description = 'Escolha como deseja migrar seu cardápio para o iDelivery.',
  compact = false,
  onImported,
  allowedMethods,
}: MenuImportAssistantProps) {
  const availableMethods = useMemo<ImportMethod[]>(() => {
    const defaults: ImportMethod[] = ['API', 'FILE', 'AI_SCRAPING']
    const filtered = (allowedMethods && allowedMethods.length ? allowedMethods : defaults).filter((item) =>
      defaults.includes(item)
    )
    return filtered.length ? filtered : defaults
  }, [allowedMethods])

  const [method, setMethod] = useState<ImportMethod>(availableMethods[0] || 'API')
  const [sourceUrl, setSourceUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [overwriteExisting, setOverwriteExisting] = useState(false)
  const [fileName, setFileName] = useState('')
  const [fileContent, setFileContent] = useState('')
  const [fileBase64, setFileBase64] = useState('')
  const [fileMimeType, setFileMimeType] = useState('')
  const [loading, setLoading] = useState(false)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [simulateOnly, setSimulateOnly] = useState(false)
  const [result, setResult] = useState<{
    categoriesCount: number
    productsCount: number
    variantsCount: number
    extrasCount: number
  } | null>(null)
  const [preview, setPreview] = useState<{
    categories: number
    products: number
    sample: Array<{ name: string; products: Array<{ name: string; price: number }> }>
  } | null>(null)
  const [editableMenu, setEditableMenu] = useState<EditableMenu | null>(null)
  const [lastPreviewSignature, setLastPreviewSignature] = useState<string | null>(null)
  const [moveTargetByProduct, setMoveTargetByProduct] = useState<Record<string, number>>({})
  const [previewMode, setPreviewMode] = useState<'edit' | 'cards' | 'live'>('edit')
  const [liveCategoryIndex, setLiveCategoryIndex] = useState(0)
  const [liveEditingProduct, setLiveEditingProduct] = useState<{ categoryIndex: number; productIndex: number } | null>(null)
  const [isCollapsed, setIsCollapsed] = useState(true)
  const [aiInstructions, setAiInstructions] = useState('')

  const methodLabel = useMemo(() => {
    if (method === 'API') return 'API'
    if (method === 'FILE') return 'Arquivo'
    return 'IA + Scraping'
  }, [method])

  const methodHelp = useMemo(() => {
    if (method === 'FILE') {
      return 'Envie JSON, CSV, TXT, PDF (texto selecionável) ou imagem (PNG/JPEG/WebP) do cardápio.'
    }
    if (method === 'AI_SCRAPING') {
      return 'Cole o link do cardápio (iFood, Anota Aí, InstaDelivery, ceriOn Shop, etc.). No iFood, use o link completo da loja no navegador (termina com um código UUID).'
    }
    return 'Use a API de origem para importar dados automaticamente.'
  }, [method])

  const currentSignature = useMemo(() => {
    return JSON.stringify({
      method,
      sourceUrl: sourceUrl.trim(),
      apiKey: apiKey.trim(),
      overwriteExisting,
      simulateOnly,
      fileName,
      fileContentLength: fileContent.length,
      fileBase64Length: fileBase64.length,
      fileMimeType,
      aiInstructions: aiInstructions.trim(),
    })
  }, [method, sourceUrl, apiKey, overwriteExisting, simulateOnly, fileName, fileContent, fileBase64, fileMimeType, aiInstructions])

  const hasValidPreviewForCurrentData = lastPreviewSignature === currentSignature

  useEffect(() => {
    if (!hasValidPreviewForCurrentData) {
      setResult(null)
      setPreview(null)
      setEditableMenu(null)
      setMoveTargetByProduct({})
      setPreviewMode('edit')
      setLiveCategoryIndex(0)
      setLiveEditingProduct(null)
    }
  }, [hasValidPreviewForCurrentData])

  useEffect(() => {
    if (!availableMethods.includes(method)) {
      setMethod(availableMethods[0] || 'API')
    }
  }, [availableMethods, method])

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || ''))
      reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler o arquivo.'))
      reader.readAsDataURL(file)
    })

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    const ext = file.name.toLowerCase()
    const mime = (file.type || '').toLowerCase()
    const isPdf = mime === 'application/pdf' || ext.endsWith('.pdf')
    const isImage = mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(ext)

    try {
      if (isPdf || isImage) {
        if (isImage && file.size > 400_000) {
          const compressed = await compressMenuImageForUpload(file)
          setFileBase64(compressed.base64)
          setFileMimeType(compressed.mimeType)
          setFileContent('')
          toast({
            title: 'Imagem otimizada para importação.',
            description: 'Arquivos grandes são reduzidos automaticamente para evitar timeout.',
            variant: 'success',
          })
        } else {
          const dataUrl = await readFileAsDataUrl(file)
          const m = dataUrl.match(/^data:([^;]*);base64,(.*)$/s)
          if (!m?.[2]) {
            toast({ title: 'Não foi possível codificar o arquivo.', variant: 'destructive' })
            return
          }
          setFileBase64(m[2])
          setFileMimeType((m[1] || '').trim() || mime || file.type || (isPdf ? 'application/pdf' : 'image/png'))
          setFileContent('')
        }
      } else {
        const text = await file.text()
        setFileContent(text)
        setFileBase64('')
        setFileMimeType(mime || file.type || 'text/plain')
      }
      toast({ title: 'Arquivo carregado para importação.', variant: 'success' })
    } catch {
      toast({ title: 'Não foi possível ler o arquivo.', variant: 'destructive' })
    }
  }

  const buildPayload = (extra: Record<string, unknown> = {}) => {
    const payload: Record<string, unknown> = {
      method,
      overwriteExisting,
      ...extra,
    }

    if (method === 'API') {
      payload.sourceUrl = sourceUrl.trim()
      payload.apiKey = apiKey.trim()
    }
    if (method === 'AI_SCRAPING') {
      payload.sourceUrl = sourceUrl.trim()
    }
    if (method === 'FILE') {
      payload.fileName = fileName
      payload.fileContent = fileContent
      payload.fileBase64 = fileBase64
      payload.fileMimeType = fileMimeType
      if (aiInstructions.trim()) payload.aiInstructions = aiInstructions.trim()
    }

    return payload
  }

  const parseApiResponse = async (response: Response) => {
    const raw = await response.text()
    const trimmed = raw.trim()

    if (!trimmed) {
      return { data: null, errorMessage: 'Resposta vazia do servidor.' }
    }

    try {
      return { data: JSON.parse(trimmed), errorMessage: null, status: response.status }
    } catch {
      const looksLikeHtml = trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html') || trimmed.startsWith('<')
      if (looksLikeHtml || response.status === 502 || response.status === 504) {
        return {
          data: null,
          errorMessage:
            response.status === 504 || looksLikeHtml
              ? 'A leitura do cardápio demorou demais (timeout do servidor). A IA pode ter processado — aguarde ~30s e tente de novo. Use foto nítida e menor se repetir.'
              : 'Servidor retornou uma página inesperada. Tente novamente em alguns segundos.',
          status: response.status,
        }
      }
      return { data: null, errorMessage: 'Resposta inválida do servidor.', status: response.status }
    }
  }

  const handlePreview = async () => {
    setPreviewLoading(true)
    setPreview(null)
    try {
      const response = await fetch('/api/menu-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload({ previewOnly: true })),
      })
      const { data, errorMessage } = await parseApiResponse(response)
      if (!data) {
        throw new Error(errorMessage || 'Não foi possível ler a resposta da pré-visualização.')
      }
      if (!response.ok) {
        throw new Error(data?.error || 'Erro ao gerar pré-visualização.')
      }
      setPreview(data.preview || null)
      setEditableMenu(data.preview?.menu || null)
      setMoveTargetByProduct({})
      setLiveCategoryIndex(0)
      setLiveEditingProduct(null)
      setLastPreviewSignature(currentSignature)
      toast({ title: data.message || 'Pré-visualização pronta.', variant: 'success' })
    } catch (error: any) {
      toast({
        title: 'Falha na pré-visualização',
        description: error?.message || 'Não foi possível gerar a prévia.',
        variant: 'destructive',
      })
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleImport = async () => {
    setLoading(true)
    setResult(null)
    try {
      const response = await fetch('/api/menu-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload({ simulateOnly, preparedMenu: editableMenu || undefined })),
      })
      const { data, errorMessage } = await parseApiResponse(response)
      if (!data) {
        throw new Error(errorMessage || 'Não foi possível ler a resposta da importação.')
      }
      if (!response.ok) {
        throw new Error(data?.error || 'Erro ao importar cardápio.')
      }

      if (data.simulated) {
        setPreview(data.preview || null)
        setEditableMenu(data.preview?.menu || editableMenu)
        setMoveTargetByProduct({})
        setLiveCategoryIndex(0)
        setLiveEditingProduct(null)
        toast({ title: data.message || 'Simulação concluída.', variant: 'success' })
        return
      }
      setResult(data.imported)
      setLastPreviewSignature(null)
      toast({ title: data.message || 'Importação concluída!', variant: 'success' })
      onImported?.()
    } catch (error: any) {
      toast({
        title: 'Falha na importação',
        description: error?.message || 'Não foi possível importar agora.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const updateCategoryName = (categoryIndex: number, value: string) => {
    setEditableMenu((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        categories: prev.categories.map((category, index) =>
          index === categoryIndex ? { ...category, name: value } : category
        ),
      }
    })
  }

  const updateProductField = (
    categoryIndex: number,
    productIndex: number,
    field: 'name' | 'description' | 'price',
    value: string
  ) => {
    setEditableMenu((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        categories: prev.categories.map((category, cIndex) => {
          if (cIndex !== categoryIndex) return category
          return {
            ...category,
            products: category.products.map((product, pIndex) => {
              if (pIndex !== productIndex) return product
              if (field === 'price') {
                const normalized = Number(value.replace(',', '.'))
                return { ...product, price: Number.isFinite(normalized) ? Math.max(0, normalized) : 0 }
              }
              return { ...product, [field]: value }
            }),
          }
        }),
      }
    })
  }

  const removeProduct = (categoryIndex: number, productIndex: number) => {
    setEditableMenu((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        categories: prev.categories
          .map((category, cIndex) => {
            if (cIndex !== categoryIndex) return category
            return {
              ...category,
              products: category.products.filter((_, pIndex) => pIndex !== productIndex),
            }
          })
          .filter((category) => category.products.length > 0),
      }
    })
  }

  const removeCategory = (categoryIndex: number) => {
    setEditableMenu((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        categories: prev.categories.filter((_, index) => index !== categoryIndex),
      }
    })
  }

  const addCategory = () => {
    setEditableMenu((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        categories: [
          ...prev.categories,
          {
            name: `Nova categoria ${prev.categories.length + 1}`,
            products: [],
          },
        ],
      }
    })
  }

  const addProduct = (categoryIndex: number) => {
    setEditableMenu((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        categories: prev.categories.map((category, index) => {
          if (index !== categoryIndex) return category
          return {
            ...category,
            products: [
              ...category.products,
              {
                name: 'Novo produto',
                description: '',
                price: 0,
                variants: [],
                extras: [],
              },
            ],
          }
        }),
      }
    })
  }

  const moveProductToCategory = (categoryIndex: number, productIndex: number, targetCategoryIndex: number) => {
    if (targetCategoryIndex === categoryIndex) return
    setEditableMenu((prev) => {
      if (!prev) return prev
      const sourceCategory = prev.categories[categoryIndex]
      const targetCategory = prev.categories[targetCategoryIndex]
      if (!sourceCategory || !targetCategory) return prev
      const product = sourceCategory.products[productIndex]
      if (!product) return prev

      return {
        ...prev,
        categories: prev.categories.map((category, index) => {
          if (index === categoryIndex) {
            return {
              ...category,
              products: category.products.filter((_, pIndex) => pIndex !== productIndex),
            }
          }
          if (index === targetCategoryIndex) {
            return {
              ...category,
              products: [...category.products, product],
            }
          }
          return category
        }),
      }
    })
  }

  const importDisabled = loading || previewLoading || (
    (method === 'FILE' && !fileContent.trim() && !fileBase64.trim()) ||
    ((method === 'API' || method === 'AI_SCRAPING') && !sourceUrl.trim())
  )
  const confirmDisabled = importDisabled || !hasValidPreviewForCurrentData

  const openLivePreviewTab = () => {
    if (typeof window === 'undefined' || !editableMenu) return
    try {
      window.sessionStorage.setItem(
        'menuImportPreviewData',
        JSON.stringify({
          menu: editableMenu,
          generatedAt: Date.now(),
        })
      )
    } catch {
      // Ignora falha de storage e ainda tenta abrir a página.
    }
    window.open('/menu-preview', '_blank')
  }
  const liveCategory = editableMenu?.categories[liveCategoryIndex] || null
  const totals = useMemo(() => {
    if (!editableMenu) return { categories: 0, products: 0 }
    return {
      categories: editableMenu.categories.length,
      products: editableMenu.categories.reduce((sum, category) => sum + category.products.length, 0),
    }
  }, [editableMenu])

  return (
    <div className={`rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 ${compact ? 'p-4' : 'p-6'} space-y-4`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white">{title}</h3>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">{description}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={() => setIsCollapsed((prev) => !prev)}
        >
          {isCollapsed ? (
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

      {isCollapsed && (
        <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-900/40 px-3 py-2 text-xs text-gray-600 dark:text-gray-300 flex flex-wrap items-center gap-2">
          <span>
            Método: <strong>{methodLabel}</strong>
          </span>
          {preview && (
            <span>
              Prévia: <strong>{preview.categories}</strong> categorias • <strong>{preview.products}</strong> produtos
            </span>
          )}
          {result && (
            <span>
              Última importação: <strong>{result.productsCount}</strong> produtos salvos
            </span>
          )}
        </div>
      )}

      {!isCollapsed && (
        <>
      <div className={`grid grid-cols-1 ${availableMethods.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-2`}>
        {availableMethods.includes('API') && (
          <Button
            type="button"
            variant={method === 'API' ? 'default' : 'outline'}
            className="justify-start"
            onClick={() => setMethod('API')}
          >
            <Link2 className="h-4 w-4 mr-2" />
            API
          </Button>
        )}
        {availableMethods.includes('FILE') && (
          <Button
            type="button"
            variant={method === 'FILE' ? 'default' : 'outline'}
            className="justify-start"
            onClick={() => setMethod('FILE')}
          >
            <UploadCloud className="h-4 w-4 mr-2" />
            Arquivo
          </Button>
        )}
        {availableMethods.includes('AI_SCRAPING') && (
          <Button
            type="button"
            variant={method === 'AI_SCRAPING' ? 'default' : 'outline'}
            className="justify-start"
            onClick={() => setMethod('AI_SCRAPING')}
          >
            <Bot className="h-4 w-4 mr-2" />
            IA + Scraping
          </Button>
        )}
      </div>

      <p className="text-xs text-gray-500 dark:text-gray-400">{methodHelp}</p>

      {(method === 'API' || method === 'AI_SCRAPING') && (
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Link do cardápio de origem</Label>
            <Input
              placeholder={
                method === 'API'
                  ? 'https://api.origem.com/menu'
                  : 'https://www.ifood.com.br/delivery/cidade/loja/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'
              }
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
            />
          </div>
          {method === 'API' && (
            <div className="space-y-1">
              <Label>API Key (opcional)</Label>
              <Input
                placeholder="Bearer token da plataforma de origem"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
              />
            </div>
          )}
        </div>
      )}

      {method === 'FILE' && (
        <div className="space-y-2">
          <Label>Arquivo do cardápio (JSON/CSV/TXT/PDF ou imagem)</Label>
          <Input
            type="file"
            accept=".json,.csv,.txt,.pdf,.png,.jpg,.jpeg,.webp,.gif,application/pdf,image/*"
            onChange={handleFile}
          />
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {fileName
              ? `Arquivo selecionado: ${fileName}`
              : 'Selecione um arquivo exportado da plataforma anterior. PDF também é aceito.'}
          </p>
          <div className="space-y-1 pt-2">
            <Label htmlFor="menu-import-ai-instructions" className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-violet-600" />
              Instruções para a IA (opcional)
            </Label>
            <textarea
              id="menu-import-ai-instructions"
              value={aiInstructions}
              onChange={(e) => setAiInstructions(e.target.value)}
              rows={3}
              placeholder="Ex.: em todos os burgers, criar adicionais Bacon, Cheddar e Ovo R$ 3; pizzas com bordas Catupiry R$ 8; 2 sabores inclusos..."
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm"
            />
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Fotos podem levar 1–2 minutos. Imagens grandes são comprimidas automaticamente. Se der timeout, aguarde e tente de novo.
            </p>
          </div>
        </div>
      )}

      <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
        <input
          type="checkbox"
          checked={overwriteExisting}
          onChange={(e) => setOverwriteExisting(e.target.checked)}
          className="h-4 w-4"
        />
        Desativar temporariamente o cardápio atual antes de importar
      </label>
      <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
        <input
          type="checkbox"
          checked={simulateOnly}
          onChange={(e) => setSimulateOnly(e.target.checked)}
          className="h-4 w-4"
        />
        Simular importação (apenas visualizar, sem salvar)
      </label>

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Método escolhido: <strong>{methodLabel}</strong>
        </p>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handlePreview} disabled={importDisabled}>
            {previewLoading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Prévia...
              </>
            ) : (
              'Gerar prévia'
            )}
          </Button>
          <Button onClick={handleImport} disabled={confirmDisabled}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Processando...
              </>
            ) : simulateOnly ? (
              'Confirmar simulação'
            ) : (
              'Importar agora'
            )}
          </Button>
        </div>
      </div>

      {!hasValidPreviewForCurrentData && (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          Gere a prévia para liberar a importação. Se alterar qualquer dado, gere uma nova prévia antes de importar.
        </p>
      )}

      {preview && (
        <div className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-900/20 p-3 space-y-2">
          <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">
            Prévia: {preview.categories} categorias • {preview.products} produtos
          </p>
          <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
            {preview.sample.map((category) => (
              <div key={category.name} className="rounded-md bg-white/70 dark:bg-gray-800/60 p-2 border border-blue-100 dark:border-blue-900">
                <p className="text-xs font-semibold text-gray-900 dark:text-gray-100">{category.name}</p>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {category.products.slice(0, 3).map((product) => `${product.name} (R$ ${product.price.toFixed(2)})`).join(' • ')}
                  {category.products.length > 3 ? ' • ...' : ''}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {editableMenu && (
        <div className="rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-900/20 p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">
              Prévia real editável (antes de salvar)
            </p>
            <div className="flex items-center gap-2">
              <Button type="button" variant={previewMode === 'edit' ? 'default' : 'outline'} onClick={() => setPreviewMode('edit')}>
                Modo edição
              </Button>
              <Button type="button" variant={previewMode === 'cards' ? 'default' : 'outline'} onClick={() => setPreviewMode('cards')}>
                Ver como cliente
              </Button>
              <Button
                type="button"
                variant={previewMode === 'live' ? 'default' : 'outline'}
                onClick={() => {
                  setPreviewMode('live')
                  openLivePreviewTab()
                }}
              >
                Página real interativa
              </Button>
            </div>
          </div>

          {previewMode === 'edit' ? (
            <div className="max-h-[28rem] overflow-y-auto space-y-3 pr-1">
              <div className="flex justify-end">
                <Button type="button" variant="outline" onClick={addCategory}>
                  Adicionar categoria
                </Button>
              </div>
              {editableMenu.categories.map((category, categoryIndex) => (
                <div key={`${category.name}-${categoryIndex}`} className="rounded-md border border-indigo-100 dark:border-indigo-900 bg-white/80 dark:bg-gray-900/40 p-2 space-y-2">
                  <div className="flex items-center gap-2">
                    <Input
                      value={category.name}
                      onChange={(e) => updateCategoryName(categoryIndex, e.target.value)}
                      placeholder="Nome da categoria"
                    />
                    <Button type="button" variant="outline" onClick={() => addProduct(categoryIndex)}>
                      Adicionar produto
                    </Button>
                    <Button type="button" variant="outline" onClick={() => removeCategory(categoryIndex)}>
                      Remover categoria
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {category.products.map((product, productIndex) => {
                      const moveKey = `${categoryIndex}-${productIndex}`
                      const selectedTarget = moveTargetByProduct[moveKey] ?? categoryIndex
                      return (
                        <div key={`${product.name}-${productIndex}`} className="rounded border border-gray-200 dark:border-gray-700 p-2 space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <Input
                              value={product.name}
                              onChange={(e) => updateProductField(categoryIndex, productIndex, 'name', e.target.value)}
                              placeholder="Nome do produto"
                            />
                            <Input
                              value={product.price}
                              onChange={(e) => updateProductField(categoryIndex, productIndex, 'price', e.target.value)}
                              placeholder="Preço"
                              inputMode="decimal"
                            />
                            <Button type="button" variant="outline" onClick={() => removeProduct(categoryIndex, productIndex)}>
                              Remover item
                            </Button>
                          </div>
                          <Input
                            value={product.description || ''}
                            onChange={(e) => updateProductField(categoryIndex, productIndex, 'description', e.target.value)}
                            placeholder="Descrição (opcional)"
                          />
                          {editableMenu.categories.length > 1 && (
                            <div className="flex items-center gap-2">
                              <select
                                className="h-9 rounded-md border border-gray-300 bg-white px-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                                value={selectedTarget}
                                onChange={(e) =>
                                  setMoveTargetByProduct((prev) => ({
                                    ...prev,
                                    [moveKey]: Number(e.target.value),
                                  }))
                                }
                              >
                                {editableMenu.categories.map((targetCategory, targetIndex) => (
                                  <option key={`${targetCategory.name}-${targetIndex}`} value={targetIndex}>
                                    {targetCategory.name}
                                  </option>
                                ))}
                              </select>
                              <Button
                                type="button"
                                variant="outline"
                                disabled={selectedTarget === categoryIndex}
                                onClick={() => moveProductToCategory(categoryIndex, productIndex, selectedTarget)}
                              >
                                Mover para categoria
                              </Button>
                            </div>
                          )}
                          <p className="text-[11px] text-gray-500 dark:text-gray-400">
                            Opções detectadas: {product.variants?.length || 0} variações • {product.extras?.length || 0} extras/grupos
                          </p>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : previewMode === 'cards' ? (
            <div className="max-h-[28rem] overflow-y-auto space-y-4 pr-1">
              {editableMenu.categories.map((category, categoryIndex) => (
                <div key={`cards-${category.name}-${categoryIndex}`} className="space-y-2">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">{category.name}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {category.products.map((product, productIndex) => (
                      <div key={`card-${product.name}-${productIndex}`} className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-3">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white">{product.name || 'Sem nome'}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
                          {product.description?.trim() || 'Sem descrição'}
                        </p>
                        <p className="text-sm font-bold text-indigo-600 dark:text-indigo-300 mt-2">
                          R$ {Number(product.price || 0).toFixed(2)}
                        </p>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                          {product.variants?.length || 0} variações • {product.extras?.length || 0} extras
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="max-h-[40rem] overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-slate-950">
              <div className="p-4 border-b border-gray-200 dark:border-gray-800 bg-gradient-to-r from-indigo-600 to-blue-600 text-white">
                <p className="text-lg font-bold">Prévia real do cardápio</p>
                <p className="text-xs text-indigo-100">
                  Visualização interativa antes de salvar: {totals.categories} categorias • {totals.products} produtos
                </p>
              </div>

              <div className="p-3 border-b border-gray-200 dark:border-gray-800 overflow-x-auto">
                <div className="flex items-center gap-2 min-w-max">
                  {editableMenu.categories.map((category, categoryIndex) => (
                    <button
                      key={`live-cat-${category.name}-${categoryIndex}`}
                      type="button"
                      onClick={() => {
                        setLiveCategoryIndex(categoryIndex)
                        setLiveEditingProduct(null)
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                        liveCategoryIndex === categoryIndex
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-white dark:bg-slate-900 border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200'
                      }`}
                    >
                      {category.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">
                    {liveCategory?.name || 'Categoria'}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => addProduct(liveCategoryIndex)}
                    disabled={!liveCategory}
                  >
                    Adicionar produto nesta categoria
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(liveCategory?.products || []).map((product, productIndex) => (
                    <div key={`live-product-${product.name}-${productIndex}`} className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-slate-900 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-gray-900 dark:text-white">{product.name || 'Sem nome'}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
                            {product.description?.trim() || 'Sem descrição'}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setLiveEditingProduct({ categoryIndex: liveCategoryIndex, productIndex })}
                        >
                          <Pencil className="h-3.5 w-3.5 mr-1" />
                          Editar
                        </Button>
                      </div>
                      <p className="text-sm font-bold text-indigo-600 dark:text-indigo-300 mt-2">
                        R$ {Number(product.price || 0).toFixed(2)}
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                        {product.variants?.length || 0} variações • {product.extras?.length || 0} extras
                      </p>
                    </div>
                  ))}
                </div>

                {liveEditingProduct && liveEditingProduct.categoryIndex === liveCategoryIndex && (
                  <div className="rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 p-3 space-y-2">
                    <p className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                      Editando item na prévia real
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <Input
                        value={liveCategory?.products[liveEditingProduct.productIndex]?.name || ''}
                        onChange={(e) =>
                          updateProductField(
                            liveEditingProduct.categoryIndex,
                            liveEditingProduct.productIndex,
                            'name',
                            e.target.value
                          )
                        }
                        placeholder="Nome do produto"
                      />
                      <Input
                        value={liveCategory?.products[liveEditingProduct.productIndex]?.price || 0}
                        onChange={(e) =>
                          updateProductField(
                            liveEditingProduct.categoryIndex,
                            liveEditingProduct.productIndex,
                            'price',
                            e.target.value
                          )
                        }
                        placeholder="Preço"
                        inputMode="decimal"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          removeProduct(liveEditingProduct.categoryIndex, liveEditingProduct.productIndex)
                          setLiveEditingProduct(null)
                        }}
                      >
                        Remover item
                      </Button>
                    </div>
                    <Input
                      value={liveCategory?.products[liveEditingProduct.productIndex]?.description || ''}
                      onChange={(e) =>
                        updateProductField(
                          liveEditingProduct.categoryIndex,
                          liveEditingProduct.productIndex,
                          'description',
                          e.target.value
                        )
                      }
                      placeholder="Descrição"
                    />
                    <Button type="button" variant="outline" onClick={() => setLiveEditingProduct(null)}>
                      Fechar edição
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {result && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-900/20 p-3">
          <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300 flex items-center">
            <CheckCircle2 className="h-4 w-4 mr-2" />
            Importação concluída
          </p>
          <p className="text-xs text-emerald-700/90 dark:text-emerald-300/90 mt-1">
            Categorias: {result.categoriesCount} • Produtos: {result.productsCount} • Variações: {result.variantsCount} • Extras: {result.extrasCount}
          </p>
        </div>
      )}
        </>
      )}
    </div>
  )
}

