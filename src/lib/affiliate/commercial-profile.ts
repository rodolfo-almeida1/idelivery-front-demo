import { Prisma, UserRole } from '@prisma/client'

/** Nota gravada ao criar perfil automático em /indique (programa de 30 dias). */
export const TENANT_REFERRAL_AUTO_NOTE =
  'Criado automaticamente pelo programa Indique e Ganhe (30 dias de plano).'

/** Perfil só do programa Indique e Ganhe — não é parceiro comercial. */
export function isTenantReferralOnlyProfile(
  profile: { notes: string | null; commissionPercent: number },
  userRole: UserRole
): boolean {
  return (
    userRole === UserRole.TENANT_OWNER &&
    profile.commissionPercent === 0 &&
    (profile.notes?.includes('Indique e Ganhe') ?? false)
  )
}

/**
 * Parceiros comerciais na listagem admin:
 * - role AFFILIATE (cadastro oficial), ou
 * - lojista que já indicou lojas (ex.: conta de teste + afiliação real).
 */
export const commercialAffiliateListWhere: Prisma.AffiliateProfileWhereInput = {
  OR: [
    { user: { role: UserRole.AFFILIATE } },
    { user: { referredTenants: { some: {} } } },
  ],
}

export function canManageCommercialAffiliateProfile(input: {
  userRole: UserRole
  referralCount: number
}): boolean {
  return input.userRole === UserRole.AFFILIATE || input.referralCount > 0
}
