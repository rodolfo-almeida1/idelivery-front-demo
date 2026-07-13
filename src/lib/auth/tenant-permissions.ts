import type { StaffRole } from '@prisma/client'

/** Escopos de acesso ao painel do lojista. */
export const TENANT_SCOPES = [
  'dashboard',
  'orders',
  'pdv',
  'kitchen',
  'presencial',
  'menu',
  'marketing',
  'reports',
  'finance',
  'settings',
  'users',
  'atendimento',
] as const

export type TenantScope = (typeof TENANT_SCOPES)[number]

export type TeamPermissionPreset = 'manager' | 'kitchen' | 'pdv' | 'orders' | 'custom'

export type StaffPermissionsPayload = {
  preset: TeamPermissionPreset
  scopes: TenantScope[]
  /** Estações KDS permitidas; null/undefined = todas com KDS ativo. */
  prepStationSlugs?: string[] | null
}

export const TEAM_PRESET_LABELS: Record<Exclude<TeamPermissionPreset, 'custom'>, string> = {
  manager: 'Gerente',
  kitchen: 'Cozinha / KDS',
  pdv: 'PDV / Caixa',
  orders: 'Pedidos',
}

export const TEAM_PRESET_DESCRIPTIONS: Record<Exclude<TeamPermissionPreset, 'custom'>, string> = {
  manager: 'Operação do dia: pedidos, PDV, salão e painéis de preparo. Sem financeiro nem usuários.',
  kitchen: 'Apenas painéis de preparo (cozinha, bar, churrasqueira…).',
  pdv: 'PDV, salão e histórico de pedidos.',
  orders: 'Gestor e histórico de pedidos.',
}

const PRESET_SCOPES: Record<Exclude<TeamPermissionPreset, 'custom'>, TenantScope[]> = {
  manager: ['dashboard', 'orders', 'pdv', 'kitchen', 'presencial', 'menu', 'reports', 'atendimento'],
  kitchen: ['kitchen'],
  pdv: ['pdv', 'presencial', 'orders', 'dashboard'],
  orders: ['orders', 'dashboard'],
}

export function scopesForPreset(preset: TeamPermissionPreset, customScopes?: TenantScope[]): TenantScope[] {
  if (preset === 'custom' && customScopes?.length) return [...new Set(customScopes)]
  if (preset === 'custom') return ['dashboard']
  return [...PRESET_SCOPES[preset]]
}

export function staffRoleForPreset(preset: TeamPermissionPreset): StaffRole {
  switch (preset) {
    case 'manager':
      return 'MANAGER'
    case 'kitchen':
      return 'COOK'
    case 'pdv':
      return 'CASHIER'
    case 'orders':
      return 'SUPPORT'
    default:
      return 'SUPPORT'
  }
}

export function parseStaffPermissions(raw: unknown): StaffPermissionsPayload | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const preset = o.preset as TeamPermissionPreset
  if (!preset) return null
  const scopes = Array.isArray(o.scopes)
    ? (o.scopes.filter((s) => TENANT_SCOPES.includes(s as TenantScope)) as TenantScope[])
    : scopesForPreset(preset)
  return {
    preset,
    scopes,
    prepStationSlugs:
      o.prepStationSlugs === null || o.prepStationSlugs === undefined
        ? null
        : Array.isArray(o.prepStationSlugs)
          ? o.prepStationSlugs.filter((s): s is string => typeof s === 'string')
          : null,
  }
}

/** Dono e Super Admin (impersonando) têm acesso total. */
export function resolveUserTenantScopes(input: {
  role: string
  staffPermissions?: StaffPermissionsPayload | null
  isImpersonated?: boolean
}): TenantScope[] | 'all' {
  if (input.role === 'SUPER_ADMIN' || input.role === 'TENANT_OWNER') return 'all'
  if (input.isImpersonated) return 'all'
  return input.staffPermissions?.scopes?.length
    ? input.staffPermissions.scopes
    : ['dashboard']
}

export function hasTenantScope(
  scopes: TenantScope[] | 'all',
  required: TenantScope | TenantScope[]
): boolean {
  if (scopes === 'all') return true
  const needed = Array.isArray(required) ? required : [required]
  return needed.some((s) => scopes.includes(s))
}

/** Mapeia pathname → escopo necessário (primeiro match). */
export function requiredScopeForPath(pathname: string): TenantScope | null {
  const p = pathname.split('?')[0]
  if (p.startsWith('/kitchen') || p.startsWith('/prep/')) return 'kitchen'
  if (p.startsWith('/pdv') || p.startsWith('/caixa')) return 'pdv'
  if (p.startsWith('/presencial')) return 'presencial'
  if (p.startsWith('/orders')) return 'orders'
  if (p.startsWith('/reports')) return 'reports'
  if (p.startsWith('/withdrawals') || p.startsWith('/payments') || p.startsWith('/fiscal')) return 'finance'
  if (p.startsWith('/settings/usuarios')) return 'users'
  if (p.startsWith('/settings') || p.startsWith('/perfil') || p.startsWith('/operating-hours') || p.startsWith('/delivery-drivers')) return 'settings'
  if (p.startsWith('/menu') || p.startsWith('/products') || p.startsWith('/categories') || p.startsWith('/promotions') || p.startsWith('/coupons')) return 'menu'
  if (p.startsWith('/marketing')) return 'marketing'
  if (p.startsWith('/atendimento') || p.startsWith('/clients')) return 'atendimento'
  if (p.startsWith('/tenant-dashboard')) return 'dashboard'
  if (p.startsWith('/meu-plano')) return 'settings'
  return null
}

export function defaultLandingPath(scopes: TenantScope[] | 'all'): string {
  if (scopes === 'all') return '/tenant-dashboard'
  if (scopes.includes('kitchen') && scopes.length === 1) return '/kitchen'
  if (scopes.includes('pdv')) return '/pdv'
  if (scopes.includes('orders')) return '/orders'
  if (scopes.includes('dashboard')) return '/tenant-dashboard'
  if (scopes.includes('kitchen')) return '/kitchen'
  return '/tenant-dashboard'
}

export function canAccessPath(pathname: string, scopes: TenantScope[] | 'all'): boolean {
  const required = requiredScopeForPath(pathname)
  if (!required) return true
  return hasTenantScope(scopes, required)
}

export function formatPresetLabel(permissions: StaffPermissionsPayload | null): string {
  if (!permissions) return 'Funcionário'
  if (permissions.preset !== 'custom') return TEAM_PRESET_LABELS[permissions.preset]
  return 'Personalizado'
}
