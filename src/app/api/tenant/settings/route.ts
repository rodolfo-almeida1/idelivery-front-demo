import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { URLS } from '@/lib/constants/domains'
import { createBotClient } from '@/lib/whatsapp/bot-client'
import { buildStoreAddress, geocodeAddress, hasStoreCoordinates } from '@/lib/delivery/geocode-address'
import { parsePrintDevices, syncLegacyPrinterFields } from '@/lib/print/printer-devices'
import { guardPresencialSettingsUpdate } from '@/lib/subscriptions/guard-presencial-settings'
import { guardWhatsAppAgentSettingsUpdate } from '@/lib/subscriptions/guard-whatsapp-agent-settings'
import { parseMenuWelcomePopupSettings } from '@/lib/menu/menu-welcome-popup'
import {
  getTenantCapabilities,
  planCapabilityErrorResponse,
} from '@/lib/subscriptions/tenant-capabilities'

const DEFAULT_BOT_URL = URLS.BOT // https://bot.idelivery.app

const ALLOWED_KEYS = [
  'name',
  'unitName',
  'brandArticlePreposition',
  'email',
  'phone',
  'document',
  'storeStreet',
  'storeNumber',
  'storeComplement',
  'storeNeighborhood',
  'storeCity',
  'storeState',
  'storeZipCode',
  'menuShowStoreAddress',
  'menuShowScheduleOption',
  'menuHideZeroPrices',
  'menuShowProductImages',
  'menuWelcomePopupSettings',
  'salgateriaPartyOrderingEnabled',
  'salgateriaRetailLabel',
  'salgateriaPartyLabel',
  'salgateriaChoiceTitle',
  'salgateriaChoiceSubtitle',
  'salgateriaRetailDescription',
  'salgateriaPartyDescription',
  'salgateriaRetailImage',
  'salgateriaPartyImage',
  'salgateriaPartyMinUnits',
  'salgateriaFestaMinQuantity',
  'salgateriaFestaQuantityStep',
  'salgateriaPartyOutsideHoursEnabled',
  'salgateriaPartyMinLeadMinutes',
  'salgateriaClosedHoursMinUnitsEnabled',
  'salgateriaWholesaleWizardEnabled',
  'salgateriaPartyPartialPaymentEnabled',
  'salgateriaContactCardEnabled',
  'salgateriaContactPhone',
  'salgateriaContactLabel',
  'salgateriaContactDescription',
  'salgateriaContactAction',
  'salgateriaContactWindows',
  'logo',
  'minOrderValue',
  'freeDeliveryMinOrderValue',
  'defaultEstimatedDeliveryMinutes',
  'defaultEstimatedPickupMinutes',
  'deliveryEnabled',
  'deliveryCalculationMode',
  'storeLatitude',
  'storeLongitude',
  'deliveryVerifyAddress',
  'checkoutAddressMapEnabled',
  'deliveryRuralEnabled',
  'driverProofRequired',
  'driverPoolEnabled',
  'pickupEnabled',
  'primaryColor',
  'secondaryColor',
  'menuTheme',
  'menuHeaderStyle',
  'menuHeaderShowStoreName',
  'buttonColor',
  'businessType',
  'menuBackgroundImage',
  'menuHeaderBackgroundImage',
  'menuHeaderBackgroundImageMobile',
  'whatsappEnabled',
  'whatsappWebhookUrl',
  'whatsappBotActive',
  'whatsappAgentName',
  'whatsappAgentAvatar',
  'whatsappAgentPersonality',
  'whatsappEmojiUsage',
  'whatsappObjectivePersonality',
  'whatsappAudioResponses',
  'whatsappMenuLinkAsButton',
  'whatsappAdvancedPersonality',
  'whatsappAdvancedPersonalityText',
  'paymentMode',
  'platformCommission',
  'directPixKey',
  'manualPixSendKeyViaWhatsApp',
  'cardPaymentAtDelivery',
  'thermalPrinterEnabled',
  'thermalPrinterIP',
  'thermalPaperWidth',
  'kitchenThermalPrinterEnabled',
  'kitchenThermalPrinterIP',
  'printChannel',
  'printAssistantEnabled',
  'printDevices',
  'receiptShowCnpj',
  'receiptShowCategory',
  'receiptShowDescription',
  'receiptPizzaDisplayMode',
  'receiptAddonQuantityMode',
  'autoConfirmOrders',
  'kitchenEnabled',
  'kitchenMode',
  'printOnKitchen',
  'printOnConfirm',
  'presencialEnabled',
  'presencialModoBalcao',
  'presencialEnviarCozinha',
  'presencialImprimirComanda',
  'presencialGarcomEnabled',
  'presencialGarcomEnviarCozinha',
  'presencialGarcomNotificarPainel',
  'presencialGarcomPushScope',
  'presencialQrExigeMesaAberta',
  'presencialQrEnviaCozinhaAutomatico',
  'presencialQrEnvioCozinhaPorCategoria',
  'presencialQrEnviaBarAutomatico',
  'presencialQrPermitePersonalizar',
  'presencialBarEnabled',
  'presencialGarcomEnviarBar',
] as const

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    let tenant: Record<string, unknown> | null
    try {
      tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          id: true,
          name: true,
          unitName: true,
          brandArticlePreposition: true,
          subscriptionPlan: true,
          subscriptionTier: true,
          subscriptionBillingCycle: true,
          subscriptionEnds: true,
          isBlocked: true,
          storePaused: true,
          blockedReason: true,
          slug: true,
          subdomain: true,
          email: true,
          phone: true,
          document: true,
          storeStreet: true,
          storeNumber: true,
          storeComplement: true,
          storeNeighborhood: true,
          storeCity: true,
          storeState: true,
          storeZipCode: true,
          menuShowStoreAddress: true,
          menuShowScheduleOption: true,
          menuHideZeroPrices: true,
          menuShowProductImages: true,
          menuWelcomePopupSettings: true,
          salgateriaPartyOrderingEnabled: true,
          salgateriaRetailLabel: true,
          salgateriaPartyLabel: true,
          salgateriaChoiceTitle: true,
          salgateriaChoiceSubtitle: true,
          salgateriaRetailDescription: true,
          salgateriaPartyDescription: true,
          salgateriaRetailImage: true,
          salgateriaPartyImage: true,
          salgateriaPartyMinUnits: true,
          salgateriaFestaMinQuantity: true,
          salgateriaFestaQuantityStep: true,
          salgateriaPartyOutsideHoursEnabled: true,
          salgateriaPartyMinLeadMinutes: true,
          salgateriaClosedHoursMinUnitsEnabled: true,
          salgateriaWholesaleWizardEnabled: true,
          salgateriaPartyPartialPaymentEnabled: true,
          salgateriaContactCardEnabled: true,
          salgateriaContactPhone: true,
          salgateriaContactLabel: true,
          salgateriaContactDescription: true,
          salgateriaContactAction: true,
          salgateriaContactWindows: true,
          logo: true,
          primaryColor: true,
          secondaryColor: true,
          minOrderValue: true,
          freeDeliveryMinOrderValue: true,
          defaultEstimatedDeliveryMinutes: true,
          defaultEstimatedPickupMinutes: true,
          deliveryEnabled: true,
          deliveryCalculationMode: true,
          storeLatitude: true,
          storeLongitude: true,
          deliveryVerifyAddress: true,
          checkoutAddressMapEnabled: true,
          deliveryRuralEnabled: true,
          driverProofRequired: true,
          driverPoolEnabled: true,
          pickupEnabled: true,
          paymentMode: true,
          platformCommission: true,
          cardPaymentAtDelivery: true,
          menuBackgroundImage: true,
          menuHeaderBackgroundImage: true,
          menuHeaderBackgroundImageMobile: true,
          menuTheme: true,
          menuHeaderStyle: true,
          menuHeaderShowStoreName: true,
          businessType: true,
          buttonColor: true,
          whatsappEnabled: true,
          whatsappWebhookUrl: true,
          whatsappClientId: true,
          whatsappBotToken: true,
          whatsappBotActive: true,
          whatsappAgentName: true,
          whatsappAgentAvatar: true,
          whatsappAgentPersonality: true,
          whatsappEmojiUsage: true,
          whatsappObjectivePersonality: true,
          whatsappAudioResponses: true,
          whatsappMenuLinkAsButton: true,
          whatsappAdvancedPersonality: true,
          whatsappAdvancedPersonalityText: true,
          directPixKey: true,
          manualPixSendKeyViaWhatsApp: true,
          thermalPrinterEnabled: true,
          thermalPrinterIP: true,
          thermalPaperWidth: true,
          kitchenThermalPrinterEnabled: true,
          kitchenThermalPrinterIP: true,
          printChannel: true,
          printAssistantEnabled: true,
          printAssistantLastSeenAt: true,
          printDevices: true,
          receiptShowCnpj: true,
          receiptShowCategory: true,
          receiptShowDescription: true,
          receiptPizzaDisplayMode: true,
          receiptAddonQuantityMode: true,
          autoConfirmOrders: true,
          kitchenEnabled: true,
          kitchenMode: true,
          printOnKitchen: true,
          printOnConfirm: true,
          presencialEnabled: true,
          presencialModoBalcao: true,
          presencialEnviarCozinha: true,
          presencialImprimirComanda: true,
          presencialGarcomEnabled: true,
          presencialGarcomEnviarCozinha: true,
          presencialGarcomNotificarPainel: true,
          presencialGarcomPushScope: true,
          presencialQrExigeMesaAberta: true,
          presencialQrEnviaCozinhaAutomatico: true,
          presencialQrEnvioCozinhaPorCategoria: true,
          presencialQrEnviaBarAutomatico: true,
          presencialQrPermitePersonalizar: true,
          presencialBarEnabled: true,
          presencialGarcomEnviarBar: true,
        },
      }) as Record<string, unknown> | null
    } catch (err) {
      console.error('Erro ao buscar tenant (settings GET):', err)
      return NextResponse.json({ error: 'Erro ao carregar configurações' }, { status: 500 })
    }
    if (!tenant) return NextResponse.json({ error: 'Tenant não encontrado' }, { status: 404 })
    tenant.menuShowStoreAddress = Boolean(tenant.menuShowStoreAddress ?? false)
    tenant.menuShowScheduleOption = tenant.menuShowScheduleOption !== false
    tenant.menuHideZeroPrices = tenant.menuHideZeroPrices !== false
    tenant.menuShowProductImages = tenant.menuShowProductImages !== false
    tenant.menuWelcomePopupSettings = parseMenuWelcomePopupSettings(tenant.menuWelcomePopupSettings)
    tenant.salgateriaPartyOrderingEnabled = tenant.salgateriaPartyOrderingEnabled !== false
    tenant.salgateriaRetailLabel = String(tenant.salgateriaRetailLabel || 'Comprar agora')
    tenant.salgateriaPartyLabel = String(tenant.salgateriaPartyLabel || 'Encomendar para festa')
    tenant.salgateriaChoiceTitle = String(tenant.salgateriaChoiceTitle || 'Como você deseja pedir?')
    tenant.salgateriaChoiceSubtitle = String(
      tenant.salgateriaChoiceSubtitle || 'Escolha uma opção para organizarmos o cardápio e o checkout.'
    )
    tenant.salgateriaRetailDescription = String(
      tenant.salgateriaRetailDescription || 'Para coxinhas, pastéis, bebidas e pedidos de pronta entrega.'
    )
    tenant.salgateriaPartyDescription = String(
      tenant.salgateriaPartyDescription || 'Para mini salgados, centos, kits festa e pedidos agendados.'
    )
    tenant.salgateriaRetailImage = tenant.salgateriaRetailImage ?? null
    tenant.salgateriaPartyImage = tenant.salgateriaPartyImage ?? null
    tenant.salgateriaPartyMinUnits = Math.max(1, Number(tenant.salgateriaPartyMinUnits || 300))
    tenant.salgateriaFestaMinQuantity = Math.max(1, Number(tenant.salgateriaFestaMinQuantity || 30))
    tenant.salgateriaFestaQuantityStep = Math.max(1, Number(tenant.salgateriaFestaQuantityStep || 10))
    tenant.salgateriaPartyOutsideHoursEnabled = false
    tenant.salgateriaPartyMinLeadMinutes = Math.min(
      10_080,
      Math.max(0, Math.round(Number(tenant.salgateriaPartyMinLeadMinutes ?? 30)))
    )
    tenant.salgateriaClosedHoursMinUnitsEnabled = tenant.salgateriaClosedHoursMinUnitsEnabled !== false
    tenant.salgateriaWholesaleWizardEnabled = tenant.salgateriaWholesaleWizardEnabled !== false
    tenant.salgateriaPartyPartialPaymentEnabled = tenant.salgateriaPartyPartialPaymentEnabled === true
    tenant.salgateriaContactCardEnabled = tenant.salgateriaContactCardEnabled === true
    tenant.salgateriaContactPhone = tenant.salgateriaContactPhone
      ? String(tenant.salgateriaContactPhone).trim() || null
      : null
    tenant.salgateriaContactLabel = String(
      tenant.salgateriaContactLabel || 'Agendar por WhatsApp'
    )
    tenant.salgateriaContactDescription = String(
      tenant.salgateriaContactDescription ||
        'Em alguns horários, encomendas são exclusivas por este contato.'
    )
    tenant.salgateriaContactAction = ['WHATSAPP', 'CALL', 'BOTH'].includes(
      String(tenant.salgateriaContactAction || '').toUpperCase()
    )
      ? String(tenant.salgateriaContactAction).toUpperCase()
      : 'WHATSAPP'
    tenant.salgateriaContactWindows = Array.isArray(tenant.salgateriaContactWindows)
      ? tenant.salgateriaContactWindows
      : [
          { dayOfWeek: 'SATURDAY', startTime: '12:00', endTime: '23:59' },
          { dayOfWeek: 'SUNDAY', startTime: '00:00', endTime: '23:59' },
        ]
    tenant.brandArticlePreposition =
      String(tenant.brandArticlePreposition ?? '').trim().toLowerCase() === 'no' ? 'no' : 'na'
    // Garante campos WhatsApp com fallback (evita undefined em client)
    tenant.whatsappEnabled = tenant.whatsappEnabled ?? false
    tenant.whatsappBotActive = tenant.whatsappBotActive ?? true
    tenant.whatsappAgentName = tenant.whatsappAgentName ?? 'Dani'
    tenant.whatsappAgentAvatar = tenant.whatsappAgentAvatar ?? 'chef'
    tenant.whatsappAgentPersonality = tenant.whatsappAgentPersonality ?? 'HAPPY_POLITE'
    tenant.whatsappEmojiUsage = tenant.whatsappEmojiUsage ?? 'OCCASIONAL'
    tenant.whatsappObjectivePersonality = Boolean(tenant.whatsappObjectivePersonality ?? false)
    tenant.whatsappAudioResponses = tenant.whatsappAudioResponses !== false
    tenant.whatsappMenuLinkAsButton = Boolean(tenant.whatsappMenuLinkAsButton ?? false)
    tenant.whatsappAdvancedPersonality = Boolean(tenant.whatsappAdvancedPersonality ?? false)
    tenant.presencialEnabled = tenant.presencialEnabled ?? false
    tenant.presencialModoBalcao = tenant.presencialModoBalcao ?? false
    tenant.presencialEnviarCozinha = tenant.presencialEnviarCozinha ?? false
    tenant.presencialImprimirComanda = tenant.presencialImprimirComanda ?? false
    tenant.presencialGarcomEnabled = tenant.presencialGarcomEnabled ?? false
    tenant.presencialGarcomEnviarCozinha = tenant.presencialGarcomEnviarCozinha ?? true
    tenant.presencialGarcomNotificarPainel = tenant.presencialGarcomNotificarPainel ?? true
    tenant.presencialGarcomPushScope =
      tenant.presencialGarcomPushScope === 'mesa_assigned' ? 'mesa_assigned' : 'all'
    tenant.presencialQrExigeMesaAberta = tenant.presencialQrExigeMesaAberta ?? false
    tenant.presencialQrEnviaCozinhaAutomatico = tenant.presencialQrEnviaCozinhaAutomatico ?? false
    tenant.presencialQrEnvioCozinhaPorCategoria =
      tenant.presencialQrEnvioCozinhaPorCategoria ?? false
    tenant.presencialQrPermitePersonalizar = tenant.presencialQrPermitePersonalizar ?? false
    tenant.presencialQrEnviaBarAutomatico = tenant.presencialQrEnviaBarAutomatico ?? false
    tenant.presencialBarEnabled = tenant.presencialBarEnabled ?? false
    tenant.presencialGarcomEnviarBar = tenant.presencialGarcomEnviarBar ?? true
    tenant.deliveryRuralEnabled = Boolean(tenant.deliveryRuralEnabled ?? false)
    tenant.driverProofRequired = Boolean(tenant.driverProofRequired ?? false)
    tenant.driverPoolEnabled = Boolean(tenant.driverPoolEnabled ?? false)
    tenant.deliveryVerifyAddress = Boolean(tenant.deliveryVerifyAddress ?? false)
    tenant.checkoutAddressMapEnabled = tenant.checkoutAddressMapEnabled !== false
    tenant.deliveryCalculationMode = (tenant.deliveryCalculationMode as string) ?? 'NEIGHBORHOOD'
    tenant.manualPixSendKeyViaWhatsApp = tenant.manualPixSendKeyViaWhatsApp !== false
    return NextResponse.json(tenant)
  } catch (error) {
    console.error('Erro ao buscar settings:', error)
    return NextResponse.json({ error: 'Erro ao carregar configurações' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    const body = await request.json()
    const data: Record<string, unknown> = {}
    for (const key of ALLOWED_KEYS) {
      if (body[key] !== undefined) data[key] = body[key]
    }
    for (const key of [
      'presencialEnabled',
      'presencialModoBalcao',
      'presencialEnviarCozinha',
      'presencialImprimirComanda',
      'presencialGarcomEnabled',
      'presencialGarcomEnviarCozinha',
      'presencialGarcomNotificarPainel',
      'presencialQrExigeMesaAberta',
      'presencialQrEnviaCozinhaAutomatico',
      'presencialQrEnvioCozinhaPorCategoria',
      'presencialQrEnviaBarAutomatico',
      'presencialQrPermitePersonalizar',
      'presencialBarEnabled',
      'presencialGarcomEnviarBar',
      'kitchenEnabled',
      'kitchenThermalPrinterEnabled',
    ] as const) {
      if (data[key] !== undefined) data[key] = Boolean(data[key])
    }
    if (data.kitchenThermalPrinterIP === '') data.kitchenThermalPrinterIP = null
    if (data.presencialGarcomPushScope !== undefined) {
      data.presencialGarcomPushScope =
        data.presencialGarcomPushScope === 'mesa_assigned' ? 'mesa_assigned' : 'all'
    }
    if (data.presencialEnabled === false) {
      data.presencialGarcomEnabled = false
      data.presencialQrExigeMesaAberta = false
      data.presencialQrEnviaCozinhaAutomatico = false
      data.presencialQrEnvioCozinhaPorCategoria = false
      data.presencialQrPermitePersonalizar = false
    }
    if (data.presencialEnviarCozinha === false) {
      data.presencialQrEnviaCozinhaAutomatico = false
      data.presencialQrEnvioCozinhaPorCategoria = false
    }
    if (data.presencialBarEnabled === false) {
      data.presencialQrEnviaBarAutomatico = false
    }
    if (data.presencialEnviarCozinha === true || data.presencialBarEnabled === true) {
      data.kitchenEnabled = true
    }
    // Ao habilitar WhatsApp sem URL, usa a URL padrão do bot
    if (data.whatsappEnabled === true && (!data.whatsappWebhookUrl || String(data.whatsappWebhookUrl).trim() === '')) {
      data.whatsappWebhookUrl = DEFAULT_BOT_URL
    }
    if (data.whatsappAgentName !== undefined) {
      const n = String(data.whatsappAgentName ?? '').trim()
      data.whatsappAgentName = n.length ? n.slice(0, 40) : 'Dani'
    }
    if (data.whatsappAgentAvatar !== undefined) {
      const av = String(data.whatsappAgentAvatar ?? '').toLowerCase()
      data.whatsappAgentAvatar = ['chef', 'smile', 'headset', 'store'].includes(av) ? av : 'chef'
    }
    if (data.whatsappAgentPersonality !== undefined) {
      const p = String(data.whatsappAgentPersonality ?? '').toUpperCase()
      data.whatsappAgentPersonality = ['HAPPY_POLITE', 'INFORMAL', 'FORMAL'].includes(p) ? p : 'HAPPY_POLITE'
    }
    if (data.whatsappEmojiUsage !== undefined) {
      const e = String(data.whatsappEmojiUsage ?? '').toUpperCase()
      data.whatsappEmojiUsage = ['ALWAYS', 'OCCASIONAL', 'NEVER'].includes(e) ? e : 'OCCASIONAL'
    }
    for (const bk of [
      'whatsappObjectivePersonality',
      'whatsappAudioResponses',
      'whatsappMenuLinkAsButton',
      'whatsappAdvancedPersonality',
    ] as const) {
      if (data[bk] !== undefined) data[bk] = Boolean(data[bk])
    }
    if (data.whatsappAdvancedPersonalityText !== undefined) {
      const t = String(data.whatsappAdvancedPersonalityText ?? '').trim()
      data.whatsappAdvancedPersonalityText = t.length ? t.slice(0, 2000) : null
    }
    if (data.kitchenMode !== undefined) {
      const v = String(data.kitchenMode).toLowerCase()
      if (v === 'dashboard' || v === 'print' || v === 'both') {
        data.kitchenMode = v
        if (v === 'dashboard') data.printOnKitchen = false
      } else {
        delete data.kitchenMode
      }
    }
    if (data.thermalPaperWidth !== undefined) {
      const w = Number(data.thermalPaperWidth)
      data.thermalPaperWidth = w === 58 ? 58 : 80
    }
    if (data.printChannel !== undefined) {
      data.printChannel = String(data.printChannel) === 'mobile' ? 'mobile' : 'computer'
    }
    for (const bk of [
      'printAssistantEnabled',
      'receiptShowCnpj',
      'receiptShowCategory',
      'receiptShowDescription',
      'autoConfirmOrders',
      'manualPixSendKeyViaWhatsApp',
    ] as const) {
      if (data[bk] !== undefined) data[bk] = Boolean(data[bk])
    }
    if (data.receiptPizzaDisplayMode !== undefined) {
      data.receiptPizzaDisplayMode =
        String(data.receiptPizzaDisplayMode) === 'fraction' ? 'fraction' : 'full_name'
    }
    if (data.receiptAddonQuantityMode !== undefined) {
      const m = String(data.receiptAddonQuantityMode)
      data.receiptAddonQuantityMode =
        m === 'group_multiply' || m === 'separate_lines' ? m : 'group_keep'
    }
    if (data.printDevices !== undefined) {
      const devices = parsePrintDevices(data.printDevices)
      data.printDevices = devices
      Object.assign(data, syncLegacyPrinterFields(devices))
    }
    if (data.menuShowStoreAddress !== undefined) {
      data.menuShowStoreAddress = Boolean(data.menuShowStoreAddress)
    }
    if (data.menuShowScheduleOption !== undefined) {
      data.menuShowScheduleOption = Boolean(data.menuShowScheduleOption)
    }
    if (data.menuHideZeroPrices !== undefined) {
      data.menuHideZeroPrices = Boolean(data.menuHideZeroPrices)
    }
    if (data.menuShowProductImages !== undefined) {
      data.menuShowProductImages = Boolean(data.menuShowProductImages)
    }
    if (data.menuWelcomePopupSettings !== undefined) {
      data.menuWelcomePopupSettings = parseMenuWelcomePopupSettings(data.menuWelcomePopupSettings)
    }
    if (data.salgateriaPartyOrderingEnabled !== undefined) {
      data.salgateriaPartyOrderingEnabled = Boolean(data.salgateriaPartyOrderingEnabled)
    }
    if (data.salgateriaClosedHoursMinUnitsEnabled !== undefined) {
      data.salgateriaClosedHoursMinUnitsEnabled = Boolean(data.salgateriaClosedHoursMinUnitsEnabled)
    }
    if (data.salgateriaWholesaleWizardEnabled !== undefined) {
      data.salgateriaWholesaleWizardEnabled = Boolean(data.salgateriaWholesaleWizardEnabled)
    }
    if (data.salgateriaPartyPartialPaymentEnabled !== undefined) {
      data.salgateriaPartyPartialPaymentEnabled = Boolean(data.salgateriaPartyPartialPaymentEnabled)
    }
    if (data.salgateriaRetailLabel !== undefined) {
      const label = String(data.salgateriaRetailLabel ?? '').trim()
      data.salgateriaRetailLabel = label || 'Comprar agora'
    }
    if (data.salgateriaPartyLabel !== undefined) {
      const label = String(data.salgateriaPartyLabel ?? '').trim()
      data.salgateriaPartyLabel = label || 'Encomendar para festa'
    }
    if (data.salgateriaChoiceTitle !== undefined) {
      const text = String(data.salgateriaChoiceTitle ?? '').trim()
      data.salgateriaChoiceTitle = text.slice(0, 120) || 'Como você deseja pedir?'
    }
    if (data.salgateriaChoiceSubtitle !== undefined) {
      const text = String(data.salgateriaChoiceSubtitle ?? '').trim()
      data.salgateriaChoiceSubtitle =
        text.slice(0, 200) || 'Escolha uma opção para organizarmos o cardápio e o checkout.'
    }
    if (data.salgateriaRetailDescription !== undefined) {
      const text = String(data.salgateriaRetailDescription ?? '').trim()
      data.salgateriaRetailDescription =
        text.slice(0, 200) || 'Para coxinhas, pastéis, bebidas e pedidos de pronta entrega.'
    }
    if (data.salgateriaPartyDescription !== undefined) {
      const text = String(data.salgateriaPartyDescription ?? '').trim()
      data.salgateriaPartyDescription =
        text.slice(0, 200) || 'Para mini salgados, centos, kits festa e pedidos agendados.'
    }
    if (data.salgateriaRetailImage !== undefined) {
      const url = String(data.salgateriaRetailImage ?? '').trim()
      data.salgateriaRetailImage = url || null
    }
    if (data.salgateriaPartyImage !== undefined) {
      const url = String(data.salgateriaPartyImage ?? '').trim()
      data.salgateriaPartyImage = url || null
    }
    if (data.salgateriaPartyMinUnits !== undefined) {
      const units = Number(data.salgateriaPartyMinUnits)
      if (!Number.isFinite(units) || units < 1) {
        return NextResponse.json({ error: 'Quantidade mínima fora do horário inválida.' }, { status: 400 })
      }
      data.salgateriaPartyMinUnits = Math.floor(units)
    }
    if (data.salgateriaFestaMinQuantity !== undefined) {
      const units = Number(data.salgateriaFestaMinQuantity)
      if (!Number.isFinite(units) || units < 1) {
        return NextResponse.json({ error: 'Quantidade mínima do pedido de atacado inválida.' }, { status: 400 })
      }
      data.salgateriaFestaMinQuantity = Math.floor(units)
    }
    if (data.salgateriaFestaQuantityStep !== undefined) {
      const step = Number(data.salgateriaFestaQuantityStep)
      if (!Number.isFinite(step) || step < 1) {
        return NextResponse.json({ error: 'Incremento de quantidade do atacado inválido.' }, { status: 400 })
      }
      data.salgateriaFestaQuantityStep = Math.floor(step)
    }
    if (data.salgateriaPartyOutsideHoursEnabled !== undefined) {
      // Encomendas de festa só aceitam horário aberto; mantém o campo desligado.
      data.salgateriaPartyOutsideHoursEnabled = false
    }
    if (data.salgateriaPartyMinLeadMinutes !== undefined) {
      const lead = Number(data.salgateriaPartyMinLeadMinutes)
      if (!Number.isFinite(lead) || lead < 0) {
        return NextResponse.json({ error: 'Antecedência mínima de agendamento inválida.' }, { status: 400 })
      }
      data.salgateriaPartyMinLeadMinutes = Math.min(10_080, Math.round(lead))
    }
    if (data.salgateriaContactCardEnabled !== undefined) {
      data.salgateriaContactCardEnabled = Boolean(data.salgateriaContactCardEnabled)
    }
    if (data.salgateriaContactPhone !== undefined) {
      const phone = String(data.salgateriaContactPhone ?? '').replace(/\D/g, '')
      data.salgateriaContactPhone = phone.length >= 10 ? phone : null
    }
    if (data.salgateriaContactLabel !== undefined) {
      const text = String(data.salgateriaContactLabel ?? '').trim()
      data.salgateriaContactLabel = text.slice(0, 120) || 'Agendar por WhatsApp'
    }
    if (data.salgateriaContactDescription !== undefined) {
      const text = String(data.salgateriaContactDescription ?? '').trim()
      data.salgateriaContactDescription =
        text.slice(0, 240) || 'Em alguns horários, encomendas são exclusivas por este contato.'
    }
    if (data.salgateriaContactAction !== undefined) {
      const action = String(data.salgateriaContactAction ?? '').toUpperCase()
      data.salgateriaContactAction =
        action === 'CALL' || action === 'BOTH' || action === 'WHATSAPP' ? action : 'WHATSAPP'
    }
    if (data.salgateriaContactWindows !== undefined) {
      const { parseSalgateriaContactWindows } = await import('@/lib/salgateria/contact-windows')
      data.salgateriaContactWindows = parseSalgateriaContactWindows(data.salgateriaContactWindows)
    }
    const nullableStoreKeys = [
      'storeStreet',
      'storeNumber',
      'storeComplement',
      'storeNeighborhood',
      'storeCity',
      'storeState',
      'storeZipCode',
    ] as const
    for (const k of nullableStoreKeys) {
      if (data[k] !== undefined) {
        const t = String(data[k] ?? '').trim()
        data[k] = t.length ? t : null
      }
    }
    if (data.name !== undefined) {
      const n = String(data.name ?? '').trim()
      if (!n) {
        return NextResponse.json({ error: 'Nome da loja é obrigatório.' }, { status: 400 })
      }
      data.name = n
    }
    if (data.unitName !== undefined) {
      const u = String(data.unitName ?? '').trim()
      data.unitName = u.length ? u : null
    }
    if (data.brandArticlePreposition !== undefined) {
      const p = String(data.brandArticlePreposition ?? '').trim().toLowerCase()
      data.brandArticlePreposition = p === 'no' ? 'no' : 'na'
    }
    if (data.email !== undefined) {
      const e = String(data.email ?? '').trim().toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) {
        return NextResponse.json({ error: 'E-mail da loja inválido.' }, { status: 400 })
      }
      data.email = e
    }
    if (data.phone !== undefined) {
      const p = String(data.phone ?? '').trim()
      data.phone = p.length ? p : null
    }
    if (data.document !== undefined) {
      const d = String(data.document ?? '').trim()
      data.document = d.length ? d : null
    }
    if (data.freeDeliveryMinOrderValue !== undefined) {
      const raw = data.freeDeliveryMinOrderValue
      if (raw === null || raw === '') {
        data.freeDeliveryMinOrderValue = null
      } else {
        const n = Number(raw)
        if (!Number.isFinite(n) || n < 0) {
          return NextResponse.json(
            { error: 'Valor mínimo para entrega grátis inválido.' },
            { status: 400 }
          )
        }
        data.freeDeliveryMinOrderValue = n <= 0 ? null : Math.round(n * 100) / 100
      }
    }
    if (Object.keys(data).length === 0) {
      return NextResponse.json({ success: true, data: body })
    }
    if (data.deliveryCalculationMode !== undefined) {
      const v = String(data.deliveryCalculationMode)
      if (!['NEIGHBORHOOD', 'RADIUS_STRAIGHT', 'RADIUS_ROUTE'].includes(v)) {
        delete data.deliveryCalculationMode
      }
    }
    if (data.storeLatitude !== undefined) {
      const n = Number(data.storeLatitude)
      data.storeLatitude = Number.isFinite(n) ? n : null
    }
    if (data.storeLongitude !== undefined) {
      const n = Number(data.storeLongitude)
      data.storeLongitude = Number.isFinite(n) ? n : null
    }

    const storeAddressKeys = [
      'storeStreet',
      'storeNumber',
      'storeComplement',
      'storeNeighborhood',
      'storeCity',
      'storeState',
      'storeZipCode',
    ] as const
    const addressFieldTouched = storeAddressKeys.some((k) => data[k] !== undefined)
    const userSetCoords =
      data.storeLatitude !== undefined || data.storeLongitude !== undefined

    if (Object.keys(data).length > 0 && !userSetCoords && (addressFieldTouched || data.deliveryCalculationMode !== undefined)) {
      const current = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          storeStreet: true,
          storeNumber: true,
          storeComplement: true,
          storeNeighborhood: true,
          storeCity: true,
          storeState: true,
          storeZipCode: true,
          storeLatitude: true,
          storeLongitude: true,
          deliveryCalculationMode: true,
        },
      })
      if (current) {
        const merged = { ...current, ...data }
        const needsGeo =
          !hasStoreCoordinates(merged) ||
          (addressFieldTouched && buildStoreAddress(merged) !== buildStoreAddress(current))
        const modeNeedsCoords =
          merged.deliveryCalculationMode === 'RADIUS_STRAIGHT' ||
          merged.deliveryCalculationMode === 'RADIUS_ROUTE'
        if (needsGeo && (modeNeedsCoords || addressFieldTouched)) {
          const address = buildStoreAddress(merged)
          if (address) {
            const geo = await geocodeAddress(address)
            if (geo) {
              data.storeLatitude = geo.lat
              data.storeLongitude = geo.lng
            }
          }
        }
      }
    }

    if (Object.keys(data).length > 0) {
      try {
        const caps = await getTenantCapabilities(tenantId)
        guardPresencialSettingsUpdate(caps, data)
        guardWhatsAppAgentSettingsUpdate(caps, data)
      } catch (error) {
        const res = planCapabilityErrorResponse(error)
        if (res) return res
        throw error
      }

      await prisma.tenant.update({
        where: { id: tenantId },
        data: data as Record<string, unknown>,
      })
    }
    let updated = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        name: true,
        unitName: true,
        brandArticlePreposition: true,
        email: true,
        phone: true,
        document: true,
        storeStreet: true,
        storeNumber: true,
        storeComplement: true,
        storeNeighborhood: true,
        storeCity: true,
        storeState: true,
        storeZipCode: true,
        menuShowStoreAddress: true,
        menuShowScheduleOption: true,
        salgateriaPartyOrderingEnabled: true,
        salgateriaRetailLabel: true,
        salgateriaPartyLabel: true,
        salgateriaChoiceTitle: true,
        salgateriaChoiceSubtitle: true,
        salgateriaRetailDescription: true,
        salgateriaPartyDescription: true,
        salgateriaRetailImage: true,
        salgateriaPartyImage: true,
      salgateriaPartyMinUnits: true,
      salgateriaFestaMinQuantity: true,
      salgateriaFestaQuantityStep: true,
      salgateriaPartyOutsideHoursEnabled: true,
      salgateriaPartyMinLeadMinutes: true,
        salgateriaClosedHoursMinUnitsEnabled: true,
        salgateriaWholesaleWizardEnabled: true,
        salgateriaPartyPartialPaymentEnabled: true,
        salgateriaContactCardEnabled: true,
        salgateriaContactPhone: true,
        salgateriaContactLabel: true,
        salgateriaContactDescription: true,
        salgateriaContactAction: true,
        salgateriaContactWindows: true,
        subscriptionPlan: true,
        subscriptionEnds: true,
        isBlocked: true,
        slug: true,
        subdomain: true,
        logo: true,
        minOrderValue: true,
        defaultEstimatedDeliveryMinutes: true,
        defaultEstimatedPickupMinutes: true,
        deliveryEnabled: true,
        deliveryCalculationMode: true,
        storeLatitude: true,
        storeLongitude: true,
        deliveryVerifyAddress: true,
        checkoutAddressMapEnabled: true,
        deliveryRuralEnabled: true,
        driverProofRequired: true,
        pickupEnabled: true,
        cardPaymentAtDelivery: true,
        primaryColor: true,
        secondaryColor: true,
        menuTheme: true,
        menuHeaderStyle: true,
        menuHeaderShowStoreName: true,
        buttonColor: true,
        businessType: true,
        menuBackgroundImage: true,
        menuHeaderBackgroundImage: true,
        menuHeaderBackgroundImageMobile: true,
        whatsappEnabled: true,
        whatsappWebhookUrl: true,
        whatsappClientId: true,
        whatsappBotToken: true,
        whatsappBotActive: true,
        whatsappAgentName: true,
        whatsappAgentAvatar: true,
        whatsappAgentPersonality: true,
        whatsappEmojiUsage: true,
        whatsappObjectivePersonality: true,
        whatsappAudioResponses: true,
        whatsappMenuLinkAsButton: true,
        whatsappAdvancedPersonality: true,
        whatsappAdvancedPersonalityText: true,
        thermalPrinterEnabled: true,
        thermalPrinterIP: true,
        thermalPaperWidth: true,
        kitchenThermalPrinterEnabled: true,
        kitchenThermalPrinterIP: true,
        printChannel: true,
        printAssistantEnabled: true,
        printAssistantLastSeenAt: true,
        printDevices: true,
        receiptShowCnpj: true,
        receiptShowCategory: true,
        receiptShowDescription: true,
        receiptPizzaDisplayMode: true,
        receiptAddonQuantityMode: true,
        autoConfirmOrders: true,
        kitchenEnabled: true,
        kitchenMode: true,
        printOnKitchen: true,
        printOnConfirm: true,
        presencialEnabled: true,
        presencialModoBalcao: true,
        presencialEnviarCozinha: true,
        presencialImprimirComanda: true,
        presencialGarcomEnabled: true,
        presencialGarcomEnviarCozinha: true,
        presencialGarcomNotificarPainel: true,
        presencialGarcomPushScope: true,
        presencialQrExigeMesaAberta: true,
        presencialQrEnviaCozinhaAutomatico: true,
        presencialQrEnvioCozinhaPorCategoria: true,
        presencialQrPermitePersonalizar: true,
      },
    })
    // dr is now a proper Prisma column
    // Se habilitou WhatsApp com URL mas ainda sem cliente, cria o cliente no bot
    if (updated?.whatsappEnabled && updated.whatsappWebhookUrl && !updated.whatsappClientId) {
      try {
        const botUrl = updated.whatsappWebhookUrl.replace(/\/api\/v1.*$/, '').replace(/\/webhook.*$/, '').replace(/\/$/, '')
        const result = await createBotClient(botUrl, updated.name, updated.id)
        if (result.success && result.data) {
          await prisma.tenant.update({
            where: { id: tenantId },
            data: {
              whatsappClientId: result.data.id,
              whatsappBotToken: result.data.apiKey,
            },
          })
          updated = await prisma.tenant.findUnique({
            where: { id: tenantId },
            select: {
              id: true,
              name: true,
              unitName: true,
              brandArticlePreposition: true,
              email: true,
              phone: true,
              document: true,
              storeStreet: true,
              storeNumber: true,
              storeComplement: true,
              storeNeighborhood: true,
              storeCity: true,
              storeState: true,
              storeZipCode: true,
              menuShowStoreAddress: true,
              menuShowScheduleOption: true,
              menuHideZeroPrices: true,
              menuShowProductImages: true,
              menuWelcomePopupSettings: true,
              salgateriaPartyOrderingEnabled: true,
              salgateriaRetailLabel: true,
              salgateriaPartyLabel: true,
              salgateriaChoiceTitle: true,
              salgateriaChoiceSubtitle: true,
              salgateriaRetailDescription: true,
              salgateriaPartyDescription: true,
              salgateriaRetailImage: true,
              salgateriaPartyImage: true,
          salgateriaPartyMinUnits: true,
          salgateriaFestaMinQuantity: true,
          salgateriaFestaQuantityStep: true,
          salgateriaPartyOutsideHoursEnabled: true,
          salgateriaPartyMinLeadMinutes: true,
          salgateriaClosedHoursMinUnitsEnabled: true,
              salgateriaWholesaleWizardEnabled: true,
              salgateriaPartyPartialPaymentEnabled: true,
              salgateriaContactCardEnabled: true,
              salgateriaContactPhone: true,
              salgateriaContactLabel: true,
              salgateriaContactDescription: true,
              salgateriaContactAction: true,
              salgateriaContactWindows: true,
              slug: true,
              subdomain: true,
              subscriptionPlan: true,
              subscriptionEnds: true,
              isBlocked: true,
              minOrderValue: true,
              defaultEstimatedDeliveryMinutes: true,
              defaultEstimatedPickupMinutes: true,
              logo: true,
              deliveryEnabled: true, pickupEnabled: true, primaryColor: true, secondaryColor: true,
              cardPaymentAtDelivery: true,
              menuTheme: true, menuHeaderStyle: true, menuHeaderShowStoreName: true, buttonColor: true, businessType: true,
              menuBackgroundImage: true, menuHeaderBackgroundImage: true, menuHeaderBackgroundImageMobile: true,
              whatsappEnabled: true, whatsappWebhookUrl: true, whatsappClientId: true,
              whatsappBotToken: true, whatsappBotActive: true,
              whatsappAgentName: true, whatsappAgentAvatar: true, whatsappAgentPersonality: true,
              whatsappEmojiUsage: true, whatsappObjectivePersonality: true, whatsappAudioResponses: true,
              whatsappMenuLinkAsButton: true, whatsappAdvancedPersonality: true, whatsappAdvancedPersonalityText: true,
              thermalPrinterEnabled: true, thermalPrinterIP: true,
          thermalPaperWidth: true,
          kitchenThermalPrinterEnabled: true, kitchenThermalPrinterIP: true,
          printChannel: true,
          printAssistantEnabled: true,
          printAssistantLastSeenAt: true,
          printDevices: true,
          receiptShowCnpj: true,
          receiptShowCategory: true,
          receiptShowDescription: true,
          receiptPizzaDisplayMode: true,
          receiptAddonQuantityMode: true,
          autoConfirmOrders: true,
          kitchenEnabled: true,
          kitchenMode: true, printOnKitchen: true, printOnConfirm: true,
              presencialEnabled: true,
              presencialModoBalcao: true,
              presencialEnviarCozinha: true,
              presencialImprimirComanda: true,
              presencialGarcomEnabled: true,
              presencialGarcomEnviarCozinha: true,
              presencialGarcomNotificarPainel: true,
              presencialGarcomPushScope: true,
              presencialQrExigeMesaAberta: true,
              presencialQrEnviaCozinhaAutomatico: true,
              presencialQrEnvioCozinhaPorCategoria: true,
              presencialQrPermitePersonalizar: true,
              deliveryCalculationMode: true,
              storeLatitude: true,
              storeLongitude: true,
              deliveryVerifyAddress: true,
              checkoutAddressMapEnabled: true,
              deliveryRuralEnabled: true,
              driverProofRequired: true,
              driverPoolEnabled: true,
              freeDeliveryMinOrderValue: true,
            },
          }) as typeof updated
        }
      } catch (err) {
        console.error('[Settings] Erro ao criar cliente WhatsApp:', err)
      }
    }
    return NextResponse.json({ success: true, data: updated })
  } catch (error) {
    console.error('Erro ao salvar settings:', error)
    return NextResponse.json({ error: 'Erro ao salvar configurações' }, { status: 500 })
  }
}
