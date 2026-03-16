import type { RuntimeState } from '@/lib/runtimeState'

export interface Trigger {
  emoji: string
  label: string
}

export const MOTIVATION_OPTIONS = [
  { id: 'health', emoji: '💪', label: 'Saúde' },
  { id: 'relationship', emoji: '❤️', label: 'Relacionamento' },
  { id: 'focus', emoji: '🎯', label: 'Foco' },
  { id: 'productivity', emoji: '🚀', label: 'Produtividade' },
  { id: 'self_esteem', emoji: '🌟', label: 'Autoestima' },
  { id: 'spirituality', emoji: '🙏', label: 'Espiritualidade' },
] as const

export const TRIGGER_SUGGESTIONS: Trigger[] = [
  { emoji: '😤', label: 'Estresse' },
  { emoji: '😑', label: 'Tédio' },
  { emoji: '😔', label: 'Solidão' },
  { emoji: '🌙', label: 'Antes de dormir' },
  { emoji: '😡', label: 'Após discutir' },
]

export const GOAL_OPTIONS = [
  { days: 5, label: '5 dias', emoji: '🌱', desc: 'Primeiro passo' },
  { days: 10, label: '10 dias', emoji: '💪', desc: 'Construindo o hábito' },
  { days: 15, label: '15 dias', emoji: '🔥', desc: 'Desafio recomendado' },
  { days: 30, label: '30 dias', emoji: '🏆', desc: 'Um mês inteiro' },
] as const

export const TOTAL_ONBOARDING_STEPS = 5
export const PRECOMPRA_NAME_KEY = 'reboot_precompra_nome'

export function readPrefilledOnboardingName() {
  const fromPrecompra = sessionStorage.getItem(PRECOMPRA_NAME_KEY)?.trim() || ''
  if (fromPrecompra) {
    sessionStorage.removeItem(PRECOMPRA_NAME_KEY)
  }
  return fromPrecompra
}

export function buildOnboardingMotivations(selectedMotivations: string[], customMotivation: string) {
  return [
    ...selectedMotivations.map(
      id => MOTIVATION_OPTIONS.find(option => option.id === id)?.label ?? id,
    ),
    ...(customMotivation.trim() ? [customMotivation.trim()] : []),
  ]
}

export function addUniqueTrigger(triggers: Trigger[], nextTrigger: Trigger) {
  if (triggers.find(trigger => trigger.label === nextTrigger.label)) {
    return triggers
  }

  return [...triggers, nextTrigger]
}

export function removeTriggerByLabel(triggers: Trigger[], label: string) {
  return triggers.filter(trigger => trigger.label !== label)
}

export function buildCompletedRuntimeState(
  runtimeState: RuntimeState,
  payload: {
    name: string
    motivations: string[]
    goalDays: number
  },
) {
  return {
    ...runtimeState,
    setupComplete: true,
    screen: 'dashboard',
    user: {
      ...runtimeState.user,
      nome: payload.name.trim() || 'Usuário',
      motivos: payload.motivations,
      diasObjetivo: payload.goalDays,
      dataInicio: runtimeState.user.dataInicio ?? new Date().toISOString(),
    },
  }
}
