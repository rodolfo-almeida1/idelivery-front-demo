import { OrderStatus } from '@prisma/client'

export enum BusinessType {
  HAMBURGUERIA = 'HAMBURGUERIA',
  PIZZARIA = 'PIZZARIA',
  RESTAURANTE = 'RESTAURANTE',
  LANCHONETE = 'LANCHONETE',
  JAPONESA_SUSHI = 'JAPONESA_SUSHI',
  ACAITERIA_SORVETERIA = 'ACAITERIA_SORVETERIA',
  CHURRASCARIA = 'CHURRASCARIA',
  DISTRIBUIDORA_BEBIDAS = 'DISTRIBUIDORA_BEBIDAS',
  MERCADO = 'MERCADO',
  PADARIA = 'PADARIA',
  SALGATERIA = 'SALGATERIA',
  CAFETERIA = 'CAFETERIA',
  ACADEMIA_ALIMENTOS = 'ACADEMIA_ALIMENTOS',
  OUTROS = 'OUTROS',
}

export interface BusinessWorkflow {
  businessType: BusinessType
  requiresKitchen: boolean // Precisa de cozinha?
  orderStatusFlow: OrderStatus[] // Fluxo de status específico
  defaultKitchenMode: 'dashboard' | 'print' | 'both' // Padrão de modo de cozinha
  skipStatuses: OrderStatus[] // Status que podem ser pulados
  features: {
    kitchenDashboard: boolean
    thermalPrint: boolean
    preparationTime: boolean
    priorityQueue: boolean
    stockManagement: boolean
  }
}

export const BUSINESS_WORKFLOWS: Record<BusinessType, BusinessWorkflow> = {
  [BusinessType.HAMBURGUERIA]: {
    businessType: BusinessType.HAMBURGUERIA,
    requiresKitchen: true,
    orderStatusFlow: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ],
    defaultKitchenMode: 'both',
    skipStatuses: [],
    features: {
      kitchenDashboard: true,
      thermalPrint: true,
      preparationTime: true,
      priorityQueue: true,
      stockManagement: true,
    },
  },
  [BusinessType.PIZZARIA]: {
    businessType: BusinessType.PIZZARIA,
    requiresKitchen: true,
    orderStatusFlow: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ],
    defaultKitchenMode: 'print', // Pizzarias geralmente preferem impressão
    skipStatuses: [],
    features: {
      kitchenDashboard: true,
      thermalPrint: true,
      preparationTime: true,
      priorityQueue: true,
      stockManagement: true,
    },
  },
  [BusinessType.RESTAURANTE]: {
    businessType: BusinessType.RESTAURANTE,
    requiresKitchen: true,
    orderStatusFlow: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ],
    defaultKitchenMode: 'both',
    skipStatuses: [],
    features: {
      kitchenDashboard: true,
      thermalPrint: true,
      preparationTime: true,
      priorityQueue: true,
      stockManagement: true,
    },
  },
  [BusinessType.LANCHONETE]: {
    businessType: BusinessType.LANCHONETE,
    requiresKitchen: true,
    orderStatusFlow: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ],
    defaultKitchenMode: 'both',
    skipStatuses: [],
    features: {
      kitchenDashboard: true,
      thermalPrint: true,
      preparationTime: true,
      priorityQueue: true,
      stockManagement: true,
    },
  },
  [BusinessType.JAPONESA_SUSHI]: {
    businessType: BusinessType.JAPONESA_SUSHI,
    requiresKitchen: true,
    orderStatusFlow: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ],
    defaultKitchenMode: 'both',
    skipStatuses: [],
    features: {
      kitchenDashboard: true,
      thermalPrint: true,
      preparationTime: true,
      priorityQueue: true,
      stockManagement: true,
    },
  },
  [BusinessType.ACAITERIA_SORVETERIA]: {
    businessType: BusinessType.ACAITERIA_SORVETERIA,
    requiresKitchen: true,
    orderStatusFlow: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ],
    defaultKitchenMode: 'both',
    skipStatuses: [],
    features: {
      kitchenDashboard: true,
      thermalPrint: true,
      preparationTime: true,
      priorityQueue: true,
      stockManagement: true,
    },
  },
  [BusinessType.CHURRASCARIA]: {
    businessType: BusinessType.CHURRASCARIA,
    requiresKitchen: true,
    orderStatusFlow: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ],
    defaultKitchenMode: 'both',
    skipStatuses: [],
    features: {
      kitchenDashboard: true,
      thermalPrint: true,
      preparationTime: true,
      priorityQueue: true,
      stockManagement: true,
    },
  },
  [BusinessType.DISTRIBUIDORA_BEBIDAS]: {
    businessType: BusinessType.DISTRIBUIDORA_BEBIDAS,
    requiresKitchen: false,
    orderStatusFlow: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.OUT_FOR_DELIVERY, // Pula PREPARING e READY
      OrderStatus.DELIVERED,
    ],
    defaultKitchenMode: 'print', // Apenas impressão para separação
    skipStatuses: [OrderStatus.PREPARING, OrderStatus.READY],
    features: {
      kitchenDashboard: false,
      thermalPrint: true,
      preparationTime: false,
      priorityQueue: false,
      stockManagement: true, // Muito importante para distribuidora
    },
  },
  [BusinessType.MERCADO]: {
    businessType: BusinessType.MERCADO,
    requiresKitchen: false,
    orderStatusFlow: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ],
    defaultKitchenMode: 'print',
    skipStatuses: [OrderStatus.PREPARING, OrderStatus.READY],
    features: {
      kitchenDashboard: false,
      thermalPrint: true,
      preparationTime: false,
      priorityQueue: false,
      stockManagement: true,
    },
  },
  [BusinessType.PADARIA]: {
    businessType: BusinessType.PADARIA,
    requiresKitchen: true,
    orderStatusFlow: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ],
    defaultKitchenMode: 'both',
    skipStatuses: [],
    features: {
      kitchenDashboard: true,
      thermalPrint: true,
      preparationTime: true,
      priorityQueue: true,
      stockManagement: true,
    },
  },
  [BusinessType.SALGATERIA]: {
    businessType: BusinessType.SALGATERIA,
    requiresKitchen: true,
    orderStatusFlow: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ],
    defaultKitchenMode: 'both',
    skipStatuses: [],
    features: {
      kitchenDashboard: true,
      thermalPrint: true,
      preparationTime: true,
      priorityQueue: true,
      stockManagement: true,
    },
  },
  [BusinessType.CAFETERIA]: {
    businessType: BusinessType.CAFETERIA,
    requiresKitchen: true,
    orderStatusFlow: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ],
    defaultKitchenMode: 'both',
    skipStatuses: [],
    features: {
      kitchenDashboard: true,
      thermalPrint: true,
      preparationTime: true,
      priorityQueue: true,
      stockManagement: true,
    },
  },
  [BusinessType.ACADEMIA_ALIMENTOS]: {
    businessType: BusinessType.ACADEMIA_ALIMENTOS,
    requiresKitchen: true,
    orderStatusFlow: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ],
    defaultKitchenMode: 'both',
    skipStatuses: [],
    features: {
      kitchenDashboard: true,
      thermalPrint: true,
      preparationTime: true,
      priorityQueue: true,
      stockManagement: true,
    },
  },
  [BusinessType.OUTROS]: {
    businessType: BusinessType.OUTROS,
    requiresKitchen: true, // Padrão: assume que precisa de cozinha
    orderStatusFlow: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ],
    defaultKitchenMode: 'both',
    skipStatuses: [],
    features: {
      kitchenDashboard: true,
      thermalPrint: true,
      preparationTime: true,
      priorityQueue: true,
      stockManagement: true,
    },
  },
}

/**
 * Obtém o workflow de um tipo de negócio
 */
export function getBusinessWorkflow(businessType: string | null): BusinessWorkflow {
  if (!businessType) {
    return BUSINESS_WORKFLOWS[BusinessType.OUTROS]
  }
  return BUSINESS_WORKFLOWS[businessType as BusinessType] || BUSINESS_WORKFLOWS[BusinessType.OUTROS]
}

/**
 * Verifica se um tipo de negócio requer cozinha
 */
export function requiresKitchen(businessType: string | null): boolean {
  return getBusinessWorkflow(businessType).requiresKitchen
}

/**
 * Obtém o fluxo de status para um tipo de negócio
 */
export function getOrderStatusFlow(businessType: string | null): OrderStatus[] {
  return getBusinessWorkflow(businessType).orderStatusFlow
}

/**
 * Verifica se um status pode ser pulado para um tipo de negócio
 */
export function canSkipStatus(
  businessType: string | null,
  status: OrderStatus
): boolean {
  return getBusinessWorkflow(businessType).skipStatuses.includes(status)
}

/**
 * Verifica se um tipo de negócio tem uma feature específica
 */
export function hasFeature(
  businessType: string | null,
  feature: keyof BusinessWorkflow['features']
): boolean {
  return getBusinessWorkflow(businessType).features[feature]
}


