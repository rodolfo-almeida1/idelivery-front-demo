'use client'

import { BookOpen, ShieldAlert, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PrintAssistantDownloadLink } from './PrintAssistantDownloadLink'
import {
  PRINT_ASSISTANT_INSTALLER_VERSION,
  printAssistantInstallerFilename,
} from '@/lib/print/print-assistant-installer'
import { detectWindowsInstallerArch } from '@/lib/print/detect-windows-installer-arch'

type Props = {
  open: boolean
  onClose: () => void
}

function Step(props: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
        {props.n}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-sm font-semibold text-gray-900 dark:text-white">{props.title}</p>
        <div className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{props.children}</div>
      </div>
    </li>
  )
}

export function PrintAssistantInstallTutorialModal({ open, onClose }: Props) {
  if (!open) return null

  const detectedArch =
    typeof navigator !== 'undefined' ? detectWindowsInstallerArch(navigator.userAgent) : 'x64'
  const installerFilename = printAssistantInstallerFilename(detectedArch)

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-assistant-tutorial-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/50"
        aria-label="Fechar"
        onClick={onClose}
      />
      <div className="relative z-10 flex max-h-[min(92vh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900 sm:rounded-2xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              <BookOpen className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="print-assistant-tutorial-title"
                className="text-lg font-bold text-gray-900 dark:text-white"
              >
                Como instalar o Assistente no Windows
              </h2>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Programa oficial do iDelivery para impressão automática na sua loja.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <ol className="space-y-5">
            <Step n={1} title="Baixar o instalador">
              Clique em <strong>Baixar v{PRINT_ASSISTANT_INSTALLER_VERSION}</strong> nesta página. O site
              detecta automaticamente se o Windows é <strong>32 ou 64 bits</strong> e baixa o arquivo certo (
              <span className="font-mono text-xs">{installerFilename}</span>). Salve na pasta{' '}
              <strong>Downloads</strong>.
              <div className="mt-2">
                <PrintAssistantDownloadLink
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  compact
                />
              </div>
            </Step>

            <Step n={2} title="Se o navegador bloquear o download">
              No <strong>Chrome</strong> ou <strong>Edge</strong>, se aparecer aviso de arquivo suspeito, clique na
              seta ao lado do download e escolha <strong>Manter</strong> ou{' '}
              <strong>Manter mesmo assim</strong>. O arquivo veio do site oficial do iDelivery.
            </Step>

            <Step n={3} title="Abrir o instalador">
              Dê dois cliques no arquivo baixado. Se aparecer{' '}
              <strong>O Windows protegeu seu PC</strong>, clique em <strong>Mais informações</strong> e depois em{' '}
              <strong>Executar assim mesmo</strong>. Isso é normal em programas novos; não é vírus.
            </Step>

            <Step n={4} title="Concluir a instalação">
              Siga o assistente (Avançar / Instalar). Na tela de opções, deixe marcado{' '}
              <strong>Iniciar automaticamente ao ligar o Windows</strong> (recomendado). Se já tinha uma versão
              antiga, o novo instalador atualiza por cima — feche o assistente antes, se estiver aberto.
            </Step>

            <Step n={5} title="Abrir e conectar">
              Abra pelo menu <strong>Iniciar</strong> → <strong>iDelivery Assistente</strong>, ou pelo ícone na
              bandeja (perto do relógio). Faça login com o <strong>mesmo e-mail e senha</strong> do painel.
            </Step>

            <Step n={6} title="Configurar impressoras no painel">
              Aqui em <strong>Configurações → Impressão</strong>, cadastre cada impressora (caixa, cozinha, bar…)
              com <strong>IP</strong> ou <strong>nome USB no Windows</strong>. Salve e ative o Assistente. No PC, o
              programa só mostra quais estão <strong>Ativas</strong> ou <strong>Inativas</strong> — use{' '}
              <strong>Atualizar</strong> para conferir.
            </Step>
          </ol>

          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/90 p-4 dark:border-amber-900/50 dark:bg-amber-950/30">
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
              <div>
                <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                  Ainda bloqueia depois disso?
                </p>
                <p className="mt-1 text-xs leading-relaxed text-amber-950/90 dark:text-amber-100/90">
                  Tente nesta ordem (só no computador da loja):
                </p>
                <ol className="mt-2 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-amber-950/95 dark:text-amber-100/90">
                  <li>
                    <strong>Histórico de proteção:</strong> abra <strong>Segurança do Windows</strong> →{' '}
                    <strong>Proteção contra vírus e ameaças</strong> → <strong>Histórico de proteção</strong>. Se o
                    instalador ou o &quot;iDelivery Assistente&quot; estiver bloqueado, use{' '}
                    <strong>Permitir</strong> / <strong>Restaurar</strong>.
                  </li>
                  <li>
                    <strong>Pasta de exclusão:</strong> em <strong>Proteção contra vírus e ameaças</strong> →{' '}
                    <strong>Gerenciar configurações</strong> → <strong>Exclusões</strong> →{' '}
                    <strong>Adicionar uma exclusão</strong> → <strong>Pasta</strong>. Inclua a pasta onde instalou, por
                    exemplo:{' '}
                    <span className="font-mono text-[10px]">
                      C:\Users\SEU_NOME\AppData\Local\Programs\iDelivery Assistente
                    </span>{' '}
                    (ou <span className="font-mono text-[10px]">Arquivos de Programas\iDelivery Assistente</span> se
                    escolheu instalar para todos os usuários).
                  </li>
                  <li>
                    <strong>SmartScreen (último recurso):</strong> <strong>Segurança do Windows</strong> →{' '}
                    <strong>Controle de aplicativos e do navegador</strong> →{' '}
                    <strong>Configurações de proteção baseada em reputação</strong> → desative temporariamente{' '}
                    <strong>Verificação de aplicativos e arquivos</strong>. Instale o assistente, teste a impressão e{' '}
                    <strong>reative a proteção</strong> em seguida.
                  </li>
                </ol>
                <p className="mt-3 text-[11px] text-amber-900/80 dark:text-amber-200/80">
                  Desativar proteções deixa o PC mais exposto. Use só se necessário e volte a ativar depois. Em dúvida,
                  chame o suporte iDelivery.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="shrink-0 border-t border-gray-100 px-5 py-4 dark:border-gray-800">
          <Button type="button" className="w-full bg-blue-600 hover:bg-blue-700" onClick={onClose}>
            Entendi
          </Button>
        </div>
      </div>
    </div>
  )
}
