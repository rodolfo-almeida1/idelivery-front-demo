/** Marca exibida na aba do navegador (painel do lojista). */
export const PANEL_TAB_BRAND = 'iDelivery'

type TitleRule = {
  prefix: string
  title: string
  /** Se true, só quando pathname === prefix (não filhos). */
  exact?: boolean
}

function formatPrepStationSlug(slug: string): string {
  const known: Record<string, string> = {
    kitchen: 'Cozinha',
    bar: 'Bar',
  }
  if (known[slug]) return known[slug]
  return slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

function formatPageTitle(page: string): string {
  return `${page} - ${PANEL_TAB_BRAND}`
}

/** Regras ordenadas do prefixo mais longo ao mais curto. */
const TITLE_RULES: TitleRule[] = [
  { prefix: '/settings/whatsapp/debug', title: 'Debug WhatsApp' },
  { prefix: '/settings/whatsapp', title: 'WhatsApp' },
  { prefix: '/settings/usuarios', title: 'Usuários' },
  { prefix: '/settings/impressao', title: 'Impressão' },
  { prefix: '/settings/salao', title: 'Config. do Salão' },
  { prefix: '/settings/presencial', title: 'Config. Presencial' },
  { prefix: '/settings/entrega', title: 'Entrega' },
  { prefix: '/settings/pagamento', title: 'Pagamento' },
  { prefix: '/settings/integracoes', title: 'Integrações' },
  { prefix: '/settings/loja', title: 'Dados da Loja' },
  { prefix: '/settings/aparencia', title: 'Aparência' },
  { prefix: '/settings', title: 'Configurações' },

  { prefix: '/atendimento/configuracoes', title: 'Configurações · Atendimento' },
  { prefix: '/atendimento/informacoes', title: 'Informações · Atendimento' },
  { prefix: '/atendimento/recuperador', title: 'Recuperador de Vendas · Atendimento' },
  { prefix: '/atendimento/bloqueio', title: 'Lista de Bloqueio · Atendimento' },
  { prefix: '/atendimento/notificacoes', title: 'Notificações · Atendimento' },
  { prefix: '/atendimento', title: 'Atendimento' },

  { prefix: '/marketing/estatisticas', title: 'Estatísticas · Marketing' },
  { prefix: '/marketing/disparos-inteligentes', title: 'Disparos Inteligentes' },
  { prefix: '/marketing/disparos-programados', title: 'Disparos Programados' },
  { prefix: '/marketing/fidelidade', title: 'Programas de Fidelidade' },
  { prefix: '/marketing/trafego-pago', title: 'Tráfego Pago' },
  { prefix: '/marketing/cashback', title: 'Cashback' },
  { prefix: '/marketing', title: 'Disparos e Fidelização' },

  { prefix: '/presencial/comandas', title: 'Comandas · Salão' },
  { prefix: '/presencial/mesas', title: 'Mesas · Salão' },
  { prefix: '/presencial/garcom', title: 'Garçons · Salão' },
  { prefix: '/presencial/relatorio', title: 'Relatório · Salão' },
  { prefix: '/presencial/pdv', title: 'PDV · Salão' },
  { prefix: '/presencial', title: 'Salão' },

  { prefix: '/menu/migrar-cardapio', title: 'Migrar Cardápio' },
  { prefix: '/menu/personalizar', title: 'Personalizar Cardápio' },
  { prefix: '/menu/editor', title: 'Editor de Cardápio' },

  { prefix: '/delivery-drivers/history', title: 'Histórico · Motoboys' },
  { prefix: '/delivery-drivers', title: 'Motoboys' },
  { prefix: '/delivery-areas', title: 'Áreas de Entrega' },

  { prefix: '/withdrawals/transactions', title: 'Transações · Saques' },
  { prefix: '/withdrawals', title: 'Saques' },
  { prefix: '/payments/gateways', title: 'Gateways de Pagamento' },
  { prefix: '/payments', title: 'Pagamentos' },

  { prefix: '/studio/brands', title: 'Marcas · Studio AI' },
  { prefix: '/studio', title: 'Studio AI' },

  { prefix: '/products/new', title: 'Novo Produto' },
  { prefix: '/products', title: 'Produtos' },
  { prefix: '/categories', title: 'Categorias' },
  { prefix: '/promotions/new', title: 'Nova Promoção' },
  { prefix: '/promotions', title: 'Promoções' },

  { prefix: '/tenant-dashboard', title: 'Visão Geral' },
  { prefix: '/pdv', title: 'Gestor de Pedidos' },
  { prefix: '/caixa', title: 'Caixa' },
  { prefix: '/kitchen', title: 'Cozinha' },

  { prefix: '/reports', title: 'Relatórios de Vendas' },
  { prefix: '/orders', title: 'Histórico de Pedidos' },

  { prefix: '/operating-hours', title: 'Horários' },
  { prefix: '/perfil', title: 'Dados da Loja' },

  { prefix: '/coupons', title: 'Cupons' },
  { prefix: '/reviews', title: 'Avaliações' },
  { prefix: '/indique', title: 'Indique e Ganhe' },
  { prefix: '/clients', title: 'Clientes' },
  { prefix: '/fiscal', title: 'Central Fiscal' },
  { prefix: '/feedback', title: 'Bugs e Sugestões' },
  { prefix: '/meu-plano', title: 'Meu Plano' },
].sort((a, b) => b.prefix.length - a.prefix.length)

function matchesRule(pathname: string, rule: TitleRule): boolean {
  if (rule.exact) return pathname === rule.prefix
  return pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)
}

/**
 * Resolve o título da aba do navegador para rotas do painel do lojista.
 */
export function resolvePanelPageTitle(pathname: string): string {
  const path = (pathname || '/').split('?')[0]

  const prepMatch = path.match(/^\/prep\/([^/]+)/)
  if (prepMatch) {
    const station = formatPrepStationSlug(prepMatch[1])
    return formatPageTitle(`${station} · Cozinha`)
  }

  if (path.startsWith('/orders/') && path !== '/orders') {
    return formatPageTitle('Detalhe do Pedido')
  }

  if (path.startsWith('/presencial/comandas/') && path !== '/presencial/comandas') {
    return formatPageTitle('Comanda · Salão')
  }

  if (path.startsWith('/clients/') && path !== '/clients') {
    return formatPageTitle('Cliente')
  }

  if (path.startsWith('/studio/') && path !== '/studio' && path !== '/studio/brands') {
    return formatPageTitle('Projeto · Studio AI')
  }

  for (const rule of TITLE_RULES) {
    if (matchesRule(path, rule)) {
      return formatPageTitle(rule.title)
    }
  }

  return PANEL_TAB_BRAND
}
