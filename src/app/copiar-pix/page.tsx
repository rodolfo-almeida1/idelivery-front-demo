'use client'

import { useEffect, useState } from 'react'

export default function CopiarPixPage() {
  const [status, setStatus] = useState<'loading' | 'copied' | 'error'>('loading')
  const [key, setKey] = useState<string>('')

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const orderId = params.get('orderId')?.trim()
    const k = params.get('k') || params.get('key')

    if (orderId) {
      fetch(`/api/public/pix-copy-code?orderId=${encodeURIComponent(orderId)}`)
        .then(async (res) => {
          if (!res.ok) throw new Error('fetch')
          const data = await res.json()
          const code = typeof data?.code === 'string' ? data.code : ''
          if (!code) throw new Error('empty')
          setKey(code)
          return navigator.clipboard.writeText(code)
        })
        .then(() => setStatus('copied'))
        .catch(() => setStatus('error'))
      return
    }

    if (!k) {
      setStatus('error')
      return
    }
    const decoded = decodeURIComponent(k)
    setKey(decoded)
    navigator.clipboard
      .writeText(decoded)
      .then(() => setStatus('copied'))
      .catch(() => setStatus('error'))
  }, [])

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-8 max-w-sm w-full text-center">
        {status === 'loading' && (
          <>
            <div className="w-12 h-12 rounded-full border-4 border-green-500 border-t-transparent animate-spin mx-auto mb-4" />
            <p className="text-gray-600 dark:text-gray-400">Copiando código PIX...</p>
          </>
        )}
        {status === 'copied' && (
          <>
            <div className="w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mx-auto mb-4">
              <span className="text-4xl">✅</span>
            </div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Código PIX copiado!</h1>
            <p className="text-gray-600 dark:text-gray-400 text-sm mb-4">
              Cole no app do seu banco para pagar.
            </p>
            {key && (
              <p className="text-xs text-gray-500 dark:text-gray-500 font-mono bg-gray-100 dark:bg-gray-700 rounded px-2 py-1 break-all">
                {key}
              </p>
            )}
          </>
        )}
        {status === 'error' && (
          <>
            <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mx-auto mb-4">
              <span className="text-4xl">⚠️</span>
            </div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Link inválido</h1>
            <p className="text-gray-600 dark:text-gray-400 text-sm">
              Este link não contém uma chave PIX. Use o link enviado no WhatsApp.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
