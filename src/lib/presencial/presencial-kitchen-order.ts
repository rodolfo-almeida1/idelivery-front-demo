/** Reexporta implementação unificada cozinha + copa/bar. */
export {
  PRESENCIAL_KITCHEN_ORDER_PREFIX,
  PRESENCIAL_BAR_ORDER_PREFIX,
  PRESENCIAL_PREP_ORDER_PREFIX,
  buildPresencialPrepExternalOrderId as buildPresencialKitchenExternalOrderId,
  buildPresencialPrepExternalOrderId,
  isPresencialKitchenOrder,
  isPresencialBarOrder,
  isPresencialPrepOrder,
  parsePresencialPrepStation,
  parsePresencialKitchenComandaId,
  sendComandaItemsToKitchen,
  sendComandaItemsToPrepStation,
  syncComandaItemsKitchenStatus,
  closePresencialKitchenOrdersForComanda,
  closePresencialPrepOrdersForComanda,
} from '@/lib/presencial/presencial-prep-order'
