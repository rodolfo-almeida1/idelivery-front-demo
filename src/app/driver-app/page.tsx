import Link from 'next/link'

/** Rota legada do WebView Capacitor — app oficial é Expo em `apps/driver-native`. */
export default function DriverAppLegacyPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-6 text-center text-slate-100">
      <h1 className="text-2xl font-bold">App Entregador iDelivery</h1>
      <p className="mt-3 max-w-md text-slate-400">
        O app mobile oficial não roda mais nesta página web. Instale o app nativo
        (iOS/Android) publicado pela loja ou use o build de desenvolvimento em{' '}
        <code className="text-sky-400">apps/driver-native</code>.
      </p>
      <p className="mt-6 text-sm text-slate-500">
        APIs: <code>/api/driver-app/*</code> — cadastro no painel em Entregadores.
      </p>
      <Link
        href="/login"
        className="mt-8 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white"
      >
        Ir ao painel
      </Link>
    </main>
  )
}