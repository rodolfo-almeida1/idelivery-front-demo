import { prisma } from '@/lib/prisma/client'
import { AuditAction } from '@prisma/client'
import { headers } from 'next/headers'

/**
 * Cria um log de auditoria no sistema
 */
export async function createAuditLog({
  action,
  entityType,
  entityId,
  tenantId,
  userId,
  changes,
  notes
}: {
  action: AuditAction
  entityType: string
  entityId?: string
  tenantId?: string
  userId?: string
  changes?: any
  notes?: string
}) {
  try {
    const headersList = await headers()
    const ipAddress = headersList.get('x-forwarded-for') || headersList.get('x-real-ip') || '0.0.0.0'
    const userAgent = headersList.get('user-agent') || 'unknown'
    const normalizedChanges = (() => {
      const base = changes && typeof changes === 'object' ? { ...changes } : (changes ? { value: changes } : {})
      if (notes) base.notes = notes
      return Object.keys(base).length > 0 ? base : undefined
    })()

    return await prisma.auditLog.create({
      data: {
        action,
        entityType,
        entityId,
        tenantId,
        userId,
        changes: normalizedChanges,
        ipAddress,
        userAgent
      }
    })
  } catch (error) {
    console.error('Erro ao criar log de auditoria:', error)
    // Não lançamos erro para não travar a operação principal se o log falhar
  }
}
