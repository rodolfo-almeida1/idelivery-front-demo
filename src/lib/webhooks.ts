import { prisma } from './prisma/client';
import crypto from 'crypto';

export async function triggerWebhook(tenantId: string, event: string, data: any) {
  try {
    const webhooks = await prisma.webhook.findMany({
      where: {
        tenantId,
        isActive: true,
        events: {
          has: event,
        },
      },
    });

    if (webhooks.length === 0) return;

    const payload = JSON.stringify({
      event,
      timestamp: new Date().toISOString(),
      data,
    });

    const promises = webhooks.map(async (webhook) => {
      // Gerar assinatura para segurança (HMAC SHA256)
      const signature = crypto
        .createHmac('sha256', webhook.secret)
        .update(payload)
        .digest('hex');

      try {
        const response = await fetch(webhook.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-iDelivery-Signature': signature,
            'X-iDelivery-Event': event,
          },
          body: payload,
        });

        if (!response.ok) {
          console.error(`Webhook error (${webhook.url}): ${response.statusText}`);
        }
      } catch (err) {
        console.error(`Webhook fetch error (${webhook.url}):`, err);
      }
    });

    await Promise.all(promises);
  } catch (error) {
    console.error('Error triggering webhooks:', error);
  }
}
