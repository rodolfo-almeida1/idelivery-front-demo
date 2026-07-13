'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowUp,
  Bot,
  CheckCircle2,
  Loader2,
  Maximize2,
  Mic,
  Minus,
  PencilLine,
  Plus,
  Save,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ImageUpload } from '@/components/shared/ImageUpload'
import { toast } from '@/hooks/useToast'

type PlanCustomGroupItem = {
  name: string
  price?: number
  isOutOfStock?: boolean
}

type PlanCustomGroup = {
  key?: string
  name: string
  minRequired?: number | null
  maxIncluded?: number | null
  pricePerExtra?: number | null
  items?: PlanCustomGroupItem[]
}

type PlanExtra = {
  name: string
  price?: number
  kind?: 'RECHEIO' | 'EXTRA' | 'GROUP'
  groupKey?: string
  groupName?: string
  isOutOfStock?: boolean
}

type PlanVariant = {
  name: string
  price?: number
  group?: string
}

type PlanProduct = {
  name: string
  description?: string
  price?: number
  isBuildYourOwn?: boolean
  buildYourOwnBasePrice?: number | null
  variants?: PlanVariant[]
  extras?: PlanExtra[]
  buildYourOwnCustomGroups?: PlanCustomGroup[]
}

type PlanCategory = {
  name: string
  description?: string
  products: PlanProduct[]
}

type MenuPlan = {
  summary?: string
  categories: PlanCategory[]
}

type MissingPriceEntry = {
  categoryIndex: number
  productIndex: number
  categoryName: string
  productName: string
  field: 'price' | 'buildYourOwnBasePrice'
  question: string
  /** Só preenchido quando já existe valor numérico válido (> 0) */
  currentValue?: number
}

type SimulationResult = {
  willCreate: {
    categories: number
    products: number
    variants: number
    extras: number
  }
  matchedExisting: {
    categories: number
    products: number
  }
  warnings: string[]
}

type CreatedProductSummary = {
  id: string
  name: string
  categoryName: string
  image: string | null
}

interface MenuChatBuilderProps {
  onApplied?: () => void
}

type ChatMessage = {
  id: string
  role: 'assistant' | 'user' | 'status'
  text: string
}

type GuidedStep = 'storeType' | 'menuScope' | 'categoryProducts' | 'done'
type ChatMode = 'onboarding' | 'assist'

type GuidedFlowState = {
  step: GuidedStep
  storeType: string
  menuScope: string
  categories: string[]
  currentCategoryIndex: number
  categoryProducts: Record<string, string>
}

type PendingCorrectionState =
  | {
      kind: 'categories'
      menuScopeInput: string
      originalCategories: string[]
      correctedCategories: string[]
    }
  | {
      kind: 'categoryProducts'
      categoryName: string
      originalText: string
      correctedText: string
      movedLinesByCategory?: Record<string, string[]>
      moveSummary?: string[]
    }

type PendingConfirmationState = {
  kind: 'guidedPlanReview'
  basePrompt: string
  previewText: string
  awaitingAdjustments: boolean
  adjustments: string[]
}

type ImageFlowTarget = {
  key: string
  categoryIndex: number
  productIndex: number
  categoryName: string
  productName: string
}

type BrowserSpeechRecognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  onresult: ((event: any) => void) | null
  onerror: ((event: any) => void) | null
  onend: (() => void) | null
}

type BrowserSpeechRecognitionCtor = new () => BrowserSpeechRecognition

/** Campo de preço vazio ou pendente não deve mostrar "0" — exibe placeholder (Preço). */
function formatPriceFieldForInput(value: number | undefined | null): string {
  if (value == null || !Number.isFinite(value) || value <= 0) return ''
  return String(value)
}

function collectMissingPrices(plan: MenuPlan | null): MissingPriceEntry[] {
  if (!plan) return []
  const missing: MissingPriceEntry[] = []

  plan.categories.forEach((category, categoryIndex) => {
    category.products.forEach((product, productIndex) => {
      const isBuildYourOwn = Boolean(product.isBuildYourOwn)
      const productName = product.name?.trim() || `Produto ${productIndex + 1}`
      const categoryName = category.name?.trim() || `Categoria ${categoryIndex + 1}`

      if (isBuildYourOwn) {
        const basePrice = Number(product.buildYourOwnBasePrice ?? 0)
        if (!Number.isFinite(basePrice) || basePrice <= 0) {
          missing.push({
            categoryIndex,
            productIndex,
            categoryName,
            productName,
            field: 'buildYourOwnBasePrice',
            currentValue: Number.isFinite(basePrice) && basePrice > 0 ? basePrice : undefined,
            question: `Qual o preço base de "${productName}" em "${categoryName}"?`,
          })
        }
      } else {
        const price = Number(product.price ?? 0)
        if (!Number.isFinite(price) || price <= 0) {
          missing.push({
            categoryIndex,
            productIndex,
            categoryName,
            productName,
            field: 'price',
            currentValue: Number.isFinite(price) && price > 0 ? price : undefined,
            question: `Qual o valor de "${productName}" em "${categoryName}"?`,
          })
        }
      }
    })
  })

  return missing
}

function isProductMissingPrice(product: PlanProduct): boolean {
  if (product.isBuildYourOwn) {
    const basePrice = Number(product.buildYourOwnBasePrice ?? 0)
    return !Number.isFinite(basePrice) || basePrice <= 0
  }
  const price = Number(product.price ?? 0)
  return !Number.isFinite(price) || price <= 0
}

function normalizeEntityName(value: string): string {
  return value.trim().toLowerCase()
}

function mergePlans(currentPlan: MenuPlan | null, incomingPlan: MenuPlan | null): MenuPlan | null {
  if (!incomingPlan) return currentPlan
  if (!currentPlan || !currentPlan.categories.length) return incomingPlan

  const merged = structuredClone(currentPlan)
  const categoryIndexByName = new Map<string, number>()

  merged.categories.forEach((category, index) => {
    categoryIndexByName.set(normalizeEntityName(category.name), index)
  })

  incomingPlan.categories.forEach((incomingCategory) => {
    const categoryKey = normalizeEntityName(incomingCategory.name)
    const existingCategoryIndex = categoryIndexByName.get(categoryKey)

    if (existingCategoryIndex == null) {
      merged.categories.push(structuredClone(incomingCategory))
      categoryIndexByName.set(categoryKey, merged.categories.length - 1)
      return
    }

    const targetCategory = merged.categories[existingCategoryIndex]
    if (!targetCategory.description && incomingCategory.description) {
      targetCategory.description = incomingCategory.description
    }

    const existingProducts = new Set(
      targetCategory.products.map((product) => normalizeEntityName(product.name))
    )
    incomingCategory.products.forEach((incomingProduct) => {
      const productKey = normalizeEntityName(incomingProduct.name)
      if (!existingProducts.has(productKey)) {
        targetCategory.products.push(structuredClone(incomingProduct))
        existingProducts.add(productKey)
      }
    })
  })

  return {
    summary: incomingPlan.summary || merged.summary,
    categories: merged.categories,
  }
}

function normalizeLookupKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

const COMMON_WORD_CORRECTIONS: Record<string, string> = {
  acai: 'Açaí',
  acaiteria: 'Açaíteria',
  conveniencia: 'Conveniência',
  hamburguer: 'Hambúrguer',
  hamburgueres: 'Hambúrgueres',
  porcao: 'Porção',
  porcoes: 'Porções',
}

const SEMANTIC_TAGS: Record<string, string[]> = {
  bebidas: ['bebida', 'bebidas', 'refrigerante', 'refri', 'suco', 'agua', 'cerveja', 'drink', 'drinks'],
  sobremesas: ['sobremesa', 'sobremesas', 'doce', 'doces', 'bolo', 'torta', 'sorvete', 'pudim'],
  hamburgueres: ['hamburguer', 'x-', 'x ', 'burger', 'lanche', 'lanches', 'smash'],
  pizzas: ['pizza', 'pizzas', 'broto', 'calabresa', 'marguerita', 'frango catupiry'],
  acai: ['acai', 'creme de acai', 'barca', 'copo'],
  salgados: ['salgado', 'salgados', 'coxinha', 'pastel', 'empada', 'esfiha'],
}

function capitalizeFirst(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase()
}

function normalizeDisplayName(value: string): string {
  const connectors = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'com'])
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((token, index) => {
      const lookup = COMMON_WORD_CORRECTIONS[normalizeLookupKey(token)]
      if (lookup) return lookup
      const lower = token.toLowerCase()
      if (index > 0 && connectors.has(lower)) return lower
      return capitalizeFirst(token)
    })
    .join(' ')
}

function normalizeCategoryNames(input: string[]): string[] {
  return input.map((item) => normalizeDisplayName(item))
}

function normalizeProductEntriesText(text: string): string {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  return lines
    .map((line) => {
      const parts = line.split('|').map((part) => part.trim()).filter(Boolean)
      const correctedParts = parts.map((part) => {
        const item = part.replace(/^[-*.\d)\s]+/, '').trim()
        const withDashPrice = item.match(/^(.*?)(\s*[-–:]\s*[\d.,]+.*)$/)
        if (withDashPrice) {
          return `${normalizeDisplayName(withDashPrice[1])}${withDashPrice[2]}`
        }
        const withTrailingPrice = item.match(/^(.*?)(\s+[\d.,]+.*)$/)
        if (withTrailingPrice) {
          return `${normalizeDisplayName(withTrailingPrice[1])}${withTrailingPrice[2]}`
        }
        return normalizeDisplayName(item)
      })
      return correctedParts.join(' | ')
    })
    .join('\n')
}

function splitProductLines(text: string): string[] {
  return text
    .split(/\n|\|/)
    .map((line) => line.replace(/^[-*.\d)\s]+/, '').trim())
    .filter(Boolean)
}

function extractProductNameFromLine(line: string): string {
  const withDashPrice = line.match(/^(.*?)(\s*[-–:]\s*[\d.,]+.*)$/)
  if (withDashPrice) return withDashPrice[1].trim()
  const withTrailingPrice = line.match(/^(.*?)(\s+[\d.,]+.*)$/)
  if (withTrailingPrice) return withTrailingPrice[1].trim()
  return line.trim()
}

function inferSemanticTags(text: string): Set<string> {
  const normalized = normalizeLookupKey(text)
  const tags = new Set<string>()
  for (const [tag, keywords] of Object.entries(SEMANTIC_TAGS)) {
    for (const keyword of keywords) {
      if (normalized.includes(normalizeLookupKey(keyword))) {
        tags.add(tag)
        break
      }
    }
  }
  return tags
}

function suggestCategoryForProduct(productName: string, categories: string[], currentCategoryName: string): string | null {
  const productTags = inferSemanticTags(productName)
  if (productTags.size === 0) return null

  const scoreCategory = (categoryName: string) => {
    const categoryTags = inferSemanticTags(categoryName)
    let score = 0
    for (const tag of productTags) {
      if (categoryTags.has(tag)) score += 3
    }
    const categoryKey = normalizeLookupKey(categoryName)
    const productKey = normalizeLookupKey(productName)
    if (categoryKey && productKey.includes(categoryKey)) score += 1
    return score
  }

  const currentScore = scoreCategory(currentCategoryName)
  let bestCategory = currentCategoryName
  let bestScore = currentScore

  for (const categoryName of categories) {
    const candidateScore = scoreCategory(categoryName)
    if (candidateScore > bestScore) {
      bestScore = candidateScore
      bestCategory = categoryName
    }
  }

  if (bestCategory !== currentCategoryName && bestScore >= 3 && bestScore > currentScore) {
    return bestCategory
  }
  return null
}

function appendLinesToCategoryText(existingText: string | undefined, newLines: string[]): string {
  const existingLines = splitProductLines(existingText || '')
  const normalizedSet = new Set(existingLines.map((line) => normalizeEntityName(line)))
  const merged = [...existingLines]
  for (const line of newLines) {
    const key = normalizeEntityName(line)
    if (!normalizedSet.has(key)) {
      merged.push(line)
      normalizedSet.add(key)
    }
  }
  return merged.join('\n')
}

function buildImageTargets(plan: MenuPlan | null): ImageFlowTarget[] {
  if (!plan) return []
  const targets: ImageFlowTarget[] = []
  plan.categories.forEach((category, categoryIndex) => {
    category.products.forEach((product, productIndex) => {
      targets.push({
        key: `${categoryIndex}-${productIndex}`,
        categoryIndex,
        productIndex,
        categoryName: category.name,
        productName: product.name,
      })
    })
  })
  return targets
}

function extractCategoryNamesFromText(text: string): string[] {
  const cleanLines = text
    .split(/\n|,|;|\|/)
    .map((line) => line.replace(/^[-*.\d)\s]+/, '').trim())
    .filter(Boolean)

  const uniqueNames = new Map<string, string>()
  for (const line of cleanLines) {
    if (line.length < 2) continue
    const key = normalizeEntityName(line)
    if (!uniqueNames.has(key)) {
      uniqueNames.set(key, line)
    }
  }
  return Array.from(uniqueNames.values()).slice(0, 12)
}

function buildGuidedPrompt(flow: GuidedFlowState): string {
  const categoriesBlock = flow.categories
    .map((categoryName, index) => {
      const productsText = flow.categoryProducts[categoryName] || ''
      return `${index + 1}. Categoria: ${categoryName}\nProdutos informados:\n${productsText}`
    })
    .join('\n\n')

  return [
    `Tipo de loja: ${flow.storeType}`,
    `Contexto de venda/menu: ${flow.menuScope}`,
    'Monte o cardápio com base nessas categorias e produtos informados.',
    categoriesBlock,
  ].join('\n\n')
}

function buildGuidedFlowPreview(flow: GuidedFlowState): string {
  const lines: string[] = []
  lines.push(`Tipo de loja: ${flow.storeType || 'Não informado'}`)
  lines.push(`Resumo do que vende: ${flow.menuScope || 'Não informado'}`)
  lines.push('Categorias e itens:')

  if (!flow.categories.length) {
    lines.push('- Nenhuma categoria informada ainda.')
  } else {
    flow.categories.forEach((categoryName) => {
      const categoryItems = splitProductLines(flow.categoryProducts[categoryName] || '')
      if (!categoryItems.length) {
        lines.push(`- ${categoryName}: sem itens informados.`)
        return
      }
      const shortItems = categoryItems.slice(0, 4).join(' | ')
      const moreItems = categoryItems.length > 4 ? ` +${categoryItems.length - 4} item(ns)` : ''
      lines.push(`- ${categoryName}: ${shortItems}${moreItems}`)
    })
  }

  return lines.join('\n')
}

function buildPromptWithAdjustments(basePrompt: string, adjustments: string[]): string {
  if (!adjustments.length) return basePrompt
  return [
    basePrompt,
    'Ajustes adicionais solicitados pelo lojista (considere com prioridade):',
    ...adjustments.map((item, index) => `${index + 1}. ${item}`),
  ].join('\n\n')
}

function titleCaseWords(text: string): string {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
}

function extractAssistItemsFromRequest(text: string): string[] {
  const lower = text.toLowerCase()
  const labels = ['recheios são', 'recheios serao', 'recheios:', 'opções:', 'opcoes:']
  let rawSegment = ''
  for (const label of labels) {
    const idx = lower.indexOf(label)
    if (idx >= 0) {
      rawSegment = text.slice(idx + label.length)
      break
    }
  }
  if (!rawSegment) return []
  return rawSegment
    .split(/,|;|\n|\||\./)
    .map((item) => item.replace(/^[-*.\d)\s]+/, '').trim())
    .filter((item) => item.length > 1)
    .slice(0, 12)
    .map((item) => titleCaseWords(item))
}

function extractMainProductLabel(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  const match =
    normalized.match(/(?:criar|crie|adicione|adicionar)\s+(.+?)(?:\s+com|\s+no padrão|\s+padrao|$)/i) ||
    normalized.match(/(?:quero|preciso)\s+(.+?)(?:\s+com|\s+no padrão|\s+padrao|$)/i)
  return titleCaseWords((match?.[1] || 'Novo produto').replace(/["']/g, '').trim())
}

function detectAssistProductProfile(request: string, productLabel: string): 'build' | 'juice' | 'drink' | 'default' {
  const combined = `${request} ${productLabel}`.toLowerCase()
  const hasBuildSignal =
    /montar|monte|personaliz|escolher|do seu jeito|build/i.test(combined) ||
    /hamburg|tapioca|acai|açaí|pizza|poke|crepe|wrap|prato/.test(combined)
  const isJuice = /suco|vitamina|detox/i.test(combined)
  const isDrink = /bebida|refriger|agua|água|cerveja|cha|chá|cafe|café|soda|drink/i.test(combined)

  if (isJuice) return 'juice'
  if (hasBuildSignal) return 'build'
  if (isDrink) return 'drink'
  return 'default'
}

function buildAssistPreview(request: string): string {
  const productLabel = extractMainProductLabel(request)
  const items = extractAssistItemsFromRequest(request)
  const profile = detectAssistProductProfile(request, productLabel)

  const lines: string[] = []
  lines.push(`Você pediu para criar/ajustar: ${productLabel}.`)
  if (profile === 'build') {
    lines.push('Formato identificado: Montar seu pedido.')
  } else if (profile === 'juice') {
    lines.push('Formato identificado: Bebida (suco/vitamina), sem adicionais de montagem.')
  } else if (profile === 'drink') {
    lines.push('Formato identificado: Bebida simples, sem adicionais/recheios.')
  }
  if (items.length) {
    lines.push('Itens identificados:')
    items.forEach((item) => lines.push(`- ${item}`))
  }
  lines.push('')
  lines.push('Para finalizar com precisão, confirme:')
  if (profile === 'build') {
    lines.push('1) Quantidade mínima e máxima de escolhas por cliente.')
    lines.push('2) Terá adicional? Se sim, qual valor por adicional.')
    lines.push('3) Qual descrição deseja no produto.')
    lines.push('4) Deseja adicionar foto agora? (upload opcional)')
  } else if (profile === 'juice') {
    lines.push('1) Base do suco: Água, Leite ou ambos.')
    lines.push('2) Qual valor (ou variação de valor) para cada base.')
    lines.push('3) Qual descrição deseja no produto.')
    lines.push('4) Deseja adicionar foto agora? (upload opcional)')
  } else if (profile === 'drink') {
    lines.push('1) Qual volume/tamanho deseja (lata, 600ml, 1L, etc).')
    lines.push('2) Qual preço final por item/variação.')
    lines.push('3) Qual descrição deseja no produto.')
    lines.push('4) Deseja adicionar foto agora? (upload opcional)')
  } else {
    lines.push('1) Qual preço final do produto.')
    lines.push('2) Qual descrição deseja no produto.')
    lines.push('3) Deseja adicionar foto agora? (upload opcional)')
  }
  return lines.join('\n')
}

export function MenuChatBuilder({ onApplied }: MenuChatBuilderProps) {
  const DRAFT_KEY = 'menu-chat-builder-draft-v2'
  const buildInitialFlowState = (mode: ChatMode): GuidedFlowState => ({
    step: mode === 'assist' ? 'done' : 'storeType',
    storeType: '',
    menuScope: '',
    categories: [],
    currentCategoryIndex: 0,
    categoryProducts: {},
  })
  const [chatMode, setChatMode] = useState<ChatMode>('onboarding')
  const [contextLoaded, setContextLoaded] = useState(false)
  const initialAssistantMessages = useMemo(
    () =>
      chatMode === 'assist'
        ? [
            'Oi! Eu sou sua IA de Cardápio 👋',
            'Vi que você já possui cardápio cadastrado. Posso te ajudar a editar, reorganizar e adicionar novas categorias/itens sem refazer tudo.',
          ]
        : [
            'Oi! Eu sou sua IA de Cardápio 👋',
            'Vamos montar por etapas para ficar simples. Primeiro: digite o tipo da sua loja (ex.: hamburgueria, pizzaria, conveniência, distribuidora).',
          ],
    [chatMode]
  )
  const [prompt, setPrompt] = useState('')
  const [generating, setGenerating] = useState(false)
  const [assistantTyping, setAssistantTyping] = useState(false)
  const [simulating, setSimulating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [plan, setPlan] = useState<MenuPlan | null>(null)
  const [productImageDrafts, setProductImageDrafts] = useState<Record<string, string>>({})
  const [simulation, setSimulation] = useState<SimulationResult | null>(null)
  const [lastSimulatedSignature, setLastSimulatedSignature] = useState<string | null>(null)
  const [showAdvancedEditor, setShowAdvancedEditor] = useState(false)
  const [showSuggestionModal, setShowSuggestionModal] = useState(false)
  const [suggestionModalMinimized, setSuggestionModalMinimized] = useState(false)
  const [guidedFlow, setGuidedFlow] = useState<GuidedFlowState>(buildInitialFlowState('onboarding'))
  const [pendingCorrection, setPendingCorrection] = useState<PendingCorrectionState | null>(null)
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmationState | null>(null)
  const [imageFlowCurrentKey, setImageFlowCurrentKey] = useState<string | null>(null)
  const [imageFlowEnabled, setImageFlowEnabled] = useState(false)
  const [imageFlowCompleted, setImageFlowCompleted] = useState(false)
  const [voiceSupported, setVoiceSupported] = useState(false)
  const [voiceListening, setVoiceListening] = useState(false)
  const [voiceSubmitMessage, setVoiceSubmitMessage] = useState<string | null>(null)
  const speechRecognitionRef = useRef<BrowserSpeechRecognition | null>(null)
  const voiceSessionTranscriptRef = useRef('')
  const voiceAutoSubmitOnEndRef = useRef(false)
  const handlePromptSubmitRef = useRef<(overrideContent?: string) => Promise<void>>(async () => {})
  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const restoredDraftRef = useRef(false)

  const totals = useMemo(() => {
    if (!plan) return { categories: 0, products: 0 }
    return {
      categories: plan.categories.length,
      products: plan.categories.reduce((sum, c) => sum + c.products.length, 0),
    }
  }, [plan])
  const planSignature = useMemo(() => JSON.stringify(plan || null), [plan])
  const hasValidSimulation = Boolean(plan && simulation && lastSimulatedSignature === planSignature)
  const missingPrices = useMemo(() => collectMissingPrices(plan), [plan])
  const hasMissingPrices = missingPrices.length > 0
  const imageTargets = useMemo(() => buildImageTargets(plan), [plan])
  const currentImageTarget = useMemo(
    () => imageTargets.find((target) => target.key === imageFlowCurrentKey) || null,
    [imageTargets, imageFlowCurrentKey]
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY)
      if (!raw) return
      const draft = JSON.parse(raw)
      if (!draft || typeof draft !== 'object') return

      if (Array.isArray(draft.messages)) setMessages(draft.messages)
      if (typeof draft.chatMode === 'string') setChatMode(draft.chatMode as ChatMode)
      if (draft.guidedFlow) setGuidedFlow(draft.guidedFlow as GuidedFlowState)
      if (draft.pendingCorrection) setPendingCorrection(draft.pendingCorrection as PendingCorrectionState)
      if (draft.pendingConfirmation) {
        setPendingConfirmation(draft.pendingConfirmation as PendingConfirmationState)
      }
      if (draft.plan) setPlan(draft.plan as MenuPlan)
      if (draft.productImageDrafts && typeof draft.productImageDrafts === 'object') {
        setProductImageDrafts(draft.productImageDrafts as Record<string, string>)
      }
      setShowSuggestionModal(false)
      setSuggestionModalMinimized(false)
      if (typeof draft.showAdvancedEditor === 'boolean') setShowAdvancedEditor(draft.showAdvancedEditor)
      if (draft.simulation) setSimulation(draft.simulation as SimulationResult)
      if (typeof draft.lastSimulatedSignature === 'string') setLastSimulatedSignature(draft.lastSimulatedSignature)
      if (typeof draft.imageFlowCurrentKey === 'string' || draft.imageFlowCurrentKey === null) {
        setImageFlowCurrentKey(draft.imageFlowCurrentKey)
      }
      if (typeof draft.imageFlowEnabled === 'boolean') setImageFlowEnabled(draft.imageFlowEnabled)
      if (typeof draft.imageFlowCompleted === 'boolean') setImageFlowCompleted(draft.imageFlowCompleted)

      restoredDraftRef.current = true
      setContextLoaded(true)
      toast({ title: 'Rascunho recuperado', description: 'Voltamos para o ponto em que você parou.', variant: 'success' })
    } catch {
      // ignore draft parse errors
    }
  }, [])

  useEffect(() => {
    let active = true
    const loadContext = async () => {
      if (restoredDraftRef.current) return
      try {
        const response = await fetch('/api/ai/menu-chat-builder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'context' }),
        })
        const data = await response.json().catch(() => ({}))
        if (!active) return
        const hasExistingMenu = Boolean(data?.context?.hasExistingMenu)
        const nextMode: ChatMode = hasExistingMenu ? 'assist' : 'onboarding'
        setChatMode(nextMode)
        setGuidedFlow(buildInitialFlowState(nextMode))
      } catch {
        if (!active) return
        setChatMode('onboarding')
        setGuidedFlow(buildInitialFlowState('onboarding'))
      } finally {
        if (active) setContextLoaded(true)
      }
    }
    void loadContext()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!plan) {
      setSimulation(null)
      setLastSimulatedSignature(null)
      setShowSuggestionModal(false)
      setSuggestionModalMinimized(false)
      setImageFlowCurrentKey(null)
      setImageFlowEnabled(false)
      setImageFlowCompleted(false)
      return
    }
    if (lastSimulatedSignature !== planSignature) {
      setSimulation(null)
    }
  }, [plan, planSignature, lastSimulatedSignature])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const maybeCtor = (
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition
    ) as BrowserSpeechRecognitionCtor | undefined
    if (!maybeCtor) {
      setVoiceSupported(false)
      return
    }

    const recognition = new maybeCtor()
    recognition.lang = 'pt-BR'
    recognition.continuous = true
    recognition.interimResults = false
    recognition.onresult = (event: any) => {
      const startIndex = typeof event?.resultIndex === 'number' ? event.resultIndex : 0
      const chunks: string[] = []
      for (let i = startIndex; i < event.results.length; i += 1) {
        const transcript = event.results?.[i]?.[0]?.transcript
        if (typeof transcript === 'string' && transcript.trim()) chunks.push(transcript.trim())
      }
      if (chunks.length > 0) {
        const spokenChunk = chunks.join(' ').trim()
        if (spokenChunk) {
          voiceSessionTranscriptRef.current = `${voiceSessionTranscriptRef.current} ${spokenChunk}`.trim()
          setPrompt((prev) => `${prev}${prev ? ' ' : ''}${spokenChunk}`.trim())
        }
      }
    }
    recognition.onerror = (event: any) => {
      setVoiceListening(false)
      const errorCode = String(event?.error || '')
      if (errorCode && errorCode !== 'no-speech' && errorCode !== 'aborted') {
        toast({
          title: 'Falha ao captar voz',
          description: 'Não foi possível converter seu áudio agora. Tente novamente.',
          variant: 'destructive',
        })
      }
    }
    recognition.onend = () => {
      setVoiceListening(false)
      if (!voiceAutoSubmitOnEndRef.current) {
        voiceSessionTranscriptRef.current = ''
        return
      }
      voiceAutoSubmitOnEndRef.current = false
      const spokenMessage = voiceSessionTranscriptRef.current.trim()
      voiceSessionTranscriptRef.current = ''
      if (!spokenMessage) return
      setVoiceSubmitMessage(spokenMessage)
    }

    speechRecognitionRef.current = recognition
    setVoiceSupported(true)

    return () => {
      try {
        recognition.stop()
      } catch {
        // ignore
      }
      speechRecognitionRef.current = null
      setVoiceListening(false)
    }
  }, [])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, generating, assistantTyping])

  useEffect(() => {
    if (!contextLoaded) return
    if (messages.length > 0) return
    let cancelled = false

    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

    const bootIntro = async () => {
      await sleep(250)
      for (const text of initialAssistantMessages) {
        if (cancelled) return
        setAssistantTyping(true)
        await sleep(650)
        if (cancelled) return
        setAssistantTyping(false)
        setMessages((prev) => [
          ...prev,
          { id: `assistant-${Date.now()}-${Math.random()}`, role: 'assistant', text },
        ])
        await sleep(180)
      }
    }

    void bootIntro()

    return () => {
      cancelled = true
      setAssistantTyping(false)
    }
  }, [contextLoaded, initialAssistantMessages, messages.length])

  useEffect(() => {
    if (!contextLoaded) return
    if (typeof window === 'undefined') return
    const draftPayload = {
      chatMode,
      guidedFlow,
      pendingCorrection,
      pendingConfirmation,
      plan,
      productImageDrafts,
      simulation,
      lastSimulatedSignature,
      showAdvancedEditor,
      showSuggestionModal,
      suggestionModalMinimized,
      messages,
      imageFlowCurrentKey,
      imageFlowEnabled,
      imageFlowCompleted,
      updatedAt: Date.now(),
    }
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draftPayload))
  }, [
    contextLoaded,
    chatMode,
    guidedFlow,
    pendingCorrection,
    pendingConfirmation,
    plan,
    productImageDrafts,
    simulation,
    lastSimulatedSignature,
    showAdvancedEditor,
    showSuggestionModal,
    suggestionModalMinimized,
    messages,
    imageFlowCurrentKey,
    imageFlowEnabled,
    imageFlowCompleted,
  ])

  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
  const draftKey = (categoryIndex: number, productIndex: number) => `${categoryIndex}-${productIndex}`

  const updateDraftImage = (categoryIndex: number, productIndex: number, imageUrl: string | null) => {
    const key = draftKey(categoryIndex, productIndex)
    setProductImageDrafts((prev) => {
      const next = { ...prev }
      if (!imageUrl) delete next[key]
      else next[key] = imageUrl
      return next
    })
    if (imageUrl && imageFlowEnabled && imageFlowCurrentKey === key) {
      const target = imageTargets.find((item) => item.key === key)
      if (target) {
        void (async () => {
          await assistantReplySequence([
            `Imagem registrada para "${target.productName}" ✅`,
          ])
          await advanceImageFlow(key)
        })()
      }
    }
  }

  const normalizeKey = (value: string) => value.trim().toLowerCase()

  const appendMessage = (role: ChatMessage['role'], text: string) => {
    setMessages((prev) => [...prev, { id: `${role}-${Date.now()}-${Math.random()}`, role, text }])
  }

  const assistantReplySequence = async (texts: string[]) => {
    for (const text of texts) {
      setAssistantTyping(true)
      await wait(700)
      setAssistantTyping(false)
      appendMessage('assistant', text)
      await wait(220)
    }
  }

  const startVoiceInput = () => {
    const recognition = speechRecognitionRef.current
    if (!recognition) {
      toast({
        title: 'Voz indisponível',
        description: 'Seu navegador não suporta captação de voz nesta página.',
        variant: 'destructive',
      })
      return
    }

    if (voiceListening) return

    voiceSessionTranscriptRef.current = ''
    voiceAutoSubmitOnEndRef.current = true
    setPrompt('')
    try {
      recognition.start()
      setVoiceListening(true)
    } catch {
      setVoiceListening(false)
      voiceAutoSubmitOnEndRef.current = false
      toast({
        title: 'Não foi possível iniciar a voz',
        description: 'Verifique a permissão de microfone e tente novamente.',
        variant: 'destructive',
      })
    }
  }

  const releaseVoiceInput = () => {
    if (!voiceListening) return
    const recognition = speechRecognitionRef.current
    if (!recognition) {
      setVoiceListening(false)
      voiceAutoSubmitOnEndRef.current = false
      return
    }

    try {
      recognition.stop()
    } catch {
      setVoiceListening(false)
      voiceAutoSubmitOnEndRef.current = false
      toast({
        title: 'Não foi possível finalizar a voz',
        description: 'Tente novamente em alguns segundos.',
        variant: 'destructive',
      })
    }
  }

  const clearDraft = () => {
    if (typeof window === 'undefined') return
    window.localStorage.removeItem(DRAFT_KEY)
  }

  const clearSavedDraftAndReset = () => {
    if (voiceListening && speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop()
      } catch {
        // ignore
      }
      setVoiceListening(false)
    }
    setPrompt('')
    setPlan(null)
    setProductImageDrafts({})
    setSimulation(null)
    setLastSimulatedSignature(null)
    setShowAdvancedEditor(false)
    setShowSuggestionModal(false)
    setSuggestionModalMinimized(false)
    setGuidedFlow(buildInitialFlowState(chatMode))
    setPendingCorrection(null)
    setPendingConfirmation(null)
    setImageFlowCurrentKey(null)
    setImageFlowEnabled(false)
    setImageFlowCompleted(false)
    setMessages([])
    clearDraft()
    toast({
      title: 'Rascunho apagado',
      description: 'A conversa foi reiniciada e o rascunho salvo foi removido.',
      variant: 'success',
    })
  }

  const getNextImageTarget = (fromKey?: string | null): ImageFlowTarget | null => {
    if (!imageTargets.length) return null
    const startIndex = fromKey ? imageTargets.findIndex((target) => target.key === fromKey) + 1 : 0
    for (let i = startIndex; i < imageTargets.length; i += 1) {
      const target = imageTargets[i]
      if (!productImageDrafts[target.key]) return target
    }
    return null
  }

  const startImageFlow = async () => {
    const firstTarget = getNextImageTarget(null)
    if (!firstTarget) {
      setImageFlowCurrentKey(null)
      setImageFlowEnabled(false)
      setImageFlowCompleted(true)
      return
    }
    setImageFlowEnabled(true)
    setImageFlowCompleted(false)
    setImageFlowCurrentKey(firstTarget.key)
    await assistantReplySequence([
      `Opcional: envie uma imagem para "${firstTarget.productName}" (${firstTarget.categoryName}) ou digite "pular".`,
    ])
  }

  const advanceImageFlow = async (currentKey: string) => {
    const nextTarget = getNextImageTarget(currentKey)
    if (!nextTarget) {
      setImageFlowCurrentKey(null)
      setImageFlowEnabled(false)
      setImageFlowCompleted(true)
      await assistantReplySequence([
        'Finalizamos as imagens opcionais por enquanto. Se quiser, pode continuar pedindo ajustes no cardápio.',
      ])
      return
    }
    setImageFlowCurrentKey(nextTarget.key)
    await assistantReplySequence([
      `Próximo item: envie imagem para "${nextTarget.productName}" (${nextTarget.categoryName}) ou digite "pular".`,
    ])
  }

  const updateCategory = (categoryIndex: number, field: 'name' | 'description', value: string) => {
    setPlan((prev) => {
      if (!prev) return prev
      const next = structuredClone(prev)
      ;(next.categories[categoryIndex] as any)[field] = value
      return next
    })
  }

  const updateProduct = (
    categoryIndex: number,
    productIndex: number,
    field: 'name' | 'description' | 'price' | 'buildYourOwnBasePrice',
    value: string
  ) => {
    setPlan((prev) => {
      if (!prev) return prev
      const next = structuredClone(prev)
      const target = next.categories[categoryIndex]?.products?.[productIndex]
      if (!target) return prev
      if (field === 'price' || field === 'buildYourOwnBasePrice') {
        const trimmed = value.trim()
        if (trimmed === '') {
          delete (target as any)[field]
        } else {
          const normalized = trimmed.replace(',', '.')
          const n = Number(normalized)
          if (Number.isFinite(n)) {
            ;(target as any)[field] = n
          } else {
            delete (target as any)[field]
          }
        }
      } else {
        ;(target as any)[field] = value
      }
      return next
    })
  }

  const removeProduct = (categoryIndex: number, productIndex: number) => {
    setPlan((prev) => {
      if (!prev) return prev
      const next = structuredClone(prev)
      next.categories[categoryIndex]?.products.splice(productIndex, 1)
      return next
    })
    setProductImageDrafts({})
  }

  const removeCategory = (categoryIndex: number) => {
    setPlan((prev) => {
      if (!prev) return prev
      const next = structuredClone(prev)
      next.categories.splice(categoryIndex, 1)
      return next
    })
    setProductImageDrafts({})
  }

  const addCategory = () => {
    setPlan((prev) => ({
      summary: prev?.summary,
      categories: [...(prev?.categories || []), { name: 'Nova categoria', products: [] }],
    }))
    setProductImageDrafts({})
  }

  const addProduct = (categoryIndex: number) => {
    setPlan((prev) => {
      if (!prev) return prev
      const next = structuredClone(prev)
      next.categories[categoryIndex]?.products.push({
        name: 'Novo produto',
        description: '',
        isBuildYourOwn: false,
      })
      return next
    })
    setProductImageDrafts({})
  }

  const generatePlanFromPrompt = async (aiPrompt: string) => {
    setGenerating(true)
    try {
      const response = await fetch('/api/ai/menu-chat-builder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate',
          prompt: aiPrompt,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data?.error || 'Não foi possível gerar o plano com IA.')
      }
      const nextPlan = (data.plan || null) as MenuPlan | null
      const hadExistingPlan = Boolean(plan?.categories?.length)
      const mergedPlan = mergePlans(plan, nextPlan)

      setPlan(mergedPlan)
      if (!hadExistingPlan) {
        setProductImageDrafts({})
      }
      setShowAdvancedEditor(false)
      setShowSuggestionModal(false)
      setSuggestionModalMinimized(false)
      setGuidedFlow((prev) => ({ ...prev, step: 'done' }))
      setImageFlowEnabled(false)
      setImageFlowCurrentKey(null)
      setImageFlowCompleted(false)

      const generatedCategories = nextPlan?.categories?.length || 0
      const generatedProducts =
        nextPlan?.categories?.reduce((sum, category) => sum + (category.products?.length || 0), 0) || 0
      await assistantReplySequence([
        `Perfeito! Montei uma proposta inicial com ${generatedCategories} categoria(s) e ${generatedProducts} produto(s).`,
        'Revise, simule o impacto e depois clique em "Criar no cardápio".',
      ])
      toast({
        title: 'Plano gerado com IA',
        description: 'Revise e ajuste antes de salvar no cardápio.',
        variant: 'success',
      })
      const missing = collectMissingPrices(mergedPlan)
      if (missing.length > 0) {
        await assistantReplySequence([
          `Antes de continuar, preciso confirmar ${missing.length} preço(s).`,
          'Preencha os campos pendentes logo abaixo para continuar.',
        ])
        toast({
          title: 'Faltam preços para confirmar',
          description: `Responda ${missing.length} pergunta(s) de preço para continuar.`,
          variant: 'destructive',
        })
      }
      if (mergedPlan?.categories?.length) {
        await startImageFlow()
      }
    } catch (error: any) {
      appendMessage(
        'status',
        `Não consegui gerar agora: ${error?.message || 'erro inesperado'}. Pode tentar novamente em instantes.`
      )
      toast({
        title: 'Falha ao gerar plano',
        description: error?.message || 'Erro inesperado na geração.',
        variant: 'destructive',
      })
    } finally {
      setGenerating(false)
    }
  }

  const resolveCorrectionChoice = (value: string): 'original' | 'corrected' | null => {
    if (/^(1|original|manter|manter original|como digitei)$/i.test(value)) return 'original'
    if (/^(2|corrigido|usar corrigido|corrigir|pode corrigir)$/i.test(value)) return 'corrected'
    return null
  }

  const resolvePlanReviewChoice = (value: string): 'confirm' | 'adjust' | null => {
    if (/^(1|confirmar|confirmo|ok|pode gerar|gerar)$/i.test(value)) return 'confirm'
    if (/^(2|ajustar|corrigir|acrescentar|complementar)$/i.test(value)) return 'adjust'
    return null
  }

  const continueCategoryProductsFlow = async (
    categoryName: string,
    productsText: string,
    movedLinesByCategory?: Record<string, string[]>
  ) => {
    const updatedCategoryProducts = { ...guidedFlow.categoryProducts }

    for (const [targetCategory, lines] of Object.entries(movedLinesByCategory || {})) {
      updatedCategoryProducts[targetCategory] = appendLinesToCategoryText(
        updatedCategoryProducts[targetCategory],
        lines
      )
    }
    updatedCategoryProducts[categoryName] = productsText

    if (guidedFlow.currentCategoryIndex < guidedFlow.categories.length - 1) {
      const nextIndex = guidedFlow.currentCategoryIndex + 1
      setGuidedFlow((prev) => ({
        ...prev,
        categoryProducts: updatedCategoryProducts,
        currentCategoryIndex: nextIndex,
      }))
      const nextCategoryName = guidedFlow.categories[nextIndex]
      const prefilledCount = splitProductLines(updatedCategoryProducts[nextCategoryName] || '').length
      await assistantReplySequence([
        `Perfeito, categoria "${categoryName}" anotada.`,
        prefilledCount > 0
          ? `Já adicionei ${prefilledCount} item(ns) sugerido(s) em "${nextCategoryName}". Você pode complementar agora.`
          : `Agora digite os produtos da categoria "${nextCategoryName}" com preço ao lado.`,
      ])
      return
    }

    const completedFlow: GuidedFlowState = {
      ...guidedFlow,
      categoryProducts: updatedCategoryProducts,
      step: 'done',
    }
    setGuidedFlow(completedFlow)
    const previewText = buildGuidedFlowPreview(completedFlow)
    const builtPrompt = buildGuidedPrompt(completedFlow)
    setPendingConfirmation({
      kind: 'guidedPlanReview',
      basePrompt: builtPrompt,
      previewText,
      awaitingAdjustments: false,
      adjustments: [],
    })
    await assistantReplySequence([
      'Excelente! Recebi todas as categorias.',
      `Entendi assim:\n${previewText}`,
      'Se estiver certo, responda "1" para confirmar. Se quiser ajustar ou acrescentar algo, responda "2".',
    ])
  }

  const handlePromptSubmit = async (overrideContent?: string) => {
    if (voiceListening && speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop()
      } catch {
        // ignore
      }
      setVoiceListening(false)
    }
    const content = (overrideContent ?? prompt).trim()
    if (content.length < 2 && !pendingCorrection && !pendingConfirmation) return

    setMessages((prev) => [
      ...prev,
      {
        id: `user-${Date.now()}`,
        role: 'user',
        text: content,
      },
    ])
    setPrompt('')

    if (pendingCorrection) {
      const choice = resolveCorrectionChoice(content)
      if (!choice) {
        await assistantReplySequence([
          'Me confirme com "1" para manter original ou "2" para usar o corrigido.',
        ])
        return
      }

      if (pendingCorrection.kind === 'categories') {
        const selectedCategories =
          choice === 'corrected'
            ? pendingCorrection.correctedCategories
            : pendingCorrection.originalCategories
        setPendingCorrection(null)
        setGuidedFlow((prev) => ({
          ...prev,
          step: 'categoryProducts',
          menuScope: pendingCorrection.menuScopeInput,
          categories: selectedCategories,
          currentCategoryIndex: 0,
        }))
        await assistantReplySequence([
          choice === 'corrected'
            ? `Perfeito! Vou usar: ${selectedCategories.join(', ')}.`
            : 'Sem problema, vou manter como você digitou.',
          `Agora digite os produtos da categoria "${selectedCategories[0]}" com preço ao lado.\nExemplo: Calabresa - 39,90 | Marguerita - 42,90.`,
        ])
        return
      }

      const finalProductsText =
        choice === 'corrected' ? pendingCorrection.correctedText : pendingCorrection.originalText
      const selectedModeText =
        choice === 'corrected'
          ? `Vou usar a versão corrigida para "${pendingCorrection.categoryName}".`
          : `Certo, vou manter o texto original da categoria "${pendingCorrection.categoryName}".`
      const movedLines =
        choice === 'corrected' ? pendingCorrection.movedLinesByCategory || {} : {}
      const moveSummary = choice === 'corrected' ? pendingCorrection.moveSummary || [] : []
      setPendingCorrection(null)
      await assistantReplySequence([selectedModeText, ...moveSummary])
      await continueCategoryProductsFlow(
        pendingCorrection.categoryName,
        finalProductsText,
        movedLines
      )
      return
    }

    if (pendingConfirmation?.kind === 'guidedPlanReview') {
      if (!pendingConfirmation.awaitingAdjustments) {
        const decision = resolvePlanReviewChoice(content)
        if (!decision) {
          await assistantReplySequence([
            'Me confirme com "1" para gerar a proposta ou "2" para ajustar/acrescentar algo.',
          ])
          return
        }
        if (decision === 'confirm') {
          const promptWithAdjustments = buildPromptWithAdjustments(
            pendingConfirmation.basePrompt,
            pendingConfirmation.adjustments
          )
          setPendingConfirmation(null)
          await assistantReplySequence([
            'Perfeito! Vou gerar a proposta com base no que você confirmou.',
          ])
          await generatePlanFromPrompt(promptWithAdjustments)
          return
        }
        setPendingConfirmation((prev) =>
          prev ? { ...prev, awaitingAdjustments: true } : prev
        )
        await assistantReplySequence([
          'Perfeito. Me diga o que ficou faltando ou o que você quer ajustar.',
          'Exemplo: "adicionar categoria de sobremesas", "trocar preço do X-Bacon para 27,90", "incluir extras obrigatórios".',
        ])
        return
      }

      const nextAdjustments = [...pendingConfirmation.adjustments, content]
      const adjustmentLines = nextAdjustments.map((item, index) => `${index + 1}. ${item}`).join('\n')
      setPendingConfirmation((prev) =>
        prev
          ? {
              ...prev,
              adjustments: nextAdjustments,
              awaitingAdjustments: false,
            }
          : prev
      )
      await assistantReplySequence([
        `Anotei este(s) ajuste(s):\n${adjustmentLines}`,
        'Se agora estiver certo, responda "1" para gerar. Se quiser ajustar mais, responda "2".',
      ])
      return
    }

    if (imageFlowEnabled && currentImageTarget) {
      if (/^(pular|proximo|próximo|skip)$/i.test(content)) {
        await assistantReplySequence([
          `Tudo bem, vou pular "${currentImageTarget.productName}" por agora.`,
        ])
        await advanceImageFlow(currentImageTarget.key)
        return
      }
    }

    if (/^reiniciar fluxo$/i.test(content)) {
      setPlan(null)
      setProductImageDrafts({})
      setGuidedFlow(buildInitialFlowState(chatMode))
      setPendingCorrection(null)
      setPendingConfirmation(null)
      setImageFlowCurrentKey(null)
      setImageFlowEnabled(false)
      setImageFlowCompleted(false)
      clearDraft()
      await assistantReplySequence(
        chatMode === 'assist'
          ? [
              'Contexto reiniciado.',
              'Me diga o ajuste que você quer fazer no cardápio (nova categoria, novos itens, reorganização, etc.).',
            ]
          : [
              'Fluxo reiniciado.',
              'Primeiro passo: digite o tipo da sua loja (ex.: hamburgueria, pizzaria, conveniência, distribuidora).',
            ]
      )
      return
    }

    if (chatMode === 'assist') {
      const assistBasePrompt =
        `A loja já possui cardápio ativo. Interprete o pedido abaixo como ajustes/incrementos e proponha categorias/produtos adicionais conforme solicitado.\n\nPedido: ${content}`
      const assistPreview = buildAssistPreview(content)
      setPendingConfirmation({
        kind: 'guidedPlanReview',
        basePrompt: assistBasePrompt,
        previewText: assistPreview,
        awaitingAdjustments: false,
        adjustments: [],
      })
      await assistantReplySequence([
        `Entendi assim:\n${assistPreview}`,
        'Se estiver certo, responda "1" para confirmar. Se quiser ajustar ou acrescentar algo, responda "2".',
      ])
      return
    }

    if (guidedFlow.step === 'storeType') {
      setGuidedFlow((prev) => ({ ...prev, step: 'menuScope', storeType: content }))
      await assistantReplySequence([
        `Show! Entendi que sua loja é "${content}".`,
        'Agora me diga o que você vende para montarmos categorias/menu. Exemplo: "Trabalhamos com pizzas, bebidas e sobremesas".',
      ])
      return
    }

    if (guidedFlow.step === 'menuScope') {
      const categories = extractCategoryNamesFromText(content)
      if (!categories.length) {
        await assistantReplySequence([
          'Perfeito. Agora me passe as categorias separadas por vírgula para eu organizar a próxima etapa.',
          'Exemplo: Pizzas tradicionais, Pizzas especiais, Bebidas, Sobremesas.',
        ])
        return
      }
      const correctedCategories = normalizeCategoryNames(categories)
      if (JSON.stringify(categories) !== JSON.stringify(correctedCategories)) {
        setPendingCorrection({
          kind: 'categories',
          menuScopeInput: content,
          originalCategories: categories,
          correctedCategories,
        })
        await assistantReplySequence([
          `Detectei nomes que posso padronizar.\nOriginal: ${categories.join(', ')}\nSugerido: ${correctedCategories.join(', ')}`,
          'Responda "1" para manter original ou "2" para usar o corrigido.',
        ])
        return
      }
      setGuidedFlow((prev) => ({
        ...prev,
        step: 'categoryProducts',
        menuScope: content,
        categories: correctedCategories,
        currentCategoryIndex: 0,
      }))
      await assistantReplySequence([
        `Ótimo! Identifiquei ${correctedCategories.length} categoria(s): ${correctedCategories.join(', ')}.`,
        `Agora digite os produtos da categoria "${correctedCategories[0]}" com preço ao lado.\nExemplo: Calabresa - 39,90 | Marguerita - 42,90.`,
      ])
      return
    }

    if (guidedFlow.step === 'categoryProducts') {
      const currentCategoryName = guidedFlow.categories[guidedFlow.currentCategoryIndex]
      if (!currentCategoryName) {
        setGuidedFlow((prev) => ({ ...prev, step: 'done' }))
        return
      }
      const correctedProductsText = normalizeProductEntriesText(content)
      const correctedLines = splitProductLines(correctedProductsText)
      const linesToKeepInCurrentCategory: string[] = []
      const movedLinesByCategory: Record<string, string[]> = {}
      const moveSummary: string[] = []

      for (const line of correctedLines) {
        const productName = extractProductNameFromLine(line)
        const suggestedCategory = suggestCategoryForProduct(
          productName,
          guidedFlow.categories,
          currentCategoryName
        )
        if (suggestedCategory && suggestedCategory !== currentCategoryName) {
          if (!movedLinesByCategory[suggestedCategory]) movedLinesByCategory[suggestedCategory] = []
          movedLinesByCategory[suggestedCategory].push(line)
          moveSummary.push(`Sugestão: mover "${productName}" para "${suggestedCategory}".`)
        } else {
          linesToKeepInCurrentCategory.push(line)
        }
      }

      const hasMovedSuggestions = Object.keys(movedLinesByCategory).length > 0
      const correctedCurrentText = linesToKeepInCurrentCategory.join('\n')
      if (content.trim() !== correctedProductsText.trim() || hasMovedSuggestions) {
        const suggestedText = correctedCurrentText || '(sem itens nessa categoria após a sugestão de organização)'
        setPendingCorrection({
          kind: 'categoryProducts',
          categoryName: currentCategoryName,
          originalText: content,
          correctedText: suggestedText,
          movedLinesByCategory,
          moveSummary,
        })
        await assistantReplySequence([
          `Sugestão para "${currentCategoryName}":\nOriginal: ${content}\nSugerido: ${suggestedText}`,
          ...moveSummary,
          'Responda "1" para manter original ou "2" para usar o corrigido.',
        ])
        return
      }

      await continueCategoryProductsFlow(currentCategoryName, correctedProductsText)
      return
    }

    await generatePlanFromPrompt(content)
  }

  handlePromptSubmitRef.current = handlePromptSubmit

  useEffect(() => {
    if (!voiceSubmitMessage) return
    void handlePromptSubmitRef.current(voiceSubmitMessage)
    setVoiceSubmitMessage(null)
  }, [voiceSubmitMessage])

  const applyPlan = async () => {
    if (!plan || !plan.categories.length) {
      toast({
        title: 'Nada para salvar',
        description: 'Gere um plano com IA antes de confirmar.',
        variant: 'destructive',
      })
      return
    }
    if (!hasValidSimulation) {
      toast({
        title: 'Simule antes de salvar',
        description: 'Execute a simulação para revisar o impacto antes de criar no cardápio.',
        variant: 'destructive',
      })
      return
    }
    if (hasMissingPrices) {
      toast({
        title: 'Ainda faltam preços',
        description: 'Responda as perguntas de preço da IA antes de criar no cardápio.',
        variant: 'destructive',
      })
      return
    }

    setSaving(true)
    try {
      const response = await fetch('/api/ai/menu-chat-builder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'apply',
          plan,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data?.error || 'Não foi possível salvar no cardápio.')
      }
      await assistantReplySequence([
        `Pronto! Cardápio criado com sucesso ✅ (${data?.created?.categories ?? 0} categorias e ${data?.created?.products ?? 0} produtos).`,
        'Agora você pode revisar os itens em Produtos e ajustar as fotos.',
      ])
      toast({
        title: 'Cardápio criado com sucesso',
        description: `Categorias: ${data?.created?.categories ?? 0} • Produtos: ${data?.created?.products ?? 0}`,
        variant: 'success',
      })
      const createdProducts = Array.isArray(data?.created?.productsList)
        ? (data.created.productsList as CreatedProductSummary[])
        : []
      await attachDraftImagesToCreatedProducts(createdProducts)
      setPlan(null)
      setPrompt('')
      setChatMode('assist')
      setGuidedFlow(buildInitialFlowState('assist'))
      setPendingCorrection(null)
      setPendingConfirmation(null)
      setImageFlowCurrentKey(null)
      setImageFlowEnabled(false)
      setImageFlowCompleted(false)
      clearDraft()
      onApplied?.()
    } catch (error: any) {
      appendMessage('status', `Não consegui salvar no cardápio agora: ${error?.message || 'erro inesperado'}.`)
      toast({
        title: 'Falha ao salvar no cardápio',
        description: error?.message || 'Erro inesperado ao aplicar plano.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const simulatePlan = async () => {
    if (!plan || !plan.categories.length) {
      toast({
        title: 'Nada para simular',
        description: 'Gere um plano com IA antes de simular.',
        variant: 'destructive',
      })
      return
    }
    if (hasMissingPrices) {
      toast({
        title: 'Faltam preços para simular',
        description: 'Preencha os preços pendentes que a IA perguntou e tente novamente.',
        variant: 'destructive',
      })
      return
    }

    setSimulating(true)
    try {
      const response = await fetch('/api/ai/menu-chat-builder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'simulate',
          plan,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data?.error || 'Falha ao simular impacto.')
      }
      setSimulation(data?.simulation || null)
      setLastSimulatedSignature(planSignature)
      await assistantReplySequence([
        'Simulação concluída! Revise o impacto.',
        'Se estiver tudo certo, clique em "Criar no cardápio".',
      ])
      toast({
        title: 'Simulação concluída',
        description: 'Confira o impacto e confirme a criação quando estiver pronto.',
        variant: 'success',
      })
    } catch (error: any) {
      appendMessage('status', `Erro na simulação: ${error?.message || 'não foi possível simular agora'}.`)
      toast({
        title: 'Erro na simulação',
        description: error?.message || 'Não foi possível simular agora.',
        variant: 'destructive',
      })
    } finally {
      setSimulating(false)
    }
  }

  const attachDraftImagesToCreatedProducts = async (createdList: CreatedProductSummary[]) => {
    if (!plan || !createdList.length || Object.keys(productImageDrafts).length === 0) return

    const idByName = new Map<string, string>()
    for (const item of createdList) {
      idByName.set(`${normalizeKey(item.categoryName)}::${normalizeKey(item.name)}`, item.id)
    }

    const updates: Array<{ id: string; image: string }> = []
    plan.categories.forEach((category, categoryIndex) => {
      category.products.forEach((product, productIndex) => {
        const image = productImageDrafts[draftKey(categoryIndex, productIndex)]
        if (!image) return
        const id = idByName.get(`${normalizeKey(category.name)}::${normalizeKey(product.name)}`)
        if (id) updates.push({ id, image })
      })
    })

    if (updates.length === 0) return

    await Promise.allSettled(
      updates.map(async ({ id, image }) => {
        const productResponse = await fetch(`/api/products/${id}`)
        const productData = await productResponse.json().catch(() => ({}))
        if (!productResponse.ok || !productData?.product) return
        await fetch(`/api/products/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...productData.product,
            image,
          }),
        })
      })
    )

    toast({
      title: 'Fotos opcionais aplicadas',
      description: `${updates.length} imagem(ns) vinculada(s) aos produtos criados.`,
      variant: 'success',
    })
    setProductImageDrafts({})
  }

  return (
    <div className="relative flex h-[calc(100dvh-210px)] min-h-[28rem] sm:min-h-[34rem] flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto px-2 py-2 sm:px-4 sm:py-3">
        <div className="space-y-2">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`max-w-[92%] whitespace-pre-line rounded-2xl px-3 py-2 text-sm ${
                msg.role === 'user'
                  ? 'ml-auto bg-gradient-to-r from-indigo-500 to-blue-600 text-white shadow-md'
                  : msg.role === 'status'
                    ? 'bg-amber-950/40 border border-amber-800/70 text-amber-200'
                    : 'bg-slate-800 text-slate-100 border border-slate-700'
              }`}
            >
              {msg.text}
            </div>
          ))}
          {assistantTyping || generating ? (
            <div className="max-w-[70%] rounded-2xl px-3 py-2 text-sm bg-slate-800 text-slate-200 border border-slate-700 inline-flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              IA está digitando...
            </div>
          ) : null}
          <div ref={messagesEndRef} />
        </div>
      </div>

      <div className="border-t border-slate-800 bg-slate-950/70 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-3">
        <div className="mb-2 flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-slate-300 hover:text-white hover:bg-slate-800"
            onClick={clearSavedDraftAndReset}
          >
            Apagar rascunho
          </Button>
        </div>
        {plan ? (
          <div className="mb-2 rounded-xl border border-slate-700 bg-slate-900/70 p-2.5">
            <p className="text-xs text-slate-300">
              Proposta em andamento: {totals.categories} categoria(s) • {totals.products} produto(s)
            </p>
            {hasMissingPrices ? (
              <p className="mt-1 text-xs text-amber-300">
                Ainda faltam preços para concluir. Peça no chat para a IA completar valores pendentes.
              </p>
            ) : null}
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={simulatePlan}
                disabled={simulating || saving || hasMissingPrices}
              >
                {simulating ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Simulando...
                  </>
                ) : (
                  'Simular impacto'
                )}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={applyPlan}
                disabled={saving || simulating || !hasValidSimulation || hasMissingPrices}
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4 mr-2" />
                    Criar no cardápio
                  </>
                )}
              </Button>
            </div>
          </div>
        ) : null}
        {imageFlowEnabled && currentImageTarget ? (
          <div className="mb-2 rounded-xl border border-slate-700 bg-slate-900/80 p-2 sm:p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-300">
              Foto opcional do produto
            </p>
            <p className="text-sm text-slate-100 mt-1">
              {currentImageTarget.productName}
              <span className="text-slate-400"> • {currentImageTarget.categoryName}</span>
            </p>
            <div className="mt-2">
              <ImageUpload
                value={productImageDrafts[currentImageTarget.key] || null}
                onChange={(url) =>
                  updateDraftImage(
                    currentImageTarget.categoryIndex,
                    currentImageTarget.productIndex,
                    url
                  )
                }
                type="product"
                label="Enviar imagem ou colar URL"
              />
            </div>
            <div className="mt-2 flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void advanceImageFlow(currentImageTarget.key)}
              >
                Pular este produto
              </Button>
            </div>
          </div>
        ) : null}
        {pendingConfirmation?.kind === 'guidedPlanReview' && !pendingConfirmation.awaitingAdjustments ? (
          <div className="mb-2 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={generating}
              className="rounded-full border-emerald-600/70 bg-emerald-900/20 text-emerald-200 shadow-[0_0_0_1px_rgba(16,185,129,0.15)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-emerald-900/40 animate-[pulse_2.2s_ease-in-out_infinite]"
              onClick={() => void handlePromptSubmit('1')}
            >
              <CheckCircle2 className="mr-1 h-4 w-4" />
              Confirmar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={generating}
              className="rounded-full border-amber-600/70 bg-amber-900/20 text-amber-200 shadow-[0_0_0_1px_rgba(245,158,11,0.15)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-amber-900/40"
              onClick={() => void handlePromptSubmit('2')}
            >
              <PencilLine className="mr-1 h-4 w-4" />
              Ajustar
            </Button>
          </div>
        ) : null}
        <div className="flex flex-col gap-2 rounded-xl border border-slate-700 bg-slate-950/70 p-2 sm:flex-row sm:items-end">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void handlePromptSubmit()
              }
            }}
            placeholder={
              chatMode === 'assist'
                ? 'Descreva o ajuste que quer fazer no cardápio (novos itens, categorias, reorganização...)'
                : 'Descreva sua loja e o tipo de cardápio que quer montar...'
            }
            rows={3}
            className="w-full flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
          <div className="flex flex-row sm:flex-col items-center justify-end gap-2">
            {voiceSupported ? (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={generating}
                onMouseDown={() => startVoiceInput()}
                onMouseUp={() => releaseVoiceInput()}
                onMouseLeave={() => releaseVoiceInput()}
                onTouchStart={(event) => {
                  event.preventDefault()
                  startVoiceInput()
                }}
                onTouchEnd={(event) => {
                  event.preventDefault()
                  releaseVoiceInput()
                }}
                onTouchCancel={(event) => {
                  event.preventDefault()
                  releaseVoiceInput()
                }}
                className={`h-9 w-9 border border-slate-600 bg-slate-800 text-slate-100 ${
                  voiceListening
                    ? 'border-rose-500 bg-rose-950/30 text-rose-300 hover:bg-rose-950/50'
                    : 'hover:bg-slate-700'
                }`}
                title={voiceListening ? 'Solte para enviar' : 'Segure para falar'}
                aria-label={voiceListening ? 'Solte para enviar' : 'Segure para falar'}
              >
                <Mic className="h-5 w-5 stroke-[2.4]" />
              </Button>
            ) : null}
            <Button
              type="button"
              size="icon"
              onClick={() => void handlePromptSubmit()}
              disabled={generating}
              className="h-9 w-9 bg-gradient-to-r from-indigo-500 to-blue-600 text-white hover:from-indigo-600 hover:to-blue-700"
              title="Enviar"
              aria-label="Enviar"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-5 w-5 text-white stroke-[2.4]" />
              )}
            </Button>
          </div>
        </div>
      </div>

      {plan && suggestionModalMinimized && (
        <div className="fixed right-4 top-24 z-[80] w-[min(25rem,calc(100%-2rem))] rounded-xl border border-slate-700 bg-slate-900/95 p-3 shadow-2xl backdrop-blur">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm text-slate-100">
              <p className="font-semibold">Sugestão da IA pronta</p>
              <p className="text-xs text-slate-400">
                {totals.categories} categoria(s) • {totals.products} produto(s)
              </p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => setSuggestionModalMinimized(false)}>
              <Maximize2 className="h-4 w-4 mr-1" />
              Abrir revisão
            </Button>
          </div>
        </div>
      )}

      {plan && showSuggestionModal && !suggestionModalMinimized && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/55 p-2 sm:p-4 backdrop-blur-[1px]">
          <div className="flex h-[min(86vh,46rem)] sm:h-[min(80vh,46rem)] w-full max-w-4xl flex-col rounded-2xl border border-slate-700 bg-slate-900/95 shadow-2xl backdrop-blur">
            <div className="flex items-center justify-between gap-3 border-b border-slate-700 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-white">Sugestão da IA</p>
                <p className="text-xs text-slate-400">
                  {totals.categories} categoria(s) • {totals.products} produto(s)
                </p>
              </div>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setSuggestionModalMinimized(true)}>
                  <Minus className="h-4 w-4 mr-1" />
                  Minimizar
                </Button>
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
              {!hasValidSimulation && (
                <div className="rounded-md border border-amber-800/70 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                  Simule o impacto antes de salvar. Se editar qualquer campo, será necessário simular novamente.
                </div>
              )}
              {simulation && hasValidSimulation && (
                <div className="rounded-md border border-emerald-800/70 bg-emerald-950/30 px-3 py-2 text-xs sm:text-sm text-emerald-200 space-y-1">
                  <p className="font-semibold">Simulação sem salvar</p>
                  <p>
                    Vai criar: {simulation.willCreate.categories} categorias • {simulation.willCreate.products} produtos •{' '}
                    {simulation.willCreate.variants} variações • {simulation.willCreate.extras} extras
                  </p>
                  <p>
                    Já existentes detectados: {simulation.matchedExisting.categories} categorias •{' '}
                    {simulation.matchedExisting.products} produtos
                  </p>
                  {simulation.warnings?.slice(0, 3).map((warning, idx) => (
                    <p key={`warning-${idx}`} className="text-amber-300">
                      - {warning}
                    </p>
                  ))}
                </div>
              )}

              {hasMissingPrices && (
                <div className="rounded-lg border border-rose-800/70 bg-rose-950/30 p-3 space-y-3">
                  <div className="flex items-center gap-2">
                    <Bot className="h-4 w-4 text-rose-300" />
                    <p className="text-sm font-semibold text-rose-200">
                      Antes de continuar, preciso desses preços:
                    </p>
                  </div>
                  <div className="space-y-2">
                    {missingPrices.map((item) => (
                      <div
                        key={`missing-price-${item.categoryIndex}-${item.productIndex}-${item.field}`}
                        className="rounded-md border border-rose-800/70 bg-slate-900 p-2"
                      >
                        <p className="text-xs text-slate-200 mb-2">{item.question}</p>
                        <Input
                          value={formatPriceFieldForInput(item.currentValue)}
                          onChange={(e) =>
                            updateProduct(item.categoryIndex, item.productIndex, item.field, e.target.value)
                          }
                          placeholder="Ex.: 24.90"
                          inputMode="decimal"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {!showAdvancedEditor ? (
                <div className="rounded-lg border border-dashed border-slate-700 bg-slate-900/50 p-4 text-sm">
                  <p className="font-semibold text-slate-100 mb-2">Revisão rápida opcional</p>
                  <p className="text-slate-300 mb-3">
                    Edite itens, adicione novos produtos manualmente e inclua foto opcional antes de salvar.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowAdvancedEditor(true)}
                    className="border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
                  >
                    Abrir revisão
                  </Button>
                </div>
              ) : null}

              {showAdvancedEditor &&
                plan.categories.map((category, categoryIndex) => (
                  <div
                    key={`cat-${categoryIndex}`}
                    className="rounded-xl border border-slate-700 bg-slate-900/70 p-3 sm:p-4"
                  >
                    <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <Input
                        value={category.name}
                        onChange={(e) => updateCategory(categoryIndex, 'name', e.target.value)}
                        placeholder="Nome da categoria"
                        className="sm:col-span-2"
                      />
                      <div className="flex gap-2">
                        <Button type="button" variant="outline" className="flex-1" onClick={() => addProduct(categoryIndex)}>
                          <Plus className="h-4 w-4 mr-1" />
                          Produto
                        </Button>
                        <Button type="button" variant="destructive" onClick={() => removeCategory(categoryIndex)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {category.products.map((product, productIndex) => (
                        <div
                          key={`prod-${categoryIndex}-${productIndex}`}
                          className="rounded-lg border border-slate-700 p-3 bg-slate-950/40 space-y-2"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <Input
                              value={product.name}
                              onChange={(e) => updateProduct(categoryIndex, productIndex, 'name', e.target.value)}
                              placeholder="Produto"
                            />
                            <Input
                              value={
                                product.isBuildYourOwn
                                  ? formatPriceFieldForInput(product.buildYourOwnBasePrice)
                                  : formatPriceFieldForInput(product.price)
                              }
                              onChange={(e) =>
                                updateProduct(
                                  categoryIndex,
                                  productIndex,
                                  product.isBuildYourOwn ? 'buildYourOwnBasePrice' : 'price',
                                  e.target.value
                                )
                              }
                              placeholder={product.isBuildYourOwn ? 'Preço base' : 'Preço'}
                              inputMode="decimal"
                            />
                            <Button type="button" variant="outline" onClick={() => removeProduct(categoryIndex, productIndex)}>
                              <Trash2 className="h-4 w-4 mr-1" />
                              Remover
                            </Button>
                          </div>

                          <Input
                            value={product.description || ''}
                            onChange={(e) => updateProduct(categoryIndex, productIndex, 'description', e.target.value)}
                            placeholder="Descrição (opcional)"
                          />

                          <div>
                            <p className="text-[11px] uppercase tracking-wider text-slate-400 mb-1">
                              Foto opcional do produto
                            </p>
                            <ImageUpload
                              value={productImageDrafts[draftKey(categoryIndex, productIndex)] || null}
                              onChange={(url) => updateDraftImage(categoryIndex, productIndex, url)}
                              type="product"
                              label="Adicionar foto (opcional)"
                            />
                          </div>

                          {isProductMissingPrice(product) ? (
                            <span className="inline-flex items-center rounded-full bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 px-2 py-0.5 text-xs font-medium">
                              Preço pendente
                            </span>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
            </div>

            <div className="border-t border-slate-700 p-3">
              <div className="flex flex-wrap gap-2">
                {showAdvancedEditor ? (
                  <>
                    <Button type="button" variant="outline" onClick={addCategory}>
                      <Plus className="h-4 w-4 mr-1" />
                      Categoria manual
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setShowAdvancedEditor(false)}>
                      Fechar revisão
                    </Button>
                  </>
                ) : null}
                <Button type="button" variant="outline" onClick={simulatePlan} disabled={simulating || saving || hasMissingPrices}>
                  {simulating ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Simulando...
                    </>
                  ) : (
                    'Simular impacto'
                  )}
                </Button>
                <Button type="button" onClick={applyPlan} disabled={saving || simulating || !hasValidSimulation || hasMissingPrices}>
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4 mr-2" />
                      Criar no cardápio
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

