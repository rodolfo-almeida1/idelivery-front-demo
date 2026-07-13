import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import {
  parseStudioCreditsExternalReference,
  STUDIO_CREDIT_PACKS,
  type StudioCreditPackId,
} from '@/lib/studio/credit-packs'

/** Webhook Mercado Pago → credita tenant se pagamento aprovado e valores batem com o pacote (idempotente). */
export async function tryFulfillStudioCreditsPayment(payment: {
  id?: unknown
  status?: unknown
  external_reference?: unknown
  transaction_amount?: unknown
  metadata?: { external_reference?: unknown }
}): Promise<boolean> {
  const status = String(payment?.status || '').toLowerCase()
  if (status !== 'approved') return false

  const mpId = String(payment?.id || '').trim()
  if (!mpId) return false

  const parsed =
    parseStudioCreditsExternalReference(payment.external_reference) ||
    parseStudioCreditsExternalReference((payment.metadata as { external_reference?: unknown } | undefined)?.external_reference)

  if (!parsed) return false

  const pack = STUDIO_CREDIT_PACKS[parsed.packId as StudioCreditPackId]
  if (!pack || pack.id !== parsed.packId) return false

  const amount = Number(payment.transaction_amount)
  if (!Number.isFinite(amount) || Math.abs(amount - pack.priceBrl) > 0.06) {
    console.warn('[studio-credits] valor divergente do pacote:', {
      mpId,
      amount,
      expected: pack.priceBrl,
      packId: pack.id,
    })
    return false
  }

  const tenantExists = await prisma.tenant.findUnique({
    where: { id: parsed.tenantId },
    select: { id: true },
  })
  if (!tenantExists) return false

  try {
    await prisma.$transaction(async (tx) => {
      await tx.studioCreditFulfillment.create({
        data: {
          mercadoPagoPaymentId: mpId,
          tenantId: parsed.tenantId,
          credits: pack.credits,
          packId: pack.id,
          amountBrl: amount,
        },
      })

      await tx.tenant.update({
        where: { id: parsed.tenantId },
        data: { studioImageCredits: { increment: pack.credits } },
      })
    })
    return true
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return true
    }
    console.error('[studio-credits] falha ao registrar fulfillment:', e)
    throw e
  }
}
