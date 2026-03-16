import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  PRECOMPRA_NAME_KEY,
  addUniqueTrigger,
  buildCompletedRuntimeState,
  buildOnboardingMotivations,
  readPrefilledOnboardingName,
  removeTriggerByLabel,
} from '@/lib/onboardingFlow'
import { loadRuntimeState } from '@/lib/runtimeState'

describe('onboardingFlow', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-06-15T12:00:00.000Z'))
  })

  it('lê e limpa o nome vindo do pre-compra', () => {
    sessionStorage.setItem(PRECOMPRA_NAME_KEY, 'Kauan')

    expect(readPrefilledOnboardingName()).toBe('Kauan')
    expect(sessionStorage.getItem(PRECOMPRA_NAME_KEY)).toBeNull()
  })

  it('monta a lista final de motivos com labels e campo customizado', () => {
    expect(buildOnboardingMotivations(['health', 'focus'], 'Disciplina')).toEqual([
      'Saúde',
      'Foco',
      'Disciplina',
    ])
  })

  it('adiciona e remove gatilhos sem duplicar labels', () => {
    const initial = [{ emoji: '😤', label: 'Estresse' }]
    const withDuplicate = addUniqueTrigger(initial, { emoji: '🔥', label: 'Estresse' })
    const withNew = addUniqueTrigger(initial, { emoji: '😔', label: 'Solidão' })

    expect(withDuplicate).toEqual(initial)
    expect(withNew).toEqual([
      { emoji: '😤', label: 'Estresse' },
      { emoji: '😔', label: 'Solidão' },
    ])
    expect(removeTriggerByLabel(withNew, 'Estresse')).toEqual([
      { emoji: '😔', label: 'Solidão' },
    ])
  })

  it('gera o runtime final concluído sem perder campos existentes', () => {
    const state = loadRuntimeState()
    state.user.avatar = 3

    const completed = buildCompletedRuntimeState(state, {
      name: 'Kauan',
      motivations: ['Foco'],
      goalDays: 15,
    })

    expect(completed.setupComplete).toBe(true)
    expect(completed.screen).toBe('dashboard')
    expect(completed.user.nome).toBe('Kauan')
    expect(completed.user.motivos).toEqual(['Foco'])
    expect(completed.user.diasObjetivo).toBe(15)
    expect(completed.user.avatar).toBe(3)
    expect(completed.user.dataInicio).toBe('2025-06-15T12:00:00.000Z')
  })
})
