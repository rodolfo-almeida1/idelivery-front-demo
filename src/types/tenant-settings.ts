export interface TenantSettings {
  id: string
  name: string
  /** Nome da unidade (ex.: Matriz) */
  unitName?: string | null
  /** "na" | "no" — como clientes falam da marca (Vou na / Vou no) */
  brandArticlePreposition?: string | null
  slug: string
  subdomain: string | null
  email: string
  phone: string | null
  document: string | null
  storeStreet?: string | null
  storeNumber?: string | null
  storeComplement?: string | null
  storeNeighborhood?: string | null
  storeCity?: string | null
  storeState?: string | null
  storeZipCode?: string | null
  menuShowStoreAddress?: boolean
  /** Checkout: mostrar opção de agendar pedido ("Quando deseja receber?"). */
  menuShowScheduleOption?: boolean
  /** Cardápio: ocultar R$ 0,00 quando o preço está no tamanho/variação */
  menuHideZeroPrices?: boolean
  /** Cardápio: exibir fotos nos produtos (false = layout lista só texto) */
  menuShowProductImages?: boolean
  /** Pop-up de ofertas ao abrir o cardápio (carrossel de produtos) */
  menuWelcomePopupSettings?: import('@/lib/menu/menu-welcome-popup').MenuWelcomePopupSettings | null
  salgateriaPartyOrderingEnabled?: boolean
  salgateriaRetailLabel?: string | null
  salgateriaPartyLabel?: string | null
  salgateriaChoiceTitle?: string | null
  salgateriaChoiceSubtitle?: string | null
  salgateriaRetailDescription?: string | null
  salgateriaPartyDescription?: string | null
  salgateriaRetailImage?: string | null
  salgateriaPartyImage?: string | null
  salgateriaPartyMinUnits?: number
  salgateriaFestaMinQuantity?: number
  salgateriaFestaQuantityStep?: number
  salgateriaPartyOutsideHoursEnabled?: boolean
  salgateriaPartyMinLeadMinutes?: number
  salgateriaClosedHoursMinUnitsEnabled?: boolean
  salgateriaWholesaleWizardEnabled?: boolean
  salgateriaPartyPartialPaymentEnabled?: boolean
  salgateriaContactCardEnabled?: boolean
  salgateriaContactPhone?: string | null
  salgateriaContactLabel?: string | null
  salgateriaContactDescription?: string | null
  salgateriaContactAction?: string | null
  salgateriaContactWindows?: Array<{ dayOfWeek: string; startTime: string; endTime: string }> | null
  logo: string | null
  primaryColor: string
  secondaryColor: string
  minOrderValue: number | null
  /** Subtotal mínimo (produtos) para isentar taxa de entrega; null = desativado */
  freeDeliveryMinOrderValue?: number | null
  defaultEstimatedDeliveryMinutes: number | null
  /** Retirada no balcão; se null, usa o tempo de entrega */
  defaultEstimatedPickupMinutes: number | null
  deliveryEnabled: boolean
  /** Modo de cálculo: NEIGHBORHOOD | RADIUS_STRAIGHT | RADIUS_ROUTE */
  deliveryCalculationMode?: string | null
  /** Latitude do endereço físico da loja (mapa + raio) */
  storeLatitude?: number | null
  /** Longitude do endereço físico da loja */
  storeLongitude?: number | null
  /** Verificar endereço do consumidor via geocode e avisar se bairro não bate */
  deliveryVerifyAddress?: boolean
  /** Checkout: mapa + GPS para o cliente marcar o endereço (false = só campos de texto) */
  checkoutAddressMapEnabled?: boolean
  deliveryRuralEnabled?: boolean
  driverProofRequired?: boolean
  /** Aceita entregadores da rede (pool) além dos fixos da loja */
  driverPoolEnabled?: boolean
  pickupEnabled: boolean
  whatsappEnabled: boolean
  whatsappBotActive?: boolean
  whatsappAgentName?: string | null
  whatsappAgentAvatar?: string | null
  whatsappAgentPersonality?: string | null
  whatsappEmojiUsage?: string | null
  whatsappObjectivePersonality?: boolean
  whatsappAudioResponses?: boolean
  whatsappMenuLinkAsButton?: boolean
  whatsappAdvancedPersonality?: boolean
  whatsappAdvancedPersonalityText?: string | null
  whatsappBotToken: string | null
  whatsappClientId: string | null
  whatsappWebhookUrl: string | null
  paymentMode: string
  directPixKey?: string | null
  /** MANUAL: se false, WhatsApp não envia chave PIX (maquineta na entrega). */
  manualPixSendKeyViaWhatsApp?: boolean | null
  /**
   * null => aceita cartão online e na entrega
   * true => aceita apenas cartão presencial na entrega
   * false => aceita apenas cartão online no checkout
   */
  cardPaymentAtDelivery?: boolean | null
  platformCommission: number | null
  menuBackgroundImage: string | null
  menuHeaderBackgroundImage: string | null
  menuHeaderBackgroundImageMobile: string | null
  menuTheme: string | null
  menuHeaderStyle: string | null
  menuHeaderShowStoreName: boolean | null
  businessType: string | null
  buttonColor: string | null
  presencialEnabled?: boolean
  presencialModoBalcao?: boolean
  presencialEnviarCozinha?: boolean
  presencialImprimirComanda?: boolean
  /** Painel do garçom (salão) */
  presencialGarcomEnabled?: boolean
  presencialGarcomEnviarCozinha?: boolean
  presencialGarcomNotificarPainel?: boolean
  /** Push no app garçom: all | mesa_assigned */
  presencialGarcomPushScope?: 'all' | 'mesa_assigned'
  /** QR na mesa: só pedir se comanda já aberta pelo salão */
  presencialQrExigeMesaAberta?: boolean
  /** QR na mesa: após confirmar, envia itens à cozinha (requer enviar cozinha ativo) */
  presencialQrEnviaCozinhaAutomatico?: boolean
  presencialQrEnvioCozinhaPorCategoria?: boolean
  presencialQrEnviaBarAutomatico?: boolean
  presencialQrPermitePersonalizar?: boolean
  presencialBarEnabled?: boolean
  presencialGarcomEnviarBar?: boolean
  thermalPrinterEnabled?: boolean
  thermalPrinterIP?: string | null
  /** Largura da bobina: 58 ou 80 mm */
  thermalPaperWidth?: number
  kitchenThermalPrinterEnabled?: boolean
  kitchenThermalPrinterIP?: string | null
  /** Painel e fluxo de cozinha (pedidos em preparo no /kitchen) */
  kitchenEnabled?: boolean
  /** dashboard | print | both */
  kitchenMode?: string | null
  printOnKitchen?: boolean
  printOnConfirm?: boolean
  printChannel?: 'computer' | 'mobile'
  printAssistantEnabled?: boolean
  printAssistantLastSeenAt?: string | null
  printDevices?: import('@/lib/print/printer-devices').PrintDevice[]
  receiptShowCnpj?: boolean
  receiptShowCategory?: boolean
  receiptShowDescription?: boolean
  receiptPizzaDisplayMode?: 'full_name' | 'fraction'
  receiptAddonQuantityMode?: 'group_keep' | 'group_multiply' | 'separate_lines'
  autoConfirmOrders?: boolean
}

export const defaultTenantSettings: Partial<TenantSettings> = {
  primaryColor: '#000000',
  secondaryColor: '#FFFFFF',
  minOrderValue: null,
  deliveryEnabled: true,
  deliveryCalculationMode: 'NEIGHBORHOOD',
  deliveryVerifyAddress: false,
  checkoutAddressMapEnabled: true,
  deliveryRuralEnabled: false,
  pickupEnabled: true,
  driverProofRequired: false,
  driverPoolEnabled: false,
  whatsappEnabled: false,
  whatsappBotActive: true,
  whatsappAgentName: 'Dani',
  whatsappAgentAvatar: 'chef',
  whatsappAgentPersonality: 'HAPPY_POLITE',
  whatsappEmojiUsage: 'OCCASIONAL',
  whatsappObjectivePersonality: false,
  whatsappAudioResponses: true,
  whatsappMenuLinkAsButton: false,
  whatsappAdvancedPersonality: false,
  whatsappAdvancedPersonalityText: null,
  whatsappBotToken: null,
  whatsappClientId: null,
  whatsappWebhookUrl: null,
  paymentMode: 'CENTRALIZED',
  platformCommission: 0.05,
  menuBackgroundImage: null,
  menuHeaderBackgroundImage: null,
  menuHeaderBackgroundImageMobile: null,
  menuTheme: 'LIGHT',
  menuHeaderStyle: 'DEFAULT',
  menuHeaderShowStoreName: true,
  menuShowScheduleOption: true,
  menuHideZeroPrices: true,
  menuShowProductImages: true,
  salgateriaPartyOrderingEnabled: true,
  salgateriaRetailLabel: 'Comprar agora',
  salgateriaPartyLabel: 'Encomendar para festa',
  salgateriaChoiceTitle: 'Como você deseja pedir?',
  salgateriaChoiceSubtitle: 'Escolha uma opção para organizarmos o cardápio e o checkout.',
  salgateriaRetailDescription: 'Para coxinhas, pastéis, bebidas e pedidos de pronta entrega.',
  salgateriaPartyDescription: 'Para mini salgados, centos, kits festa e pedidos agendados.',
  salgateriaRetailImage: null,
  salgateriaPartyImage: null,
  salgateriaPartyMinUnits: 300,
  salgateriaFestaMinQuantity: 30,
  salgateriaFestaQuantityStep: 10,
  salgateriaPartyOutsideHoursEnabled: false,
  salgateriaPartyMinLeadMinutes: 30,
  salgateriaClosedHoursMinUnitsEnabled: true,
  salgateriaWholesaleWizardEnabled: true,
  salgateriaPartyPartialPaymentEnabled: false,
  salgateriaContactCardEnabled: false,
  salgateriaContactPhone: null,
  salgateriaContactLabel: 'Agendar por WhatsApp',
  salgateriaContactDescription: 'Em alguns horários, encomendas são exclusivas por este contato.',
  salgateriaContactAction: 'WHATSAPP',
  salgateriaContactWindows: [
    { dayOfWeek: 'SATURDAY', startTime: '12:00', endTime: '23:59' },
    { dayOfWeek: 'SUNDAY', startTime: '00:00', endTime: '23:59' },
  ],
  businessType: null,
  buttonColor: '#3B82F6',
}
