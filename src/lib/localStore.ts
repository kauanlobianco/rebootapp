import { Preferences } from '@capacitor/preferences'
import { Capacitor } from '@capacitor/core'
import { loadRuntimeState } from './runtimeState'

const KEYS = {
  ONBOARDING_DONE: 'reboot_onboarding_done',
  NAME:            'reboot_name',
  GOAL_DAYS:       'reboot_goal_days',
  MOTIVATIONS:     'reboot_motivations',
  TRIGGERS:        'reboot_triggers',
}

export interface Trigger {
  label: string
  emoji: string
}

export interface OnboardingData {
  name:        string
  goalDays:    number
  motivations: string[]
  triggers:    Trigger[]
}

export interface LocalOnboardingData {
  onboarding_done: boolean
  name: string
  goal_days: number
  motivations: string[]
  triggers: Trigger[]
}

export async function saveOnboardingData(data: OnboardingData): Promise<void> {
  console.log('[Reboot][sync] saveOnboardingData started', {
    native: Capacitor.isNativePlatform(),
    goalDays: data.goalDays,
    motivations: data.motivations.length,
    triggers: data.triggers.length,
  })

  await Promise.all([
    Preferences.set({ key: KEYS.NAME,            value: data.name }),
    Preferences.set({ key: KEYS.GOAL_DAYS,       value: String(data.goalDays) }),
    Preferences.set({ key: KEYS.MOTIVATIONS,     value: JSON.stringify(data.motivations) }),
    Preferences.set({ key: KEYS.TRIGGERS,        value: JSON.stringify(data.triggers) }),
    Preferences.set({ key: KEYS.ONBOARDING_DONE, value: 'true' }),
  ])

  console.log('[Reboot][sync] saveOnboardingData completed')
}

export async function loadLocalData(): Promise<LocalOnboardingData> {
  try {
    const [done, name, goalDays, motivations, triggers] = await Promise.all([
      Preferences.get({ key: KEYS.ONBOARDING_DONE }),
      Preferences.get({ key: KEYS.NAME }),
      Preferences.get({ key: KEYS.GOAL_DAYS }),
      Preferences.get({ key: KEYS.MOTIVATIONS }),
      Preferences.get({ key: KEYS.TRIGGERS }),
    ])

    const result = {
      onboarding_done: done.value === 'true',
      name:            name.value ?? '',
      goal_days:       Number(goalDays.value ?? 10),
      motivations:     JSON.parse(motivations.value ?? '[]') as string[],
      triggers:        JSON.parse(triggers.value  ?? '[]') as Trigger[],
    }

    console.log('[Reboot][sync] loadLocalData resolved from Preferences', {
      native: Capacitor.isNativePlatform(),
      onboardingDone: result.onboarding_done,
      namePresent: !!result.name,
      motivations: result.motivations.length,
      triggers: result.triggers.length,
    })

    return result
  } catch (error) {
    const runtime = loadRuntimeState()
    const fallback = {
      onboarding_done: runtime.setupComplete,
      name: runtime.user.nome || '',
      goal_days: runtime.user.diasObjetivo || 10,
      motivations: Array.isArray(runtime.user.motivos) ? runtime.user.motivos : [],
      triggers: [] as Trigger[],
    }

    console.warn('[Reboot][sync] loadLocalData failed, using runtime fallback', {
      native: Capacitor.isNativePlatform(),
      error: error instanceof Error ? error.message : String(error),
      onboardingDone: fallback.onboarding_done,
      namePresent: !!fallback.name,
      motivations: fallback.motivations.length,
    })

    return fallback
  }
}
