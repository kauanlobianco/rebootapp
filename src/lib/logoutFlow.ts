import type { PreferencesPlugin } from '@capacitor/preferences'
import { type SupabaseClient } from '@supabase/supabase-js'

export const LOGOUT_IN_PROGRESS_KEY = 'reboot_logout_in_progress'
export const LOGOUT_REDIRECT_PATH = '/pre-compra.html'

function wait(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function withTimeout<T>(
  label: string,
  task: Promise<T>,
  timeoutMs: number,
): Promise<T> {
  let timeoutId: number | null = null

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = window.setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs}ms`))
    }, timeoutMs)
  })

  try {
    return await Promise.race([task, timeoutPromise])
  } finally {
    if (timeoutId !== null) {
      window.clearTimeout(timeoutId)
    }
  }
}

type AuthLikeClient = Pick<SupabaseClient, 'auth'>

export async function waitForAuthenticatedUserId(
  authClient: AuthLikeClient,
  attempts = 8,
  delayMs = 250,
) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const {
        data: { user },
      } = await authClient.auth.getUser()
      if (user?.id) return user.id
    } catch (error) {
      console.warn('[Reboot] getUser falhou durante logout:', error)
    }

    await wait(delayMs)
  }

  return ''
}

export async function releaseDeviceAccessWithRetries(
  userId: string,
  releaser: (userId: string, source: string) => Promise<void>,
  attempts = 4,
  delayMs = 900,
) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt > 0) {
      await wait(delayMs)
    }

    console.log('[Reboot][logout] releaseDeviceAccess started', {
      userId,
      attempt: attempt + 1,
    })

    await withTimeout(
      `releaseDeviceAccess attempt ${attempt + 1}`,
      releaser(userId, `logout-attempt-${attempt + 1}`),
      4000,
    )

    console.log('[Reboot][logout] releaseDeviceAccess finished', {
      userId,
      attempt: attempt + 1,
    })
  }
}

export function clearSupabaseStorage(storage: Storage) {
  const keysToRemove: string[] = []

  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index)
    if (!key) continue
    if (!key.startsWith('sb-')) continue
    if (!key.includes('-auth-token')) continue
    keysToRemove.push(key)
    keysToRemove.push(`${key}-code-verifier`)
    keysToRemove.push(`${key}-user`)
  }

  for (const key of [...new Set(keysToRemove)]) {
    try {
      storage.removeItem(key)
    } catch (error) {
      console.warn(`[Reboot] removeItem(${key}) falhou:`, error)
    }
  }
}

export async function waitForSignedOutEvent(
  authClient: AuthLikeClient,
  timeoutMs = 1800,
) {
  await new Promise<void>(resolve => {
    const subscription = authClient.auth.onAuthStateChange((event) => {
      if (event !== 'SIGNED_OUT') return
      window.clearTimeout(timeout)
      subscription.data.subscription.unsubscribe()
      resolve()
    })

    const timeout = window.setTimeout(() => {
      subscription.data.subscription.unsubscribe()
      resolve()
    }, timeoutMs)
  })
}

interface FinalizeLogoutCleanupOptions {
  preferences: Pick<PreferencesPlugin, 'clear'>
  deviceIdentity: { installId?: string; label?: string } | null | undefined
  restoreDeviceIdentity: (
    snapshot: { installId?: string; label?: string } | null | undefined,
  ) => void
  clearAccountInfo: () => void
}

export async function finalizeLogoutCleanup({
  preferences,
  deviceIdentity,
  restoreDeviceIdentity,
  clearAccountInfo: clearAccountInfoFn,
}: FinalizeLogoutCleanupOptions) {
  try {
    console.log('[Reboot][logout] storage clear started')
    window.localStorage.clear()
  } catch (error) {
    console.warn('[Reboot] localStorage.clear falhou:', error)
  }

  try {
    window.sessionStorage.clear()
  } catch (error) {
    console.warn('[Reboot] sessionStorage.clear falhou:', error)
  }
  console.log('[Reboot][logout] storage clear finished')

  try {
    console.log('[Reboot][logout] preferences clear started')
    await withTimeout('Preferences.clear', preferences.clear(), 2500)
  } catch (error) {
    console.warn('[Reboot] Preferences.clear falhou:', error)
  }
  console.log('[Reboot][logout] preferences clear finished')

  restoreDeviceIdentity(deviceIdentity)
  console.log('[Reboot][logout] install identity restored')

  try {
    window.localStorage.removeItem(LOGOUT_IN_PROGRESS_KEY)
  } catch (error) {
    console.warn(`[Reboot] removeItem(${LOGOUT_IN_PROGRESS_KEY}) falhou:`, error)
  }

  clearAccountInfoFn()
}
