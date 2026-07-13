'use client'

import { goToLandingSection } from '@/components/landing/landing-scroll'

export function FeaturesSection() {
  const mainFeatures = [
    {
      id: 'atendimento',
      icon: '🤖',
      title: 'Atendimento Inteligente',
      subtitle: 'Automação completa com inteligência artificial',
      description: 'Respostas instantâneas • Personalização avançada • Integração WhatsApp',
      gradient: 'from-green-500 to-emerald-500',
      link: '#atendimento',
    },
    {
      id: 'cardapio',
      icon: '📱',
      title: 'Cardápio Digital',
      subtitle: 'Interface moderna que converte visitantes em clientes',
      description: 'Design responsivo • Carregamento rápido • Experiência otimizada',
      gradient: 'from-blue-500 to-blue-500',
      link: '#cardapio',
    },
    {
      id: 'pedidos',
      icon: '🛒',
      title: 'Gestão de Pedidos',
      subtitle: 'Controle total sobre seus pedidos em tempo real',
      description: 'Notificações automáticas • Status em tempo real • Histórico completo • Pedidos do iFood no mesmo painel',
      gradient: 'from-blue-500 to-cyan-500',
      link: '#pedidos',
    },
    {
      id: 'relatorios',
      icon: '📊',
      title: 'Relatórios Avançados',
      subtitle: 'Insights poderosos para tomar decisões estratégicas',
      description: 'Dashboard completo • Métricas em tempo real • Análises detalhadas',
      gradient: 'from-purple-500 to-pink-500',
      link: '#relatorios',
    },
    {
      id: 'pagamentos',
      icon: '💳',
      title: 'Pagamentos Integrados',
      subtitle: 'Aceite pagamentos de múltiplas formas',
      description: 'Cartão de crédito • PIX • Dinheiro • Gestão de saques',
      gradient: 'from-indigo-500 to-purple-500',
      link: '#pagamentos',
    },
  ]

  const allFeatures = [
    {
      icon: '🍽️',
      title: 'iFood no painel',
      description:
        'Conecte sua loja: pedidos vindos do iFood entram na sua operação com o mesmo acompanhamento de produção e status. Quero Delivery com o mesmo modelo (webhook + Place ID em Integrações).',
      gradient: 'from-red-500 to-orange-500',
    },
    {
      icon: '🚚',
      title: 'Controle de Entregas',
      description: 'Gerencie zonas de entrega, valores de frete e tempo estimado de forma inteligente',
      gradient: 'from-blue-500 to-blue-500',
    },
    {
      icon: '🎁',
      title: 'Programa de Fidelidade',
      description: 'Crie campanhas de fidelidade e cupons de desconto para recompensar seus clientes',
      gradient: 'from-yellow-500 to-blue-500',
    },
    {
      icon: '⏰',
      title: 'Horários de Funcionamento',
      description: 'Configure horários e receba pedidos apenas quando estiver aberto',
      gradient: 'from-teal-500 to-cyan-500',
    },
    {
      icon: '🏷️',
      title: 'Tags e Categorias',
      description: 'Organize produtos com tags e categorias para facilitar a navegação',
      gradient: 'from-rose-500 to-pink-500',
    },
    {
      icon: '👥',
      title: 'Multi-usuários',
      description: 'Adicione funcionários e gerencie permissões para diferentes níveis de acesso',
      gradient: 'from-violet-500 to-purple-500',
    },
    {
      icon: '📦',
      title: 'Controle de Estoque',
      description: 'Gerencie estoque em tempo real com alertas de produtos em falta',
      gradient: 'from-blue-500 to-indigo-500',
    },
  ]

  const handleScrollTo = (id: string) => {
    goToLandingSection(id)
  }

  return (
    <section id="plataforma" className="relative scroll-mt-24 overflow-hidden border-t border-zinc-800/80 bg-[#05080f] py-24">
      {/* Background decoration */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-0 top-0 h-96 w-96 rounded-full bg-blue-500/10 blur-3xl filter" />
        <div className="absolute bottom-0 right-0 h-96 w-96 rounded-full bg-blue-500/10 blur-3xl filter" />
      </div>

      <div className="relative max-w-7xl mx-auto px-6">
        <div className="text-center mb-20">
          <h2 className="text-5xl md:text-6xl font-black text-white mb-6">
            Funcionalidades que <span className="bg-gradient-to-r from-blue-400 to-blue-400 bg-clip-text text-transparent">transformam seu negócio</span>
          </h2>
          <p className="text-xl md:text-2xl text-gray-400 max-w-3xl mx-auto font-medium">
            Tudo que você precisa para gerenciar seu delivery de forma completa e profissional
          </p>
        </div>

        {/* Main Features */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mb-20">
          {mainFeatures.map((feature, index) => (
            <div
              key={index}
              id={feature.id}
              className="group relative p-8 bg-gray-800 rounded-3xl shadow-xl hover:shadow-2xl transition-all duration-500 transform hover:-translate-y-4 border border-gray-700 hover:border-gray-600 overflow-hidden scroll-mt-24"
            >
              {/* Gradient overlay on hover */}
              <div className={`absolute inset-0 bg-gradient-to-br ${feature.gradient} opacity-0 group-hover:opacity-10 transition-opacity duration-500`}></div>
              
              {/* Icon */}
              <div className="text-6xl mb-4 transform group-hover:scale-110 transition-transform duration-500">
                {feature.icon}
              </div>
              
              <h3 className="text-2xl font-bold text-white mb-2 group-hover:text-blue-400 transition-colors">
                {feature.title}
              </h3>
              <p className="text-lg font-semibold text-gray-300 mb-3">
                {feature.subtitle}
              </p>
              <p className="text-gray-400 leading-relaxed relative z-10 text-sm">
                {feature.description}
              </p>

              {/* Link */}
              <a
                href={feature.link}
                onClick={(e) => {
                  e.preventDefault()
                  handleScrollTo(feature.id)
                }}
                className="mt-4 inline-flex items-center text-blue-400 font-semibold hover:text-blue-300 transition-colors group-hover:translate-x-2 transform duration-300"
              >
                Saiba mais
                <svg className="w-5 h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
              </a>

              {/* Decorative corner */}
              <div className={`absolute top-0 right-0 w-20 h-20 bg-gradient-to-br ${feature.gradient} opacity-0 group-hover:opacity-5 rounded-bl-full transition-opacity duration-500`}></div>
            </div>
          ))}
        </div>

        {/* All Features Grid */}
        <div className="mt-20">
          <div className="text-center mb-12">
            <h3 className="text-3xl md:text-4xl font-black text-white mb-4">
              E muito mais recursos
            </h3>
            <p className="text-lg text-gray-400">
              Funcionalidades extras para potencializar suas vendas
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {allFeatures.map((feature, index) => (
              <div
                key={index}
                className="group relative p-6 bg-gray-800 rounded-2xl shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-2 border border-gray-700"
              >
                {/* Gradient overlay on hover */}
                <div className={`absolute inset-0 bg-gradient-to-br ${feature.gradient} opacity-0 group-hover:opacity-5 transition-opacity duration-300 rounded-2xl`}></div>
                
                {/* Icon with gradient background */}
                <div className={`relative mb-4 w-12 h-12 rounded-xl bg-gradient-to-br ${feature.gradient} flex items-center justify-center text-2xl transform group-hover:scale-110 transition-transform duration-300 shadow-md`}>
                  <span className="relative z-10">{feature.icon}</span>
                </div>
                
                <h4 className="text-lg font-bold text-white mb-2 group-hover:text-blue-400 transition-colors relative z-10">
                  {feature.title}
                </h4>
                <p className="text-sm text-gray-400 leading-relaxed relative z-10">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
