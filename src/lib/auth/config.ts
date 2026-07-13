import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from './options'

/**
 * Obtém a sessão do usuário atual
 */
export async function getCurrentSession() {
  return await getServerSession(authOptions)
}

/**
 * Requer autenticação - redireciona se não autenticado
 */
export async function requireAuth() {
  const session = await getCurrentSession()
  
  if (!session) {
    redirect('/login')
  }
  
  return session
}

/**
 * Requer role específico
 */
export async function requireRole(role: string | string[]) {
  const session = await requireAuth()
  const roles = Array.isArray(role) ? role : [role]
  
  if (!session.user.role || !roles.includes(session.user.role)) {
    redirect('/')
  }
  
  return session
}

