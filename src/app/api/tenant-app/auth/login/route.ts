import { NextRequest, NextResponse } from 'next/server'
import {
  canAccessTenantPanel,
  resolvePanelUserFromCredentials,
} from '@/lib/auth/credentials-login-shared'
import { signTenantAppJwt } from '@/lib/tenant-app/jwt'

export async function POST(request: NextRequest) {
  try {
    const secret = process.env.NEXTAUTH_SECRET
    if (!secret) {
      return NextResponse.json({ error: 'Servidor não configurado' }, { status: 500 })
    }

    const body = (await request.json().catch(() => null)) as {
      email?: string
      password?: string
      tenantSlug?: string | null
    } | null

    const email = body?.email
    const password = body?.password
    if (!email || !password) {
      return NextResponse.json({ error: 'E-mail e senha obrigatórios' }, { status: 400 })
    }

    const resolved = await resolvePanelUserFromCredentials({
      email,
      password,
      tenantSlug: body?.tenantSlug ?? undefined,
    })

    if (!resolved.ok) {
      if (resolved.reason === 'multi_tenant') {
        return NextResponse.json(
          { error: 'multi_tenant', tenants: resolved.options },
          { status: 409 }
        )
      }
      return NextResponse.json({ error: 'Credenciais inválidas' }, { status: 401 })
    }

    const user = resolved.user
    if (!canAccessTenantPanel(user) || !user.tenantId) {
      return NextResponse.json(
        { error: 'Use o painel web para este tipo de conta' },
        { status: 403 }
      )
    }

    const token = signTenantAppJwt({
      userId: user.id,
      tenantId: user.tenantId,
      role: user.role,
      secret,
    })

    return NextResponse.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        tenantId: user.tenantId,
        tenantSlug: user.tenant?.slug ?? null,
        tenantName: user.tenant?.name ?? null,
      },
    })
  } catch (e) {
    console.error('tenant-app login:', e)
    return NextResponse.json({ error: 'Erro ao entrar' }, { status: 500 })
  }
}
