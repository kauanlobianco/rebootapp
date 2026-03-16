import { Capacitor, registerPlugin } from '@capacitor/core'

interface VpnControlPlugin {
  startVpn(options: { domains: string[] }): Promise<{ started: boolean }>
  stopVpn(): Promise<{ stopped: boolean }>
  isVpnRunning(): Promise<{ running: boolean }>
}

const VpnControl = registerPlugin<VpnControlPlugin>('VpnControl')

export const DEFAULT_BLOCKED_DOMAINS = [
  'pornhub.com',
  'xvideos.com',
  'xnxx.com',
  'xhamster.com',
  'redtube.com',
  'youporn.com',
  'tube8.com',
  'spankbang.com',
  'onlyfans.com',
  'brazzers.com',
  'bangbros.com',
]

export async function startVpn(domains: string[] = DEFAULT_BLOCKED_DOMAINS): Promise<{ started: boolean }> {
  if (!Capacitor.isNativePlatform()) {
    console.log('[VpnControl] Browser — VPN simulado ativo')
    return { started: true }
  }
  return VpnControl.startVpn({ domains })
}

export async function stopVpn(): Promise<{ stopped: boolean }> {
  if (!Capacitor.isNativePlatform()) {
    console.log('[VpnControl] Browser — VPN simulado parado')
    return { stopped: true }
  }
  return VpnControl.stopVpn()
}

export async function isVpnRunning(): Promise<{ running: boolean }> {
  if (!Capacitor.isNativePlatform()) {
    return { running: false }
  }
  return VpnControl.isVpnRunning()
}
