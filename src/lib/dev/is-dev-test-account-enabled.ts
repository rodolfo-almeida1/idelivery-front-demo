/**
 * Conta/rotas de teste do editor — somente ambiente local de desenvolvimento.
 * Em produção (NODE_ENV=production) nunca habilita, mesmo com flag no .env.
 */
export function isDevTestAccountEnabled(): boolean {
  if (process.env.NODE_ENV === 'production') return false
  if (process.env.NODE_ENV !== 'development') return false
  if (process.env.ENABLE_DEV_MENU_EDITOR_TEST === 'false') return false
  return true
}
