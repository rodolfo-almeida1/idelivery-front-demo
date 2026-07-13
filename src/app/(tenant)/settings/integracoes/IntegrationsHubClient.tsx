'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useState } from 'react'
import {
  Calculator,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Settings,
  ShoppingBag,
  Store,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { completeIfoodOauthLink, startIfoodOauthLink } from '@/app/actions/ifood-oauth-link'
import { saveTenantIfoodIntegration } from '@/app/actions/ifood-integration'
import { saveTenantQueroDeliveryIntegration } from '@/app/actions/quero-delivery-integration'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { StoreFormSwitch } from '@/components/tenant/store-admin/StoreFormSwitch'
import { cn } from '@/lib/utils'
import {
  IfoodLogoIcon,
  IfoodLogoMark,
  QueroDeliveryLogoIcon,
  QueroDeliveryLogoMark,
} from '@/components/integrations/MarketplaceLogos'
import IntegrationsClient from './IntegrationsClient'

/** Portal do restaurante (autorizar app por código) — não o Developer. */
const IFOOD_PARTNER_PORTAL = 'https://portal.ifood.com.br/login'
const PARTNER_APP_NAME = 'iDelivery'

type WebhookRow = {
  id: string
  url: string
  name: string | null
  isActive: boolean
  secret: string
  events: string[]
}

type IfoodState = {
  initialEnabled: boolean
  initialMerchantId: string | null
  initialAutoAcceptOrders: boolean
  initialOnDemandDelivery: boolean
  webhookSecretConfigured: boolean
  /** OAuth concluído (servidor — não expõe token ao cliente) */
  oauthLinked: boolean
  webhookUrl: string
  initialOutboundStatusWebhookUrl: string | null
}

type QueroState = {
  initialEnabled: boolean
  initialPlaceId: string | null
  initialAutoAcceptOrders: boolean
  webhookSecretConfigured: boolean
  webhookUrl: string
  initialOutboundStatusWebhookUrl: string | null
}

function IntegrationCard(props: {
  accent: 'orange' | 'rose'
  title: string
  description: string
  statusActive: boolean
  logo: React.ReactNode
  docHref?: string
  onConfigure: () => void
}) {
  const { accent, title, description, statusActive, logo, docHref, onConfigure } = props
  const accentBtn =
    accent === 'orange'
      ? 'border-orange-900/60 bg-[#111827] text-orange-200 hover:bg-orange-950/40'
      : 'border-rose-900/60 bg-[#111827] text-rose-200 hover:bg-rose-950/40'

  return (
    <div className="flex flex-col rounded-xl border border-gray-700 bg-[#111827] p-4 shadow-sm">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg">
          {logo}
        </div>
        {docHref ? (
          <a
            href={docHref}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-800 hover:text-gray-300"
            aria-label="Abrir documentação"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
        ) : (
          <span className="w-7" />
        )}
      </div>
      <h3 className="text-base font-bold text-white">{title}</h3>
      <p className="mt-1 flex-1 text-sm text-gray-400">{description}</p>
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-gray-800 pt-4">
        <button
          type="button"
          onClick={onConfigure}
          className={cn(
            'inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition',
            accentBtn
          )}
        >
          <Settings className="h-4 w-4" />
          Configurar
        </button>
        <span
          className={cn(
            'text-sm font-medium',
            statusActive ? 'text-emerald-400' : 'text-gray-500'
          )}
        >
          {statusActive ? 'Ativa' : 'Inativa'}
        </span>
      </div>
    </div>
  )
}

type IntegrationModalBrand = 'ifood' | 'quero'

/** Painel Integrações usa fundo escuro fixo — modais seguem o mesmo visual (sem depender do tema global). */
const MODAL_SHELL = 'border-slate-700/80 bg-slate-950 text-slate-100'
const MODAL_HEADER_BORDER = 'border-slate-700/60'
const MODAL_CLOSE_BTN = 'text-slate-300 hover:bg-slate-800'
const MODAL_ROW = 'rounded-xl border border-slate-700/80 bg-slate-900/55 px-4 py-3'
const MODAL_INPUT =
  'border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500'
const MODAL_BTN_CANCEL =
  'rounded-lg border border-slate-600 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:bg-slate-800'
const MODAL_INFO_EMERALD = 'rounded-xl border border-emerald-800/50 bg-emerald-950/45 p-4'
const MODAL_INFO_AMBER = 'rounded-xl border border-amber-800/50 bg-amber-950/40 p-4'
const MODAL_INFO_BLUE = 'rounded-xl border border-blue-900/50 bg-blue-950/30 p-4'
const MODAL_DETAILS = 'rounded-xl border border-slate-700/70 bg-slate-900/45'

function ModalFrame(props: {
  title: string
  brand?: IntegrationModalBrand
  titleLogo?: React.ReactNode
  children: React.ReactNode
  footer: React.ReactNode
  onClose: () => void
}) {
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/55 backdrop-blur-[1px]"
        aria-label="Fechar"
        onClick={props.onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="integration-modal-title"
        className={cn(
          'dark relative z-10 flex max-h-[min(92vh,640px)] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border shadow-2xl sm:rounded-2xl',
          MODAL_SHELL
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={cn('flex shrink-0 items-center justify-between border-b px-5 py-4', MODAL_HEADER_BORDER)}>
          <div className="flex min-w-0 items-center gap-3">
            {props.titleLogo}
            <h2
              id="integration-modal-title"
              className="truncate text-lg font-bold text-slate-100"
            >
              {props.title}
            </h2>
          </div>
          <button type="button" onClick={props.onClose} className={cn('rounded-full p-2', MODAL_CLOSE_BTN)} aria-label="Fechar">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{props.children}</div>
        <div className={cn('shrink-0 border-t px-5 py-4', MODAL_HEADER_BORDER)}>{props.footer}</div>
      </div>
    </div>
  )
}

function ifoodRowClass() {
  return MODAL_ROW
}

function queroRowClass() {
  return MODAL_ROW
}

function IfoodConfigureModal(props: {
  open: boolean
  onClose: () => void
  data: IfoodState
  platformIfoodConfigured: boolean
}) {
  const router = useRouter()
  const idBase = useId()
  const [enabled, setEnabled] = useState(props.data.initialEnabled)
  const [merchantId, setMerchantId] = useState(props.data.initialMerchantId ?? '')
  const [autoAcceptOrders, setAutoAcceptOrders] = useState(props.data.initialAutoAcceptOrders)
  const [onDemandDelivery, setOnDemandDelivery] = useState(props.data.initialOnDemandDelivery)
  const [outboundStatusWebhookUrl, setOutboundStatusWebhookUrl] = useState(
    props.data.initialOutboundStatusWebhookUrl ?? ''
  )
  const [webhookSecret, setWebhookSecret] = useState('')
  const [clearWebhookSecret, setClearWebhookSecret] = useState(false)
  const [saving, setSaving] = useState(false)
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [linkBusy, setLinkBusy] = useState(false)
  const [completeBusy, setCompleteBusy] = useState(false)
  const [linkInfo, setLinkInfo] = useState<{ userCode: string; verificationUrlComplete: string } | null>(null)
  const [authCodeInput, setAuthCodeInput] = useState('')
  const [forceOauthRelink, setForceOauthRelink] = useState(false)

  useEffect(() => {
    if (!props.open) return
    setEnabled(props.data.initialEnabled)
    setMerchantId(props.data.initialMerchantId ?? '')
    setAutoAcceptOrders(props.data.initialAutoAcceptOrders)
    setOnDemandDelivery(props.data.initialOnDemandDelivery)
    setOutboundStatusWebhookUrl(props.data.initialOutboundStatusWebhookUrl ?? '')
    setWebhookSecret('')
    setClearWebhookSecret(false)
    setLinkInfo(null)
    setAuthCodeInput('')
    setForceOauthRelink(false)
  }, [props.open, props.data])

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(props.data.webhookUrl)
      setCopiedUrl(true)
      toast.success('URL copiada')
      setTimeout(() => setCopiedUrl(false), 2000)
    } catch {
      toast.error('Não foi possível copiar')
    }
  }

  const genSecret = () => {
    const s =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `ifood-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    setWebhookSecret(s)
    toast.message('Chave gerada — use a mesma no sistema que envia os pedidos para o iDelivery.')
  }

  const save = async () => {
    setSaving(true)
    const result = await saveTenantIfoodIntegration({
      enabled,
      merchantId,
      autoAcceptOrders,
      ifoodOnDemandDeliveryEnabled: onDemandDelivery,
      webhookSecret: webhookSecret.trim() || undefined,
      clearWebhookSecret,
      outboundStatusWebhookUrl,
    })
    setSaving(false)
    if (result.success) {
      toast.success('Integração iFood salva')
      setWebhookSecret('')
      setClearWebhookSecret(false)
      router.refresh()
      props.onClose()
    } else {
      toast.error(result.error)
    }
  }

  if (!props.open) return null

  return (
    <ModalFrame
      brand="ifood"
      title="Configurar iFood"
      titleLogo={<IfoodLogoMark height={22} />}
      onClose={props.onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={props.onClose}
            className={MODAL_BTN_CANCEL}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void save()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#EA1D2C] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#d41928] disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Salvar integração
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className={cn('flex items-center justify-between gap-4', ifoodRowClass())}>
          <div>
            <p className="text-sm font-semibold text-slate-100">Ativar integração iFood</p>
            <p className="text-xs text-slate-400">Pedidos entram no gestor com origem iFood</p>
          </div>
          <StoreFormSwitch
            id={`${idBase}-ifood-enabled`}
            checked={enabled}
            onChange={setEnabled}
            accent="ifood"
            aria-label="Ativar integração iFood"
          />
        </div>

        <div>
          <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-slate-100">
            <Store className="h-4 w-4 text-[#EA1D2C]" />
            Código da loja no iFood
          </label>
          <p className="mb-2 text-xs text-slate-400">
            Encontre no portal do iFood, no link do seu cardápio ou peça ao suporte iDelivery.
          </p>
          <input
            type="text"
            value={merchantId}
            onChange={(e) => setMerchantId(e.target.value)}
            placeholder="Cole o código da loja (formato com hífens)"
            className={cn('h-11 w-full rounded-xl border px-3 text-sm outline-none focus:border-[#EA1D2C] focus:ring-2 focus:ring-[#EA1D2C]/25', MODAL_INPUT)}
          />
        </div>

        {props.platformIfoodConfigured ? (
          <div className={cn('space-y-3', MODAL_INFO_EMERALD)}>
            <p className="text-sm font-semibold text-emerald-100">Vínculo com o iFood</p>
            {props.data.oauthLinked && !forceOauthRelink ? (
              <>
                <p className="text-xs leading-relaxed text-emerald-100/85">
                  Sua loja já está conectada. Os pedidos do iFood passam a aparecer aqui automaticamente quando a
                  integração estiver ativa.
                </p>
                <p className="text-xs leading-relaxed text-emerald-100/75">
                  Se os pedidos pararam de chegar, renove o vínculo OAuth (o token expira periodicamente).
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setForceOauthRelink(true)
                    setLinkInfo(null)
                    setAuthCodeInput('')
                  }}
                  className="inline-flex items-center justify-center rounded-lg border border-emerald-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-950/50"
                >
                  Renovar vínculo OAuth
                </button>
              </>
            ) : (
              <>
                <p className="text-xs leading-relaxed text-emerald-100/90">
                  Com o <strong>código da loja</strong> preenchido: clique em gerar código, autorize o app{' '}
                  <strong>{PARTNER_APP_NAME}</strong> no portal do iFood e cole abaixo o código que aparecer depois de
                  aceitar a conexão.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={linkBusy || !merchantId.trim()}
                    onClick={async () => {
                      setLinkBusy(true)
                      const r = await startIfoodOauthLink({ merchantId: merchantId.trim() })
                      setLinkBusy(false)
                      if (r.success) {
                        setLinkInfo({
                          userCode: r.userCode,
                          verificationUrlComplete: r.verificationUrlComplete,
                        })
                        toast.success('Código gerado — abrimos o portal do iFood.')
                        window.open(r.verificationUrlComplete, '_blank', 'noopener,noreferrer')
                      } else {
                        toast.error(r.error)
                      }
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {linkBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Gerar código e abrir portal
                  </button>
                  {linkInfo ? (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(linkInfo.userCode)
                          toast.success('Código copiado')
                        } catch {
                          toast.error('Não foi possível copiar')
                        }
                      }}
                    className="inline-flex items-center gap-2 rounded-lg border border-emerald-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-950/50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copiar código
                    </button>
                  ) : null}
                </div>
                {linkInfo ? (
                  <div className="rounded-lg border border-emerald-800/60 bg-slate-900 px-3 py-2 text-xs">
                    <p className="font-mono font-semibold text-emerald-100">{linkInfo.userCode}</p>
                    <p className="mt-1 text-[11px] text-emerald-200/80">
                      Se o navegador não abriu, use o link do portal ou copie o código acima em &quot;Ativar aplicativo
                      por código&quot;.
                    </p>
                  </div>
                ) : null}
                <div>
                  <label className="mb-1 block text-xs font-medium text-emerald-200">
                    Código de autorização (após permitir o app)
                  </label>
                  <input
                    type="text"
                    value={authCodeInput}
                    onChange={(e) => setAuthCodeInput(e.target.value)}
                    placeholder="Cole o código exibido no portal"
                    className={cn('h-10 w-full rounded-lg border px-3 text-sm', MODAL_INPUT)}
                  />
                </div>
                <button
                  type="button"
                  disabled={completeBusy || !authCodeInput.trim()}
                  onClick={async () => {
                    setCompleteBusy(true)
                    const r = await completeIfoodOauthLink({ authorizationCode: authCodeInput.trim() })
                    setCompleteBusy(false)
                    if (r.success) {
                      toast.success('Loja conectada ao iFood')
                      setAuthCodeInput('')
                      setLinkInfo(null)
                      setForceOauthRelink(false)
                      router.refresh()
                    } else {
                      toast.error(r.error)
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border-2 border-emerald-600 bg-slate-900 px-4 py-2 text-sm font-semibold text-emerald-100 hover:bg-emerald-950/50 disabled:opacity-50"
                >
                  {completeBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Concluir vínculo
                </button>
              </>
            )}
          </div>
        ) : (
          <p className="rounded-lg border border-amber-800/50 bg-amber-950/40 px-3 py-2 text-xs text-amber-100">
            A conexão automática com o iFood ainda não está disponível para sua conta. Entre em contato com o suporte
            iDelivery ou use as opções em <strong>Avançado</strong>, se orientado pela equipe.
          </p>
        )}

        <div className={cn('flex items-center justify-between gap-4', ifoodRowClass())}>
          <div>
            <p className="text-sm font-semibold text-slate-100">Aceitar pedidos automaticamente</p>
            <p className="text-xs text-slate-400">
              Confirma no iFood e no gestor ao chegar o pedido (prazo de ~8 min no parceiro)
            </p>
          </div>
          <StoreFormSwitch
            id={`${idBase}-ifood-auto`}
            checked={autoAcceptOrders}
            onChange={setAutoAcceptOrders}
            accent="ifood"
            aria-label="Aceitar pedidos automaticamente"
          />
        </div>

        <div className={cn('flex items-center justify-between gap-4', ifoodRowClass())}>
          <div>
            <p className="text-sm font-semibold text-slate-100">Entrega com entregadores iFood</p>
            <p className="text-xs text-slate-400">
              Marque se a loja usa entrega iFood (Sob Demanda). O gestor sincroniza o status: com entregador iFood,
              &quot;Pronto&quot; avisa o iFood para coleta; com entrega própria, &quot;Saiu para entrega&quot; registra
              o despacho na API — sem precisar repetir no portal do parceiro.
            </p>
          </div>
          <StoreFormSwitch
            id={`${idBase}-ifood-ondemand`}
            checked={onDemandDelivery}
            onChange={setOnDemandDelivery}
            accent="ifood"
            aria-label="Ativar entrega sob demanda"
          />
        </div>

        <div className={MODAL_INFO_AMBER}>
          <p className="text-sm font-semibold text-amber-100">Importante</p>
          <p className="mt-1 text-xs leading-relaxed text-amber-100/90">
            Depois de autorizar o app no iFood, pode levar até <strong>24 horas úteis</strong> para a primeira conexão
            estabilizar. Se o pedido não aparecer, confira se a integração está <strong>ativa</strong> e se o código da
            loja está correto.
          </p>
        </div>

        <div className={MODAL_INFO_BLUE}>
          <p className="text-sm font-semibold text-blue-100">Como conectar</p>
          {props.platformIfoodConfigured ? (
            <>
              <ol className="mt-2 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-blue-100/85">
                <li>
                  Preencha o <strong>código da loja</strong> e conclua o <strong>vínculo com o iFood</strong> (gerar
                  código → autorizar o app <strong>{PARTNER_APP_NAME}</strong> → colar o código de autorização).
                </li>
                <li>
                  Ative a integração e salve. No portal do iFood, em <strong>Meus aplicativos</strong>, confira se o app{' '}
                  <strong>{PARTNER_APP_NAME}</strong> está permitido.
                </li>
                <li>Faça um pedido de teste pelo app iFood e verifique se ele aparece no gestor de pedidos.</li>
              </ol>
              <a
                href={IFOOD_PARTNER_PORTAL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-2 rounded-lg border-2 border-[#EA1D2C] bg-slate-900 px-4 py-2.5 text-sm font-semibold text-red-100 hover:bg-red-950/50"
              >
                <ExternalLink className="h-4 w-4" />
                Abrir portal do iFood
              </a>
            </>
          ) : (
            <>
              <ol className="mt-2 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-blue-100/85">
                <li>
                  Preencha o <strong>código da loja</strong> e salve. Se o suporte iDelivery orientou, use também as
                  opções em <strong>Avançado</strong>.
                </li>
                <li>
                  No portal do iFood, em <strong>Meus aplicativos</strong>, aceite o app{' '}
                  <strong>{PARTNER_APP_NAME}</strong> quando solicitado.
                </li>
              </ol>
              <a
                href={IFOOD_PARTNER_PORTAL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-2 rounded-lg border-2 border-[#EA1D2C] bg-slate-900 px-4 py-2.5 text-sm font-semibold text-red-100 hover:bg-red-950/50"
              >
                <ExternalLink className="h-4 w-4" />
                Abrir portal do iFood
              </a>
            </>
          )}
        </div>

        {!props.platformIfoodConfigured ? (
          <details className={cn('group', MODAL_DETAILS)}>
            <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-blue-100 [&::-webkit-details-marker]:hidden">
              <span className="underline-offset-2 group-open:underline">Avançado — configuração técnica</span>
            </summary>
            <div className="space-y-4 border-t border-slate-700/70 px-4 pb-4 pt-3">
              <p className="text-xs text-slate-400">
                Use apenas se a equipe iDelivery ou seu integrador pedir. Copie o endereço e a chave abaixo no sistema
                que envia os pedidos para o iDelivery.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  readOnly
                  value={props.data.webhookUrl}
                  className={cn('min-w-0 flex-1 rounded-lg border px-3 py-2 font-mono text-[11px]', MODAL_INPUT)}
                />
                <button
                  type="button"
                  onClick={() => void copyUrl()}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm font-medium text-slate-100 hover:bg-slate-800"
                >
                  {copiedUrl ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                  Copiar endereço
                </button>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Chave de integração {props.data.webhookSecretConfigured ? '(opcional — vazio mantém)' : ''}
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={webhookSecret}
                    onChange={(e) => setWebhookSecret(e.target.value)}
                    placeholder={props.data.webhookSecretConfigured ? '••••••••' : 'Gere ou cole a chave'}
                    className={cn('h-10 min-w-0 flex-1 rounded-lg border px-3 text-sm', MODAL_INPUT)}
                  />
                  <button
                    type="button"
                    onClick={genSecret}
                    className="shrink-0 rounded-lg border border-dashed border-red-700/60 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-950/40"
                  >
                    Gerar chave
                  </button>
                </div>
                {props.data.webhookSecretConfigured ? (
                  <label className="mt-2 flex items-center gap-2 text-xs text-slate-400">
                    <input
                      type="checkbox"
                      checked={clearWebhookSecret}
                      disabled={enabled}
                      onChange={(e) => setClearWebhookSecret(e.target.checked)}
                      className="rounded border-slate-600"
                    />
                    Remover chave salva (só com integração desativada)
                  </label>
                ) : null}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Notificar outro sistema ao mudar status (opcional)
                </label>
                <input
                  type="url"
                  value={outboundStatusWebhookUrl}
                  onChange={(e) => setOutboundStatusWebhookUrl(e.target.value)}
                  placeholder="https://…"
                  className={cn('h-10 w-full rounded-lg border px-3 text-sm', MODAL_INPUT)}
                />
              </div>
            </div>
          </details>
        ) : null}
      </div>
    </ModalFrame>
  )
}

function QueroConfigureModal(props: {
  open: boolean
  onClose: () => void
  data: QueroState
}) {
  const router = useRouter()
  const idBase = useId()
  const [enabled, setEnabled] = useState(props.data.initialEnabled)
  const [placeId, setPlaceId] = useState(props.data.initialPlaceId ?? '')
  const [autoAcceptOrders, setAutoAcceptOrders] = useState(props.data.initialAutoAcceptOrders)
  const [outboundStatusWebhookUrl, setOutboundStatusWebhookUrl] = useState(
    props.data.initialOutboundStatusWebhookUrl ?? ''
  )
  const [webhookSecret, setWebhookSecret] = useState('')
  const [clearWebhookSecret, setClearWebhookSecret] = useState(false)
  const [saving, setSaving] = useState(false)
  const [copiedUrl, setCopiedUrl] = useState(false)

  useEffect(() => {
    if (!props.open) return
    setEnabled(props.data.initialEnabled)
    setPlaceId(props.data.initialPlaceId ?? '')
    setAutoAcceptOrders(props.data.initialAutoAcceptOrders)
    setOutboundStatusWebhookUrl(props.data.initialOutboundStatusWebhookUrl ?? '')
    setWebhookSecret('')
    setClearWebhookSecret(false)
  }, [props.open, props.data])

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(props.data.webhookUrl)
      setCopiedUrl(true)
      toast.success('URL copiada')
      setTimeout(() => setCopiedUrl(false), 2000)
    } catch {
      toast.error('Não foi possível copiar')
    }
  }

  const genSecret = () => {
    const s =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `quero-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    setWebhookSecret(s)
    toast.message('Chave gerada — use a mesma no sistema que envia os pedidos para o iDelivery.')
  }

  const save = async () => {
    setSaving(true)
    const result = await saveTenantQueroDeliveryIntegration({
      enabled,
      placeId,
      autoAcceptOrders,
      webhookSecret: webhookSecret.trim() || undefined,
      clearWebhookSecret,
      outboundStatusWebhookUrl,
    })
    setSaving(false)
    if (result.success) {
      toast.success('Integração Quero Delivery salva')
      setWebhookSecret('')
      setClearWebhookSecret(false)
      router.refresh()
      props.onClose()
    } else {
      toast.error(result.error)
    }
  }

  if (!props.open) return null

  return (
    <ModalFrame
      brand="quero"
      title="Configurar Quero Delivery"
      titleLogo={<QueroDeliveryLogoMark height={20} />}
      onClose={props.onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={props.onClose}
            className={MODAL_BTN_CANCEL}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void save()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#9B4DEE] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#8a3ed8] disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Salvar integração
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className={cn('flex items-center justify-between gap-4', queroRowClass())}>
          <div>
            <p className="text-sm font-semibold text-slate-100">Ativar integração Quero Delivery</p>
            <p className="text-xs text-slate-400">Pedidos entram no gestor com origem Quero</p>
          </div>
          <StoreFormSwitch
            id={`${idBase}-quero-enabled`}
            checked={enabled}
            onChange={setEnabled}
            accent="quero"
            aria-label="Ativar integração Quero Delivery"
          />
        </div>

        <div>
          <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-slate-100">
            <Store className="h-4 w-4 text-[#9B4DEE]" />
            Place ID da loja no Quero
          </label>
          <input
            type="text"
            value={placeId}
            onChange={(e) => setPlaceId(e.target.value)}
            placeholder="ID do estabelecimento no Quero"
            className={cn('h-11 w-full rounded-xl border px-3 text-sm outline-none focus:border-[#9B4DEE] focus:ring-2 focus:ring-[#9B4DEE]/25', MODAL_INPUT)}
          />
        </div>

        <div className={cn('flex items-center justify-between gap-4', queroRowClass())}>
          <div>
            <p className="text-sm font-semibold text-slate-100">Aceitar pedidos automaticamente</p>
            <p className="text-xs text-slate-400">Entram já confirmados no fluxo de produção</p>
          </div>
          <StoreFormSwitch
            id={`${idBase}-quero-auto`}
            checked={autoAcceptOrders}
            onChange={setAutoAcceptOrders}
            accent="quero"
            aria-label="Aceitar pedidos automaticamente"
          />
        </div>

        <div className={MODAL_INFO_BLUE}>
          <p className="text-sm font-semibold text-blue-100">Como conectar</p>
          <p className="mt-1 text-xs leading-relaxed text-blue-100/85">
            Informe o <strong>Place ID</strong> da loja no Quero, ative a integração e siga as orientações do suporte
            Quero ou iDelivery para concluir a ligação com o seu painel.
          </p>
        </div>

        <details className={cn('group', MODAL_DETAILS)}>
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-blue-100 [&::-webkit-details-marker]:hidden">
            <span className="underline-offset-2 group-open:underline">Avançado — configuração técnica</span>
          </summary>
          <div className="space-y-4 border-t border-slate-700/70 px-4 pb-4 pt-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                readOnly
                value={props.data.webhookUrl}
                className={cn('min-w-0 flex-1 rounded-lg border px-3 py-2 font-mono text-[11px]', MODAL_INPUT)}
              />
              <button
                type="button"
                onClick={() => void copyUrl()}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm font-medium text-slate-100 hover:bg-slate-800"
              >
                {copiedUrl ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                Copiar URL
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Segredo {props.data.webhookSecretConfigured ? '(opcional — vazio mantém)' : ''}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="password"
                  autoComplete="new-password"
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  placeholder={props.data.webhookSecretConfigured ? '••••••••' : 'Gere ou cole o segredo'}
                  className={cn('h-10 min-w-0 flex-1 rounded-lg border px-3 text-sm', MODAL_INPUT)}
                />
                <button
                  type="button"
                  onClick={genSecret}
                  className="shrink-0 rounded-lg border border-dashed border-purple-700/60 px-3 py-2 text-xs font-semibold text-purple-200 hover:bg-purple-950/40"
                >
                  Gerar segredo
                </button>
              </div>
              {props.data.webhookSecretConfigured ? (
                <label className="mt-2 flex items-center gap-2 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={clearWebhookSecret}
                    disabled={enabled}
                    onChange={(e) => setClearWebhookSecret(e.target.checked)}
                    className="rounded border-slate-600"
                  />
                  Remover segredo salvo (só com integração desativada)
                </label>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                URL para avisar mudança de status (opcional)
              </label>
              <input
                type="url"
                value={outboundStatusWebhookUrl}
                onChange={(e) => setOutboundStatusWebhookUrl(e.target.value)}
                placeholder="https://…"
                className={cn('h-10 w-full rounded-lg border px-3 text-sm', MODAL_INPUT)}
              />
            </div>
          </div>
        </details>
      </div>
    </ModalFrame>
  )
}

export type IntegrationsHubClientProps = {
  platformIfoodConfigured: boolean
  ifood: IfoodState
  quero: QueroState
  universal: { apiKey: string | null; webhooks: WebhookRow[] }
}

export default function IntegrationsHubClient({ platformIfoodConfigured, ifood, quero, universal }: IntegrationsHubClientProps) {
  const [tab, setTab] = useState('integrations')
  const [ifoodOpen, setIfoodOpen] = useState(false)
  const [queroOpen, setQueroOpen] = useState(false)

  const ifoodActive =
    ifood.initialEnabled &&
    Boolean(ifood.initialMerchantId?.trim()) &&
    (ifood.oauthLinked || ifood.webhookSecretConfigured)
  const queroActive =
    quero.initialEnabled && Boolean(quero.initialPlaceId?.trim()) && quero.webhookSecretConfigured

  const closeAll = useCallback(() => {
    setIfoodOpen(false)
    setQueroOpen(false)
  }, [])

  return (
    <div className="space-y-6">
      {platformIfoodConfigured ? (
        <div className="rounded-xl border border-orange-900/60 bg-orange-950/55 px-4 py-3 text-sm text-orange-50">
          <strong className="font-semibold">iFood:</strong> em cada loja, abra <strong>Configurar</strong>, informe o{' '}
          <strong>código da loja</strong>, conclua o <strong>vínculo com o iFood</strong> e ative a integração. Os
          pedidos passam a entrar no mesmo gestor e na cozinha.
        </div>
      ) : null}

      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList className="gap-6 border-b border-gray-800 bg-transparent pb-0">
          <TabsTrigger
            value="integrations"
            className="border-b-2 border-transparent px-1 pb-3 text-sm font-semibold text-gray-400 data-[state=active]:border-white data-[state=active]:text-white"
          >
            Integrações
          </TabsTrigger>
          <TabsTrigger
            value="api"
            className="border-b-2 border-transparent px-1 pb-3 text-sm font-semibold text-gray-400 data-[state=active]:border-white data-[state=active]:text-white"
          >
            API pública
          </TabsTrigger>
        </TabsList>

        <TabsContent value="integrations" className="mt-6 space-y-10">
          <section>
            <div className="mb-4 flex items-center gap-2 text-gray-900 dark:text-white">
              <ShoppingBag className="h-5 w-5 text-orange-600" />
              <h2 className="text-base font-bold">Marketplace</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <IntegrationCard
                accent="orange"
                title="iFood"
                description="Marketplace de delivery — pedidos no mesmo gestor e cozinha."
                statusActive={ifoodActive}
                logo={<IfoodLogoIcon />}
                docHref={IFOOD_PARTNER_PORTAL}
                onConfigure={() => {
                  closeAll()
                  setIfoodOpen(true)
                }}
              />
              <IntegrationCard
                accent="rose"
                title="Quero Delivery"
                description="Marketplace regional — pedidos no mesmo gestor e cozinha."
                statusActive={queroActive}
                logo={<QueroDeliveryLogoIcon />}
                docHref="https://api.quero.io/documentation"
                onConfigure={() => {
                  closeAll()
                  setQueroOpen(true)
                }}
              />
            </div>
          </section>

          <section>
            <div className="mb-4 flex items-center gap-2 text-gray-900 dark:text-white">
              <Calculator className="h-5 w-5 text-gray-500" />
              <h2 className="text-base font-bold">PDV e sistemas</h2>
            </div>
            <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/80 px-4 py-8 text-center text-sm text-gray-500 dark:border-gray-700 dark:bg-gray-900/40 dark:text-gray-400">
              Integrações de PDV (ex.: Saipos) em breve. Enquanto isso, use a aba{' '}
              <button
                type="button"
                className="font-semibold text-orange-600 underline dark:text-orange-400"
                onClick={() => setTab('api')}
              >
                API pública
              </button>{' '}
              para integrações com ERP e outros sistemas.
            </div>
          </section>
        </TabsContent>

        <TabsContent value="api" className="mt-6">
          <IntegrationsClient apiKey={universal.apiKey} webhooks={universal.webhooks} />
        </TabsContent>
      </Tabs>

      <IfoodConfigureModal
        open={ifoodOpen}
        onClose={() => setIfoodOpen(false)}
        data={ifood}
        platformIfoodConfigured={platformIfoodConfigured}
      />
      <QueroConfigureModal open={queroOpen} onClose={() => setQueroOpen(false)} data={quero} />
    </div>
  )
}
