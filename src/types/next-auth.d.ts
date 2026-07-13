import 'next-auth'
import type { TenantScope } from '@/lib/auth/tenant-permissions'

declare module 'next-auth' {
  interface User {
    id?: string
    role?: string
    tenantId?: string | null
    tenantScopes?: TenantScope[] | 'all'
  }

  interface Session {
    user: {
      id?: string
      name?: string | null
      email?: string | null
      image?: string | null
      role?: string
      tenantId?: string | null
      tenantScopes?: TenantScope[] | 'all'
    }
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    tenantScopes?: TenantScope[] | 'all'
  }
}
