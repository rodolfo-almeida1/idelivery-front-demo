import { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { prisma } from '@/lib/prisma/client'
import bcrypt from 'bcryptjs'
import { cookies } from 'next/headers'
import {
  bcryptMatchAny,
  emailLookupVariants,
  normalizeLoginEmail,
  passwordVariants,
  resolvePanelUserFromCredentials,
} from '@/lib/auth/credentials-login-shared'
import { verifyTotpToken } from '@/lib/auth/super-admin-totp'
import { loadTenantAccessForUser } from '@/lib/auth/load-tenant-access'

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
        tenantSlug: { label: 'Tenant Slug', type: 'text' },
        totpCode: { label: 'Código 2FA', type: 'text' },
      },
      async authorize(credentials) {
        // Verifica se há um cookie de impersonação (apenas se for admin master)
        // Nota: O authorize roda no servidor, então podemos ler cookies
        const cookieStore = await cookies()
        const impersonatedUserId = cookieStore.get('admin_impersonating_user_id')?.value

        // Impersonação: admin master acessa loja sem senha (cookie setado pela server action)
        if (impersonatedUserId) {
          const user = await prisma.user.findUnique({
            where: { id: impersonatedUserId },
            include: { tenant: true },
          })

          if (user) {
            // Limpa o cookie após uso (segurança - uso único)
            cookieStore.set('admin_impersonating_user_id', '', { maxAge: 0, path: '/' })
            return {
              id: user.id,
              email: user.email,
              name: user.name,
              role: user.role,
              tenantId: user.tenantId,
              isImpersonated: true,
              tenantScopes: 'all' as const,
            }
          }
        }

        if (!credentials?.email || !credentials?.password) {
          return null
        }

        const emailLogin = normalizeLoginEmail(credentials.email)
        const emailVariants = emailLookupVariants(emailLogin)
        const pwdTry = passwordVariants(credentials.password)

        // SuperAdmin: só entra se a senha bater. Se existir registro com mesmo e-mail mas senha errada,
        // NÃO retornar null aqui — o lojista pode ter User com o mesmo e-mail (ou só errou a senha do master).
        const superAdmin = await prisma.superAdmin.findFirst({
          where: { OR: emailVariants.map((e) => ({ email: { equals: e, mode: 'insensitive' as const } })) },
          select: {
            id: true,
            email: true,
            name: true,
            password: true,
            totpEnabled: true,
            totpSecret: true,
          },
        })

        if (superAdmin && (await bcryptMatchAny(superAdmin.password, pwdTry))) {
          const wantsTotp =
            superAdmin.totpEnabled === true &&
            typeof superAdmin.totpSecret === 'string' &&
            superAdmin.totpSecret.length > 0
          const totpCleaned = String(
            (credentials as Record<string, unknown>).totpCode ?? ''
          ).replace(/\D/g, '')

          if (wantsTotp) {
            if (totpCleaned.length !== 6) {
              throw new Error('SUPER_ADMIN_TOTP_REQUIRED')
            }
            const secret = superAdmin.totpSecret as string
            if (!verifyTotpToken(secret, totpCleaned)) {
              return null
            }
          }

          return {
            id: superAdmin.id,
            email: superAdmin.email,
            name: superAdmin.name,
            role: 'SUPER_ADMIN' as any,
            tenantId: null,
          }
        }

        const resolved = await resolvePanelUserFromCredentials({
          email: credentials.email,
          password: credentials.password,
          tenantSlug: credentials.tenantSlug,
        })

        if (!resolved.ok) {
          if (resolved.reason === 'multi_tenant') {
            throw new Error(
              `MULTI_TENANT_REQUIRED:${Buffer.from(JSON.stringify(resolved.options), 'utf-8').toString('base64url')}`
            )
          }
          return null
        }

        const user = resolved.user
        const access = user.tenantId
          ? await loadTenantAccessForUser(user.id, user.tenantId, user.role)
          : null
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          tenantId: user.tenantId,
          tenantScopes: access?.scopes ?? 'all',
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = user.role
        token.tenantId = user.tenantId
        token.id = user.id
        // @ts-ignore
        token.isImpersonated = user.isImpersonated || false
        // @ts-ignore
        token.tenantScopes = user.tenantScopes ?? 'all'
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string
        session.user.role = token.role as any
        session.user.tenantId = token.tenantId as string | null
        // @ts-ignore
        session.user.isImpersonated = token.isImpersonated || false
        // @ts-ignore
        session.user.tenantScopes = token.tenantScopes ?? 'all'
      }
      return session
    },
    async redirect({ url, baseUrl }) {
      // Se a URL contém callbackUrl, usa ela
      if (url.includes('callbackUrl=')) {
        const callbackUrl = new URL(url, baseUrl).searchParams.get('callbackUrl')
        if (callbackUrl) {
          return `${baseUrl}${callbackUrl}`
        }
      }
      // Redireciona baseado no role (será feito no cliente via login page)
      // Retorna a página de login para que o cliente faça o redirecionamento
      return `${baseUrl}/login`
    },
  },
  pages: {
    signIn: '/login',
    signOut: '/sair',
    error: '/login',
  },
  session: {
    strategy: 'jwt',
  },
}

