'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export default function NewProductPage() {
  const router = useRouter()
  
  useEffect(() => {
    // Redireciona para /products com parâmetro para abrir o modal
    router.replace('/products?new=true')
  }, [router])

  return (
    <div className="flex items-center justify-center min-h-[400px]">
      <p className="text-gray-500">Redirecionando...</p>
    </div>
  )
}
