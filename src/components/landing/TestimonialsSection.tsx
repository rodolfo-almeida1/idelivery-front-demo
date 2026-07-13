'use client'

export function TestimonialsSection() {
  const stats = [
    {
      value: '+R$ 50 mil',
      label: 'em vendas processadas',
      icon: '💰',
    },
    {
      value: '+100',
      label: 'lojas em expansão digital ❤️',
      icon: '🍽️',
    },
    {
      value: '+2000',
      label: 'pedidos finalizados com sucesso',
      icon: '📦',
    },
  ]

  const testimonials = [
    {
      name: 'Sandrinho Silva',
      business: 'Japa Sushi Delivery',
      city: 'Belo Jardim, PE',
      image: '👨‍🍳',
      text: 'Antes usava um robô genérico no WhatsApp: travava, não sabia responder direito e virava dor de cabeça pra mim e pro cliente. Com o agente inteligente do iDelivery é outra história — ele conhece cardápio, horário, taxa e status do pedido e não se perde. Finalmente parece que tem alguém que entende a loja de verdade.',
      rating: 5,
    },
    {
      name: 'Vitor Almeida',
      business: 'Food Truck do Vitor',
      city: 'Venturosa, PE',
      image: '🚚',
      text: 'Pra food truck o tempo é ouro. O sistema é direto: pedido, cozinha, entrega e financeiro no mesmo fluxo. O cardápio no link e o checkout me deram organização que eu não tinha no papel nem no grupão do Zap. Recomendo de olhos fechados.',
      rating: 5,
    },
    {
      name: 'Patrícia Nogueira',
      business: 'Cantinho da Massa',
      city: 'João Pessoa, PB',
      image: '👩‍🍳',
      text: 'O Studio AI salvou minhas promoções de fim de semana. Antes eu perdia horas caçando imagem na internet; agora gero arte com a cara do cardápio direto no painel, em poucos cliques. Parece coisa de agência, mas sou eu mesma no computador.',
      rating: 5,
    },
  ]

  const clientLogos = [
    'Will the Burguer',
    'X-Calota',
    'Primeiro Reino Burguer',
    'La Brasa',
    'Moot Burguer',
    'Johnnie Grill',
    'Pasteleko',
    'Frango no Pote',
    'Spot Burguer',
    'Recheadinhos',
  ]

  return (
    <>
      {/* Stats Section */}
      <section id="prova-social" className="relative scroll-mt-24 overflow-hidden py-20 text-white bg-gradient-to-br from-sky-600 via-blue-600 to-indigo-800">
        <div className="pointer-events-none absolute inset-0 opacity-25">
          <div className="absolute top-0 left-0 w-96 h-96 bg-white rounded-full filter blur-3xl"></div>
          <div className="absolute bottom-0 right-0 w-96 h-96 bg-white rounded-full filter blur-3xl"></div>
        </div>
        
        <div className="relative max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-5xl font-black mb-6">
              Resultados reais para o seu negócio
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-16">
            {stats.map((stat, index) => (
              <div
                key={index}
                className="text-center p-8 bg-white/10 backdrop-blur-xl rounded-3xl border border-white/20 hover:bg-white/20 transition-all transform hover:scale-105"
              >
                <div className="text-5xl mb-4">{stat.icon}</div>
                <div className="text-4xl md:text-5xl font-black mb-3" style={{ textShadow: '2px 2px 8px rgba(0, 0, 0, 0.3)' }}>
                  {stat.value}
                </div>
                <div className="text-lg font-semibold text-white/90" style={{ textShadow: '1px 1px 4px rgba(0, 0, 0, 0.3)' }}>
                  {stat.label}
                </div>
              </div>
            ))}
          </div>

          {/* Client Logos */}
          <div className="text-center">
            <p className="text-xl font-semibold mb-8 text-white/90">
              Lojistas que já confiam na tecnologia do iDelivery
            </p>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-6">
              {clientLogos.map((logo, index) => (
                <div
                  key={index}
                  className="p-4 bg-white/10 backdrop-blur-xl rounded-xl border border-white/20 text-center hover:bg-white/20 transition-all"
                >
                  <p className="text-white font-semibold text-sm">{logo}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="border-t border-zinc-800/80 bg-[#080c12] py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-16 text-center">
            <h2 className="mb-4 bg-gradient-to-r from-sky-400 to-blue-400 bg-clip-text text-4xl font-black text-transparent md:text-5xl">
              O que nossos parceiros dizem
            </h2>
            <p className="mx-auto max-w-2xl text-xl text-zinc-400">
              Tecnologia de ponta para quem busca crescer no mercado digital
            </p>
          </div>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            {testimonials.map((testimonial, index) => (
              <div
                key={index}
                className="transform rounded-3xl border border-zinc-800/90 bg-zinc-900/60 p-8 shadow-xl backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:border-sky-500/30 hover:shadow-sky-900/20"
              >
                <div className="mb-4 flex items-center">
                  <div className="mr-4 text-5xl">{testimonial.image}</div>
                  <div>
                    <h4 className="text-lg font-bold text-white">{testimonial.name}</h4>
                    <p className="text-sm font-semibold text-sky-400">{testimonial.business}</p>
                    <p className="text-xs text-zinc-500">{testimonial.city}</p>
                  </div>
                </div>

                <div className="mb-4 flex">
                  {[...Array(testimonial.rating)].map((_, i) => (
                    <svg
                      key={i}
                      className="h-5 w-5 text-amber-400"
                      fill="currentColor"
                      viewBox="0 0 20 20"
                    >
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                  ))}
                </div>

                <p className="text-base italic leading-relaxed text-zinc-300">&ldquo;{testimonial.text}&rdquo;</p>
              </div>
            ))}
          </div>

          <div className="mt-12 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900/80 px-6 py-3 shadow-lg backdrop-blur-sm">
              <span className="text-2xl">⭐</span>
              <span className="font-semibold text-zinc-300">
                Avaliação média: <span className="font-black text-sky-400">4.9/5</span> baseada na satisfação dos nossos lojistas
              </span>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
