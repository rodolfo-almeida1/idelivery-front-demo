import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { Toaster } from 'sonner'
import './globals.css'
import { ThemeProvider } from '@/components/providers/ThemeProvider'
import { ErrorBoundaryProvider } from '@/components/providers/ErrorBoundaryProvider'
import { SessionProvider } from '@/components/providers/SessionProvider'
import { ServiceWorkerLegacyCleanup } from '@/components/providers/ServiceWorkerLegacyCleanup'

const inter = Inter({ subsets: ['latin'] })

const metadataBaseHost = (process.env.NEXT_PUBLIC_APP_DOMAIN || 'painel.idelivery.app').replace(
  /^https?:\/\//,
  ''
)

/** themeColor deve ficar em viewport (Next 14+); evita avisos e comportamento inconsistente no <head>. */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#1e3a8a',
}

export const metadata: Metadata = {
  metadataBase: new URL(`https://${metadataBaseHost}`),
  title: {
    default: 'iDelivery',
    template: '%s - iDelivery',
  },
  description: 'Plataforma SaaS Multi-tenant de Delivery e Gestão para estabelecimentos comerciais',
  manifest: '/manifest.json',
  icons: {
    icon: '/favicon-icon.png',
    apple: '/favicon-icon.png',
    shortcut: '/favicon-icon.png',
  },
}

const THEME_BOOT_SCRIPT = `
(function() {
  try {
    var theme = localStorage.getItem('theme') ||
      (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className={inter.className}>
        {/* Não usar <head> manual no root: em produção pode impedir o Next de injetar folhas CSS (_next/static). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <ServiceWorkerLegacyCleanup />
        <ThemeProvider>
          <SessionProvider>
            <ErrorBoundaryProvider>
              {children}
              <Toaster richColors position="top-center" />
            </ErrorBoundaryProvider>
          </SessionProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}

