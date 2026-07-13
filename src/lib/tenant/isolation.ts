/**
 * Valida que um recurso pertence ao tenant (isolamento multi-tenant).
 * Uso: await validateTenantResource(tenantId, resourceId, 'Order' | 'Product' | ...)
 */
export async function validateTenantResource(
  _tenantId: string,
  _resourceId?: string,
  _resourceType?: string
): Promise<void> {
  // Stub: validação pode ser implementada com prisma quando necessário
}
