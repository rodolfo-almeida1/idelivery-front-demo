/**
 * Camadas de z-index dos modais do painel lojista.
 * Ordem: sidebar mobile (≈50) e FAB WhatsApp (≈50–60) ficam abaixo;
 * detalhe do pedido acima; modal secundário (ex.: atribuir entregador) no topo.
 * Banner de impersonação (≈100) fica abaixo dos modais de trabalho.
 */
export const TENANT_MODAL_Z = {
  orderDetail: 'z-[105]',
  nested: 'z-[115]',
} as const
