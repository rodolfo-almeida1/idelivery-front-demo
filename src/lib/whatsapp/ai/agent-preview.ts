import { prisma } from '@/lib/prisma/client'
import { brandFromStorePhrase, normalizeBrandArticlePreposition } from '@/lib/menu/brand-article'
import {
  agentDisplayName,
  agentIntroductionPhrase,
  buildAgentIdentityReply,
  buildAgentPersonalityPromptLines,
} from '@/lib/whatsapp/agent-settings'

function getBrazilTimeGreeting(): { greeting: string; hour: number } {
  const hour = new Date(
    new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' })
  ).getHours()
  if (hour >= 5 && hour < 12) return { greeting: 'Bom dia', hour }
  if (hour >= 12 && hour < 18) return { greeting: 'Boa tarde', hour }
  return { greeting: 'Boa noite', hour }
}

const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions'
const PREVIEW_MODEL = 'gpt-4o-mini'

export async function generateWhatsAppAgentPreviewReply(input: {
  tenantId: string
  userMessage: string
}): Promise<{ reply: string } | { error: string }> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    return { error: 'OPENAI_API_KEY não configurada no servidor.' }
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: input.tenantId },
    select: {
      name: true,
      slug: true,
      whatsappAgentName: true,
      brandArticlePreposition: true,
      whatsappAgentPersonality: true,
      whatsappEmojiUsage: true,
      whatsappObjectivePersonality: true,
      whatsappMenuLinkAsButton: true,
      whatsappAdvancedPersonality: true,
      whatsappAdvancedPersonalityText: true,
    },
  })
  if (!tenant) return { error: 'Loja não encontrada.' }

  const storeName = tenant.name || 'Loja'
  const agentName = agentDisplayName(tenant.whatsappAgentName, storeName)
  const menuUrl = `https://menu.idelivery.app/${tenant.slug}`
  const brazilNow = getBrazilTimeGreeting()
  const personalityBlock = buildAgentPersonalityPromptLines(tenant, storeName).join('\n')

  const brandPrep = normalizeBrandArticlePreposition(tenant.brandArticlePreposition)
  const intro = agentIntroductionPhrase(tenant.whatsappAgentName ?? '', storeName, brandPrep)
  const identityReply = buildAgentIdentityReply(tenant.whatsappAgentName ?? '', storeName, brandPrep)
  const agentOfStore = brandFromStorePhrase(storeName, brandPrep)

  const system = [
    `Você é ${agentName}, atendente ${agentOfStore} no WhatsApp. Siga as regras de segurança: não invente PIX, preços ou políticas.`,
    `Apresentação: "${intro}". Se perguntarem quem é você: "${identityReply}". Nunca use "assistente virtual" genérico.`,
    personalityBlock,
    '=== MODO SIMULAÇÃO (painel do lojista) ===',
    'Você está em um chat de teste no painel administrativo. Responda como responderia no WhatsApp real.',
    `Loja: ${storeName} | Atendente: ${agentName}`,
    `Link do cardápio (use se perguntarem): ${menuUrl}`,
    `Saudação atual em Brasília: ${brazilNow.greeting}`,
    'Não use ferramentas. Não invente preços — se perguntarem valores, consulte o cardápio ou diga que os preços atualizados estão no link.',
    'Pedidos são feitos exclusivamente pelo cardápio digital — se o cliente tentar pedir pelo chat, envie o link e explique que por aqui você só tira dúvidas.',
    'Mantenha respostas curtas (até 4 frases).',
  ].join('\n\n')

  const res = await fetch(OPENAI_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: PREVIEW_MODEL,
      temperature: 0.5,
      max_tokens: 320,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: input.userMessage.trim().slice(0, 500) },
      ],
    }),
  })

  if (!res.ok) {
    const raw = await res.text().catch(() => '')
    return { error: `Falha ao gerar resposta (${res.status}). ${raw.slice(0, 120)}` }
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const reply = String(json.choices?.[0]?.message?.content || '').trim()
  if (!reply) return { error: 'Resposta vazia da IA.' }
  return { reply }
}
