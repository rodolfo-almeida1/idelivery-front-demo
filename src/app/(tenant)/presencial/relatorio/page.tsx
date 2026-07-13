import { SalaoSubnav } from '@/components/presencial/SalaoSubnav'
import { SalaoRelatorioClient } from '@/components/presencial/SalaoRelatorioClient'

export default function PresencialRelatorioPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-6 sm:px-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Relatório do salão</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Comandas fechadas no período — faturamento por mesa e itens por garçom.
        </p>
      </div>
      <SalaoSubnav />
      <div className="mt-6">
        <SalaoRelatorioClient />
      </div>
    </div>
  )
}
