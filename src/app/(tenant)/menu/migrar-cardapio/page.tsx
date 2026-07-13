import { MenuImportAssistant } from '@/components/tenant/MenuImportAssistant'

export default function MenuMigratePage() {
  return (
    <div className="w-full space-y-4">
      <div className="mb-4 md:mb-6 mobile-title-padding">
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">
          Migrar Cardápio
        </h1>
        <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">
          Traga seu cardápio antigo de forma prática: envie um arquivo ou use IA + link do cardápio atual.
        </p>
      </div>

      <MenuImportAssistant
        title="Importe seu cardápio em poucos passos"
        description="Escolha o método, confira a prévia e confirme a importação com segurança."
        allowedMethods={['FILE', 'AI_SCRAPING']}
      />
    </div>
  )
}
