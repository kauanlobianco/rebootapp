import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LOGOUT_IN_PROGRESS_KEY,
  clearSupabaseStorage,
  finalizeLogoutCleanup,
  releaseDeviceAccessWithRetries,
  waitForAuthenticatedUserId,
} from '@/lib/logoutFlow'

describe('logoutFlow', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('remove apenas chaves do Supabase auth storage', () => {
    localStorage.setItem('sb-test-auth-token', 'token')
    localStorage.setItem('sb-test-auth-token-code-verifier', 'verifier')
    localStorage.setItem('sb-test-auth-token-user', 'user')
    localStorage.setItem('reboot_state', 'keep')

    clearSupabaseStorage(localStorage)

    expect(localStorage.getItem('sb-test-auth-token')).toBeNull()
    expect(localStorage.getItem('sb-test-auth-token-code-verifier')).toBeNull()
    expect(localStorage.getItem('sb-test-auth-token-user')).toBeNull()
    expect(localStorage.getItem('reboot_state')).toBe('keep')
  })

  it('busca o user id autenticado com retries', async () => {
    const getUser = vi
      .fn()
      .mockResolvedValueOnce({ data: { user: null } })
      .mockResolvedValueOnce({ data: { user: null } })
      .mockResolvedValueOnce({ data: { user: { id: 'user-1' } } })

    const promise = waitForAuthenticatedUserId({
      auth: { getUser } as never,
    } as never, 3, 100)

    await vi.runAllTimersAsync()

    await expect(promise).resolves.toBe('user-1')
    expect(getUser).toHaveBeenCalledTimes(3)
  })

  it('repete releaseDeviceAccess com sources incrementais', async () => {
    const releaser = vi.fn().mockResolvedValue(undefined)

    const promise = releaseDeviceAccessWithRetries('user-1', releaser, 3, 100)

    await vi.runAllTimersAsync()
    await promise

    expect(releaser).toHaveBeenNthCalledWith(1, 'user-1', 'logout-attempt-1')
    expect(releaser).toHaveBeenNthCalledWith(2, 'user-1', 'logout-attempt-2')
    expect(releaser).toHaveBeenNthCalledWith(3, 'user-1', 'logout-attempt-3')
  })

  it('limpa storage local mas restaura identidade preservada do dispositivo', async () => {
    localStorage.setItem(LOGOUT_IN_PROGRESS_KEY, '1')
    localStorage.setItem('random', 'value')
    sessionStorage.setItem('temp', 'value')

    const preferences = { clear: vi.fn().mockResolvedValue(undefined) }
    const restoreDeviceIdentity = vi.fn(({ installId, label }) => {
      if (installId) localStorage.setItem('reboot_install_id', installId)
      if (label) localStorage.setItem('reboot_install_label', label)
    })
    const clearAccountInfoFn = vi.fn()

    await finalizeLogoutCleanup({
      preferences,
      deviceIdentity: { installId: 'device-local', label: 'Pixel Test' },
      restoreDeviceIdentity,
      clearAccountInfo: clearAccountInfoFn,
    })

    expect(preferences.clear).toHaveBeenCalled()
    expect(clearAccountInfoFn).toHaveBeenCalled()
    expect(restoreDeviceIdentity).toHaveBeenCalled()
    expect(localStorage.getItem('random')).toBeNull()
    expect(sessionStorage.getItem('temp')).toBeNull()
    expect(localStorage.getItem(LOGOUT_IN_PROGRESS_KEY)).toBeNull()
    expect(localStorage.getItem('reboot_install_id')).toBe('device-local')
    expect(localStorage.getItem('reboot_install_label')).toBe('Pixel Test')
  })
})
