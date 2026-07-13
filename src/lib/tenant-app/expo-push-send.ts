import Expo from 'expo-server-sdk'
import type { ExpoPushMessage } from 'expo-server-sdk'

function getClient(): InstanceType<typeof Expo> {
  const accessToken = process.env.EXPO_ACCESS_TOKEN?.trim()
  return accessToken ? new Expo({ accessToken }) : new Expo()
}

export function isValidExpoPushToken(token: string): boolean {
  return Expo.isExpoPushToken(token)
}

export async function sendExpoPushToTokens(
  expoPushTokens: string[],
  title: string,
  body: string,
  data?: Record<string, string>
): Promise<void> {
  const expo = getClient()
  const messages: ExpoPushMessage[] = []
  for (const to of expoPushTokens) {
    if (!Expo.isExpoPushToken(to)) continue
    messages.push({
      to,
      sound: 'default',
      title,
      body,
      data: (data ?? {}) as Record<string, unknown>,
      priority: 'high',
    })
  }
  if (!messages.length) return
  const chunks = expo.chunkPushNotifications(messages)
  for (const chunk of chunks) {
    try {
      const tickets = await expo.sendPushNotificationsAsync(chunk)
      for (const t of tickets) {
        if (t.status === 'error') {
          console.warn('[expo-push] ticket error', t.message, t.details)
        }
      }
    } catch (e) {
      console.error('[expo-push] send error', e)
    }
  }
}
