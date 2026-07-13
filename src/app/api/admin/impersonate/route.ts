import { NextRequest, NextResponse } from 'next/server'
import { getToken } from 'next-auth/jwt'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma/client'
import { UserRole } from '@prisma/client'
import { createAuditLog } from '@/lib/utils/audit'
import { AuditAction } from '@prisma/client'

/**
 * POST /api/admin/impersonate - Impersonar lojista (apenas SuperAdmin)
 * Define cookie e redireciona direto ao tenant-dashboard (sem trocar sessão)
 */
export async function POST(request: NextRequest) {
  try {
    const token = await getToken({
      req: request,
      secret: process.env.NEXTAUTH_SECRET,
    })

    if (!token || token.role !== 'SUPER_ADMIN') {
      return NextResponse.json(
        { success: false, error: 'Acesso negado. Apenas administradores master podem realizar esta ação.' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const tenantId = body.tenantId as string

    if (!tenantId) {
      return NextResponse.json(
        { success: false, error: 'tenantId é obrigatório' },
        { status: 400 }
      )
    }

    const tenantOwner = await prisma.user.findFirst({
      where: {
        tenantId,
        role: UserRole.TENANT_OWNER,
      },
    })

    if (!tenantOwner) {
      return NextResponse.json(
        { success: false, error: 'Dono da loja não encontrado para realizar o login.' },
        { status: 404 }
      )
    }

    await createAuditLog({
      action: AuditAction.LOGIN,
      entityType: 'IMPERSONATION',
      entityId: tenantId,
      userId: token.sub!,
      notes: `Administrador master iniciou impersonação do lojista ID: ${tenantId}`,
    })

    const cookieStore = await cookies()
    cookieStore.set('admin_impersonating_tenant_id', tenantId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60,
      path: '/',
    })

    return NextResponse.json({
      success: true,
      redirect: '/tenant-dashboard',
    })
  } catch (error) {
    console.error('[admin/impersonate] Erro:', error)
    return NextResponse.json(
      { success: false, error: 'Erro interno' },
      { status: 500 }
    )
  }
}
