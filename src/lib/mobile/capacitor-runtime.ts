/** Apps nativos são Expo em `apps/waiter-native` e `apps/driver-native` — painel web não usa Capacitor. */

export type NativeMobilePlatform = 'ios' | 'android' | 'web'

export async function getNativeMobilePlatform(): Promise<NativeMobilePlatform> {
  return 'web'
}

export async function isNativeMobileApp(): Promise<boolean> {
  return false
}

export async function isNativeIOS(): Promise<boolean> {
  return false
}
