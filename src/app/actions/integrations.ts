'use server';

import { prisma } from '@/lib/prisma/client';
import { getSessionWithEffectiveTenant } from '@/lib/auth/impersonation';
import { revalidatePath } from 'next/cache';
import crypto from 'crypto';
import { requirePlanCapabilityForTenant } from '@/lib/subscriptions/require-plan-capability-server';

async function getTenantId() {
  const { session, tenantId } = await getSessionWithEffectiveTenant();
  if (!session?.user || !tenantId) {
    throw new Error('Não autorizado');
  }
  const plan = await requirePlanCapabilityForTenant(tenantId, 'integrationsMarketplace');
  if (!plan.ok) {
    throw new Error(plan.error);
  }
  return tenantId;
}

export async function generateApiKey() {
  try {
    const tenantId = await getTenantId();
    const apiKey = `id_${Buffer.from(crypto.randomBytes(32)).toString('hex')}`;

    await prisma.tenant.update({
      where: { id: tenantId },
      data: { apiKey },
    });

    revalidatePath('/settings/integracoes');
    return { success: true, apiKey };
  } catch (error) {
    console.error('Error generating API key:', error);
    return { success: false, error: 'Falha ao gerar chave de API' };
  }
}

export async function createWebhook(data: { url: string; name?: string; events: string[] }) {
  try {
    const tenantId = await getTenantId();
    const secret = `whsec_${Buffer.from(crypto.randomBytes(24)).toString('hex')}`;

    await prisma.webhook.create({
      data: {
        url: data.url,
        name: data.name,
        events: data.events,
        secret,
        tenantId,
      },
    });

    revalidatePath('/settings/integracoes');
    return { success: true };
  } catch (error) {
    console.error('Error creating webhook:', error);
    return { success: false, error: 'Falha ao criar webhook' };
  }
}

export async function deleteWebhook(id: string) {
  try {
    const tenantId = await getTenantId();
    
    await prisma.webhook.delete({
      where: { 
        id,
        tenantId // Segurança extra
      },
    });

    revalidatePath('/settings/integracoes');
    return { success: true };
  } catch (error) {
    console.error('Error deleting webhook:', error);
    return { success: false, error: 'Falha ao excluir webhook' };
  }
}

export async function toggleWebhook(id: string, isActive: boolean) {
  try {
    const tenantId = await getTenantId();
    
    await prisma.webhook.update({
      where: { 
        id,
        tenantId
      },
      data: { isActive },
    });

    revalidatePath('/settings/integracoes');
    return { success: true };
  } catch (error) {
    console.error('Error toggling webhook:', error);
    return { success: false, error: 'Falha ao alterar status do webhook' };
  }
}
