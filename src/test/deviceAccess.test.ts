import { beforeEach, describe, expect, it, vi } from 'vitest'

const supabaseFromMock = vi.fn()

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (...args: unknown[]) => supabaseFromMock(...args),
  },
}))

vi.mock('@/lib/nativeInfo', () => ({
  getDeviceInfo: vi.fn(async () => ({
    androidVersion: '14',
    deviceModel: 'Pixel Test',
    batteryLevel: 0.8,
    isCharging: true,
    networkType: 'wifi',
  })),
}))

import { DEVICE_ACCESS_DENIED_MESSAGE, claimDeviceAccess } from '@/lib/deviceAccess'

describe('deviceAccess', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  it('permite vincular a conta ao dispositivo atual quando nao ha lock remoto', async () => {
    let insertPayload: Record<string, unknown> | null = null

    supabaseFromMock.mockImplementation((table: string) => {
      if (table === 'triggers') {
        return {
          select: () => ({
            eq: async () => ({
              data: [],
              error: null,
            }),
          }),
          delete: () => ({
            eq: () => ({
              like: async () => ({
                error: null,
              }),
            }),
          }),
          insert: async (payload: Record<string, unknown>) => {
            insertPayload = payload
            return { error: null }
          },
        }
      }

      throw new Error(`Tabela inesperada: ${table}`)
    })

    const result = await claimDeviceAccess('user-1')

    expect(result.allowed).toBe(true)
    expect(insertPayload).toMatchObject({
      user_id: 'user-1',
      label: expect.stringMatching(/^__device_lock__::.+::\d{4}-\d{2}-\d{2}T/),
      emoji: 'Pixel Test',
    })
  })

  it('bloqueia login quando existe sessao ativa em outro dispositivo', async () => {
    window.localStorage.setItem('reboot_install_id', 'device-local')
    const activeUntil = new Date(Date.now() + 60_000).toISOString()

    supabaseFromMock.mockImplementation((table: string) => {
      if (table === 'triggers') {
        return {
          select: () => ({
            eq: async () => ({
              data: [{
                label: `__device_lock__::device-remoto::${activeUntil}`,
                emoji: 'Outro aparelho',
              }],
              error: null,
            }),
          }),
          delete: () => ({
            eq: () => ({
              like: async () => ({
                error: null,
              }),
            }),
          }),
          insert: async () => ({ error: null }),
        }
      }

      throw new Error(`Tabela inesperada: ${table}`)
    })

    const result = await claimDeviceAccess('user-2')

    expect(result.allowed).toBe(false)
    expect(result.error).toBe(DEVICE_ACCESS_DENIED_MESSAGE)
  })

  it('permite login quando o vinculo remoto esta expirado e atualiza para o dispositivo atual', async () => {
    window.localStorage.setItem('reboot_install_id', 'device-local')
    let insertPayload: Record<string, unknown> | null = null
    const expiredAt = new Date(Date.now() - 60_000).toISOString()

    supabaseFromMock.mockImplementation((table: string) => {
      if (table === 'triggers') {
        return {
          select: () => ({
            eq: async () => ({
              data: [{
                label: `__device_lock__::device-remoto::${expiredAt}`,
                emoji: 'Outro aparelho',
              }],
              error: null,
            }),
          }),
          delete: () => ({
            eq: () => ({
              like: async () => ({
                error: null,
              }),
            }),
          }),
          insert: async (payload: Record<string, unknown>) => {
            insertPayload = payload
            return { error: null }
          },
        }
      }

      throw new Error(`Tabela inesperada: ${table}`)
    })

    const result = await claimDeviceAccess('user-3')

    expect(result.allowed).toBe(true)
    expect(insertPayload).toMatchObject({
      user_id: 'user-3',
      label: expect.stringMatching(/^__device_lock__::device-local::/),
      emoji: 'Pixel Test',
    })
  })

  it('nao bloqueia por lock legado sem expiracao e substitui pelo dispositivo atual', async () => {
    window.localStorage.setItem('reboot_install_id', 'device-local')
    let insertPayload: Record<string, unknown> | null = null

    supabaseFromMock.mockImplementation((table: string) => {
      if (table === 'triggers') {
        return {
          select: () => ({
            eq: async () => ({
              data: [{
                label: '__device_lock__::device-antigo',
                emoji: 'Aparelho antigo',
              }],
              error: null,
            }),
          }),
          delete: () => ({
            eq: () => ({
              like: async () => ({
                error: null,
              }),
            }),
          }),
          insert: async (payload: Record<string, unknown>) => {
            insertPayload = payload
            return { error: null }
          },
        }
      }

      throw new Error(`Tabela inesperada: ${table}`)
    })

    const result = await claimDeviceAccess('user-4')

    expect(result.allowed).toBe(true)
    expect(insertPayload).toMatchObject({
      user_id: 'user-4',
      label: expect.stringMatching(/^__device_lock__::device-local::/),
      emoji: 'Pixel Test',
    })
  })

  it('bloqueia o login se outro dispositivo assumir o lock durante a confirmacao final', async () => {
    window.localStorage.setItem('reboot_install_id', 'device-local')
    const activeUntil = new Date(Date.now() + 60_000).toISOString()
    let selectCallCount = 0

    supabaseFromMock.mockImplementation((table: string) => {
      if (table === 'triggers') {
        return {
          select: () => ({
            eq: async () => {
              selectCallCount += 1
              if (selectCallCount === 1) {
                return {
                  data: [],
                  error: null,
                }
              }

              return {
                data: [{
                  label: `__device_lock__::device-remoto::${activeUntil}`,
                  emoji: 'Outro aparelho',
                }],
                error: null,
              }
            },
          }),
          delete: () => ({
            eq: () => ({
              like: async () => ({
                error: null,
              }),
            }),
          }),
          insert: async () => ({ error: null }),
        }
      }

      throw new Error(`Tabela inesperada: ${table}`)
    })

    const result = await claimDeviceAccess('user-5')

    expect(result.allowed).toBe(false)
    expect(result.error).toBe(DEVICE_ACCESS_DENIED_MESSAGE)
  })
})
