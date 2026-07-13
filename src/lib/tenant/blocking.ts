import { TenantStatus } from '@prisma/client'

type TenantBlockingInput = {
  status: TenantStatus | string
  isBlocked: boolean
  subscriptionPlan?: string | null
  subscriptionEnds?: Date | string | null
  storePaused?: boolean
  blockedReason?: string | null
}

export function isManualStorePause(input: Pick<TenantBlockingInput, 'isBlocked' | 'blockedReason'>): boolean {
  return input.isBlocked && String(input.blockedReason || '').toUpperCase() === 'PAUSED_BY_TENANT'
}

export function isStoreOperationallyPaused(
  input: Pick<TenantBlockingInput, 'storePaused' | 'isBlocked' | 'blockedReason'>
): boolean {
  return Boolean(input.storePaused) || isManualStorePause(input)
}

export function isSubscriptionAccountBlocked(input: TenantBlockingInput): boolean {
  const plan = String(input.subscriptionPlan || '').toUpperCase()
  const isFree = plan === 'FREE'
  const ends =
    input.subscriptionEnds instanceof Date
      ? input.subscriptionEnds
      : input.subscriptionEnds
        ? new Date(input.subscriptionEnds)
        : null
  const freeTrialExpired = isFree && ends != null && !Number.isNaN(ends.getTime()) && ends.getTime() <= Date.now()
  if (freeTrialExpired) return true

  if (input.status === TenantStatus.SUSPENDED || input.status === TenantStatus.BLOCKED) {
    return true
  }
  if (!input.isBlocked) return false
  return !isManualStorePause(input)
}
