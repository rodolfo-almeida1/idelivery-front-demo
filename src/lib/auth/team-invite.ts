import { createHash, randomUUID } from 'crypto'

const INVITE_TTL_DAYS = 7

function inviteSecret(): string {
  return process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || 'tenant-invite-fallback'
}

export function hashTeamInviteToken(plainToken: string): string {
  return createHash('sha256')
    .update(`tenant-team-invite-v1:${inviteSecret()}:${plainToken}`)
    .digest('hex')
}

export function newTeamInvitePlainToken(): string {
  return randomUUID()
}

export function teamInviteExpiresAt(): Date {
  const d = new Date()
  d.setDate(d.getDate() + INVITE_TTL_DAYS)
  return d
}

export function buildTeamInviteUrl(plainToken: string, baseUrl?: string): string {
  const base = baseUrl || process.env.NEXT_PUBLIC_APP_URL || 'https://painel.idelivery.app'
  return `${base.replace(/\/$/, '')}/convite/equipe?token=${encodeURIComponent(plainToken)}`
}
