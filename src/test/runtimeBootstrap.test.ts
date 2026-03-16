import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadBootRuntimeState } from '@/lib/runtimeBootstrap'
import { RUNTIME_STATE_KEY, loadRuntimeState, saveRuntimeState } from '@/lib/runtimeState'

const loadLocalDataMock = vi.fn()

vi.mock('@/lib/localStore', () => ({
  loadLocalData: (...args: unknown[]) => loadLocalDataMock(...args),
}))

describe('loadBootRuntimeState', () => {
  beforeEach(() => {
    localStorage.clear()
    loadLocalDataMock.mockReset()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-06-15T12:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('reconstroi reboot_state a partir do Preferences quando o runtime esta vazio', async () => {
    loadLocalDataMock.mockResolvedValue({
      onboarding_done: true,
      name: 'Kauan',
      goal_days: 21,
      motivations: ['foco', 'saude'],
      triggers: [],
    })

    const restored = await loadBootRuntimeState()
    const persisted = JSON.parse(localStorage.getItem(RUNTIME_STATE_KEY) || 'null')

    expect(restored.setupComplete).toBe(true)
    expect(restored.screen).toBe('dashboard')
    expect(restored.user.nome).toBe('Kauan')
    expect(restored.user.diasObjetivo).toBe(21)
    expect(restored.user.motivos).toEqual(['foco', 'saude'])
    expect(restored.user.dataInicio).toBe('2025-06-15T12:00:00.000Z')
    expect(persisted.setupComplete).toBe(true)
  })

  it('nao sobrescreve runtime parcial que ja tem progresso local', async () => {
    const state = loadRuntimeState()
    state.user.nome = 'Local'
    state.user.dataInicio = '2025-06-01T00:00:00.000Z'
    saveRuntimeState(state)

    loadLocalDataMock.mockResolvedValue({
      onboarding_done: true,
      name: 'Preferences',
      goal_days: 30,
      motivations: ['disciplina'],
      triggers: [],
    })

    const restored = await loadBootRuntimeState()

    expect(restored.setupComplete).toBe(false)
    expect(restored.user.nome).toBe('Local')
    expect(restored.user.dataInicio).toBe('2025-06-01T00:00:00.000Z')
  })

  it('retorna o runtime atual quando o fallback do Preferences falha', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    loadLocalDataMock.mockRejectedValue(new Error('preferences offline'))

    const restored = await loadBootRuntimeState()

    expect(restored.setupComplete).toBe(false)
    expect(restored.user.nome).toBe('')
    expect(warnSpy).toHaveBeenCalled()
  })
})
