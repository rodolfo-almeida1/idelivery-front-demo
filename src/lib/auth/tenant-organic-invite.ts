import { createHash, randomUUID } from 'crypto'

function inviteSecret(): string {
  return process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || 'tenant-invite-fallback'
}

/** Hash do token de convite (armazenado no banco). */
export function hashTenantOrganicInviteToken(plainToken: string): string {
  return createHash('sha256')
    .update(`tenant-organic-invite-v1:${inviteSecret()}:${plainToken}`)
    .digest('hex')
}

export function newOrganicInvitePlainToken(): string {
  return randomUUID()
}
