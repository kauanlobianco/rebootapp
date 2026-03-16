export const ACCOUNT_KEY = 'reboot_account'

export interface AccountInfo {
  email: string
  userId: string
  lastBackupAt: string | null
}

export function getAccountInfo(): AccountInfo | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function saveAccountInfo(info: AccountInfo) {
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(info))
  console.log('[Reboot][account] reboot_account saved', {
    userId: info.userId,
    hasEmail: !!info.email,
    lastBackupAt: info.lastBackupAt,
  })
  console.log('[Reboot][sync] reboot_account saved', {
    userId: info.userId,
    hasEmail: !!info.email,
    lastBackupAt: info.lastBackupAt,
  })
}

export function clearAccountInfo() {
  console.warn('[Reboot][account] reboot_account cleared', {
    reason: 'clearAccountInfo-helper',
  })
  localStorage.removeItem(ACCOUNT_KEY)
}
