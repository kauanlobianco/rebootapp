import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadRuntimeState, saveRuntimeState } from '@/lib/runtimeState'

const supabaseFromMock = vi.fn()
const loadLocalDataMock = vi.fn()
const saveOnboardingDataMock = vi.fn()

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (...args: unknown[]) => supabaseFromMock(...args),
  },
}))

vi.mock('@/lib/localStore', async () => {
  const actual = await vi.importActual<typeof import('@/lib/localStore')>('@/lib/localStore')
  return {
    ...actual,
    loadLocalData: (...args: unknown[]) => loadLocalDataMock(...args),
    saveOnboardingData: (...args: unknown[]) => saveOnboardingDataMock(...args),
  }
})

import { downloadFromSupabase, uploadToSupabase } from '@/lib/syncService'

describe('syncService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  it('restaura dados remotos em um app resetado antes de qualquer novo upload', async () => {
    loadLocalDataMock.mockResolvedValue({
      onboarding_done: false,
      name: '',
      goal_days: 10,
      motivations: [],
      triggers: [],
    })

    supabaseFromMock.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({
                data: {
                  nome: 'Carlos',
                  goal_days: 30,
                  motivations: ['Família'],
                  onboarding_done: true,
                  last_backup_at: '2026-03-10T10:00:00.000Z',
                  backup_state: {
                    screen: 'dashboard',
                    debugDayOffset: 4,
                    setupComplete: true,
                    user: {
                      nome: 'Carlos',
                      avatar: 2,
                      diasObjetivo: 30,
                      motivos: ['Família'],
                      dataInicio: '2026-03-01T00:00:00.000Z',
                      streak: 0,
                    },
                    checkins: [{ id: 'c1', data: '2026-03-11T09:00:00.000Z', fissura: 2 }],
                    journal: [
                      { id: 'j2', data: '2026-03-12T12:00:00.000Z', titulo: 'Entrada mais nova' },
                      { id: 'j1', data: '2026-03-11T12:00:00.000Z', titulo: 'Primeira entrada' },
                    ],
                    recaidas: [{ id: 'r1', data: '2026-03-05T08:00:00.000Z', motivo: 'Estresse' }],
                    onboarding: {
                      onboarding_done: true,
                      name: 'Carlos',
                      goal_days: 30,
                      motivations: ['Família'],
                      triggers: [{ label: 'Solidão', emoji: '😔' }],
                    },
                  },
                },
                error: null,
              }),
            }),
          }),
        }
      }

      if (table === 'triggers') {
        return {
          select: () => ({
            eq: async () => ({
              data: [{ label: 'Solidão', emoji: '😔' }],
              error: null,
            }),
          }),
        }
      }

      throw new Error(`Tabela inesperada: ${table}`)
    })

    const result = await downloadFromSupabase('user-1')

    expect(result.success).toBe(true)
    expect(result.merged).toBe(true)

    const restored = loadRuntimeState()
    expect(restored.setupComplete).toBe(true)
    expect(restored.user.nome).toBe('Carlos')
    expect(restored.user.motivos).toContain('Família')
    expect(restored.checkins).toHaveLength(1)
    expect(restored.journal).toHaveLength(2)
    expect((restored.journal as Array<{ id: string }>)[0]?.id).toBe('j2')
    expect(restored.recaidas).toHaveLength(1)
    expect(JSON.parse(window.localStorage.getItem('reboot_state') || '{}').debugDayOffset).toBe(4)

    expect(saveOnboardingDataMock).toHaveBeenCalledWith({
      name: 'Carlos',
      goalDays: 30,
      motivations: ['Família'],
      triggers: [{ label: 'Solidão', emoji: '😔' }],
    })
  })

  it('inclui onboarding e gatilhos do Preferences no payload enviado ao backup', async () => {
    saveRuntimeState({
      ...loadRuntimeState(),
      screen: 'dashboard',
      setupComplete: true,
      user: {
        nome: 'Ana',
        avatar: 1,
        diasObjetivo: 90,
        motivos: ['Foco'],
        dataInicio: '2026-03-01T00:00:00.000Z',
        streak: 0,
      },
      checkins: [{ id: 'c1', data: '2026-03-12T09:00:00.000Z', fissura: 1 }],
      journal: [],
      recaidas: [],
      licoes: {
        1: { concluida: true, dataConclusao: '2026-03-10T00:00:00.000Z' },
        2: { concluida: false, dataConclusao: null },
        3: { concluida: false, dataConclusao: null },
      },
      licoesStreak: 2,
      blockedSites: ['example.com'],
      blockerActive: true,
      blockedAttempts: [{ url: 'https://example.com', data: '2026-03-12T11:00:00.000Z' }],
    })
    window.localStorage.setItem('reboot_state', JSON.stringify({
      ...JSON.parse(window.localStorage.getItem('reboot_state') || '{}'),
      debugDayOffset: 2,
    }))

    loadLocalDataMock.mockResolvedValue({
      onboarding_done: true,
      name: 'Ana',
      goal_days: 90,
      motivations: ['Foco'],
      triggers: [{ label: 'Tédio', emoji: '😑' }],
    })

    let upsertPayload: Record<string, unknown> | null = null

    supabaseFromMock.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          upsert: async (payload: Record<string, unknown>) => {
            upsertPayload = payload
            return { error: null }
          },
        }
      }

      throw new Error(`Tabela inesperada: ${table}`)
    })

    const result = await uploadToSupabase('user-2')

    expect(result.success).toBe(true)
    expect(upsertPayload).not.toBeNull()
    expect(upsertPayload).toMatchObject({
      id: 'user-2',
      goal_days: 90,
      motivations: ['Foco'],
      onboarding_done: true,
    })
    expect(upsertPayload?.backup_state).toMatchObject({
      debugDayOffset: 2,
      onboarding: {
        onboarding_done: true,
        name: 'Ana',
        goal_days: 90,
        motivations: ['Foco'],
        triggers: [{ label: 'Tédio', emoji: '😑' }],
      },
      blockedAttempts: [{ url: 'https://example.com', data: '2026-03-12T11:00:00.000Z' }],
    })
  })
})
