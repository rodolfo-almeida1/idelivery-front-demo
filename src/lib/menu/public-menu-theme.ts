export type PublicMenuTheme = {
  accentColor: string
  pageBg: string
  textPrimary: string
  textSecondary: string
  textMuted: string
  cardBg: string
  cardBorder: string
  surfaceMuted: string
  inputBg: string
  inputBorder: string
  isDark: boolean
  pageBackgroundImage?: string
}

type TenantThemeSource = {
  menuTheme?: string | null
  buttonColor?: string | null
  primaryColor?: string | null
  secondaryColor?: string | null
  menuBackgroundImage?: string | null
}

/** Mesmas regras de tema do cardápio público (`MenuClient`). */
export function resolvePublicMenuTheme(tenant?: TenantThemeSource | null): PublicMenuTheme {
  const theme = tenant?.menuTheme || 'LIGHT'
  const isDark = theme === 'DARK'
  const isCustom = theme === 'CUSTOM'
  const accentColor = tenant?.buttonColor || '#3b82f6'

  const pageBg = isDark ? '#0f0f0f' : isCustom ? tenant?.primaryColor || '#ffffff' : '#f5f5f5'
  const textPrimary = isDark ? '#f5f5f5' : isCustom ? tenant?.secondaryColor || '#1a1a1a' : '#111827'
  const textSecondary = isDark ? '#a0a0a0' : '#6b7280'
  const textMuted = isDark ? '#737373' : '#9ca3af'
  const cardBg = isDark ? '#1a1a1a' : '#ffffff'
  const cardBorder = isDark ? '#2a2a2a' : '#e5e7eb'
  const surfaceMuted = isDark ? '#262626' : '#f9fafb'
  const inputBg = isDark ? '#1f1f1f' : '#ffffff'
  const inputBorder = isDark ? '#3f3f3f' : '#e5e7eb'

  return {
    accentColor,
    pageBg,
    textPrimary,
    textSecondary,
    textMuted,
    cardBg,
    cardBorder,
    surfaceMuted,
    inputBg,
    inputBorder,
    isDark,
    pageBackgroundImage: tenant?.menuBackgroundImage || undefined,
  }
}

export function publicMenuThemePageStyle(theme: PublicMenuTheme): Record<string, string | undefined> {
  return {
    backgroundColor: theme.pageBg,
    color: theme.textPrimary,
    backgroundImage: theme.pageBackgroundImage ? `url(${theme.pageBackgroundImage})` : undefined,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundAttachment: 'fixed',
    backgroundRepeat: 'no-repeat',
  }
}
