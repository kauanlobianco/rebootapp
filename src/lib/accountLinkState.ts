export const ACCOUNT_LINK_GRACE_KEY = 'reboot_account_link_grace'
export const ACCOUNT_LINK_GRACE_MS = 15_000

interface AccountLinkGraceInfo {
  userId: string
  startedAt: string
  expiresAt: string
  source: string
}

function canUseStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

export function getAccountLinkGraceInfo(): AccountLinkGraceInfo | null {
  if (!canUseStorage()) return null

  try {
    const raw = window.localStorage.getItem(ACCOUNT_LINK_GRACE_KEY)
    if (!raw) return null

    const parsed = JSON.parse(raw) as Partial<AccountLinkGraceInfo>
    if (!parsed?.userId || !parsed?.expiresAt) return null

    return {
      userId: parsed.userId,
      startedAt: parsed.startedAt || new Date().toISOString(),
      expiresAt: parsed.expiresAt,
      source: parsed.source || 'unknown',
    }
  } catch {
    return null
  }
}

export function getAccountLinkGraceRemainingMs(userId?: string) {
  const info = getAccountLinkGraceInfo()
  if (!info) return 0
  if (userId && info.userId !== userId) return 0

  const remaining = Date.parse(info.expiresAt) - Date.now()
  return remaining > 0 ? remaining : 0
}

export function isAccountLinkGraceActive(userId?: string) {
  return getAccountLinkGraceRemainingMs(userId) > 0
}

export function startAccountLinkGraceWindow(userId: string, source = 'sync-success') {
  if (!canUseStorage() || !userId) return

  const now = new Date()
  const expiresAt = new Date(now.getTime() + ACCOUNT_LINK_GRACE_MS)
  const payload: AccountLinkGraceInfo = {
    userId,
    startedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    source,
  }

  window.localStorage.setItem(ACCOUNT_LINK_GRACE_KEY, JSON.stringify(payload))
  console.log('[Reboot][account] post-link grace window started', payload)
}

export function clearAccountLinkGraceWindow() {
  if (!canUseStorage()) return
  window.localStorage.removeItem(ACCOUNT_LINK_GRACE_KEY)
}
