'use client'

import { useState } from 'react'

export function AffiliatePublicLeadForm() {
  const [fullName, setFullName] = useState('')
  const [instagramHandle, setInstagramHandle] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setLoading(true)

    try {
      const response = await fetch('/api/affiliate/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, instagramHandle, whatsapp, notes }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(data.error || 'Não foi possível enviar agora.')
        return
      }

      setSuccess(true)
      setFullName('')
      setInstagramHandle('')
      setWhatsapp('')
      setNotes('')
    } catch {
      setError('Erro de rede. Tente novamente em instantes.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900 p-6 shadow-sm">
      <h2 className="text-xl font-bold text-slate-900 dark:text-white">Quero ser afiliado</h2>
      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
        Preencha seus dados. A equipa iDelivery vai analisar e retornar pelo WhatsApp.
      </p>

      {success ? (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
          Cadastro enviado com sucesso! Seu pedido está <strong>pendente de aprovação</strong>.
        </div>
      ) : null}

      {error ? (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      ) : null}

      <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-1.5">
          <label htmlFor="aff-full-name" className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Nome completo
          </label>
          <input
            id="aff-full-name"
            type="text"
            required
            minLength={3}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500/40"
            placeholder="Seu nome"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="aff-instagram" className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Perfil do Instagram
          </label>
          <input
            id="aff-instagram"
            type="text"
            required
            value={instagramHandle}
            onChange={(e) => setInstagramHandle(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500/40"
            placeholder="@seuusuario"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="aff-whatsapp" className="text-sm font-medium text-slate-700 dark:text-slate-300">
            WhatsApp
          </label>
          <input
            id="aff-whatsapp"
            type="tel"
            required
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500/40"
            placeholder="(11) 99999-9999"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="aff-notes" className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Observações (opcional)
          </label>
          <textarea
            id="aff-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500/40"
            placeholder="Fale um pouco sobre seu perfil e audiência."
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-blue-600 text-white py-2.5 font-semibold hover:bg-blue-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? 'Enviando…' : 'Enviar cadastro'}
        </button>
      </form>
    </div>
  )
}
