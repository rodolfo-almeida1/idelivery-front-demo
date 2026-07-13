import { Megaphone } from 'lucide-react'

export default function TrafegoPagoPage() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-4 text-center">
      <div className="mb-4 rounded-2xl bg-blue-50 p-4 dark:bg-blue-950/40">
        <Megaphone className="h-10 w-10 text-blue-600 dark:text-blue-400" />
      </div>
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Tráfego Pago</h1>
      <p className="mt-2 max-w-md text-sm text-gray-600 dark:text-gray-400">
        Aquisição de clientes via Meta Ads e campanhas pagas estará disponível em breve nesta área.
      </p>
      <span className="mt-6 inline-flex rounded-full bg-amber-100 px-4 py-1.5 text-sm font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
        Em breve
      </span>
    </div>
  )
}
