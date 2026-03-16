import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { loadRuntimeState, saveRuntimeState } from './runtimeState'

export const DEFAULT_BLOCKED_SITES = [
  'pornhub.com',
  'xvideos.com',
  'xnxx.com',
  'xhamster.com',
  'redtube.com',
  'youporn.com',
  'tube8.com',
  'spankbang.com',
  'onlyfans.com',
  'chaturbate.com',
  'livejasmin.com',
]

function extractDomain(url: string): string {
  try {
    const u = new URL(url.startsWith('http') ? url : `https://${url}`)
    return u.hostname.replace(/^www\./, '')
  } catch {
    return url.replace(/^www\./, '').split('/')[0]
  }
}

export async function openSafe(url: string): Promise<{ blocked: boolean }> {
  const domain = extractDomain(url)
  const runtimeState = loadRuntimeState()
  const blockedList =
    runtimeState.blockedSites.length > 0 ? runtimeState.blockedSites : DEFAULT_BLOCKED_SITES
  const blockerActive = runtimeState.blockerActive

  const isBlocked = blockedList.some(
    blocked => domain === blocked || domain.endsWith(`.${blocked}`),
  )

  if (blockerActive && isBlocked) {
    saveRuntimeState({
      ...runtimeState,
      blockerActive,
      blockedAttempts: [
        ...(runtimeState.blockedAttempts ?? []),
        { url: domain, data: new Date().toISOString() },
      ],
    })

    return { blocked: true }
  }

  if (Capacitor.isNativePlatform()) {
    await Browser.open({ url: url.startsWith('http') ? url : `https://${url}` })
  } else {
    window.open(url.startsWith('http') ? url : `https://${url}`, '_blank')
  }

  return { blocked: false }
}
