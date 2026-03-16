export const RUNTIME_STATE_KEY = 'reboot_state'
export const LEGACY_BLOCKER_ACTIVE_KEY = 'blockerActive'

export interface RuntimeUserState {
  nome: string
  avatar: number
  diasObjetivo: number
  motivos: string[]
  dataInicio: string | null
  streak: number
}

export interface RuntimeState {
  screen: string
  user: RuntimeUserState
  checkins: unknown[]
  journal: unknown[]
  recaidas: unknown[]
  licoes: Record<string, { concluida: boolean; dataConclusao: string | null }>
  licoesStreak: number
  setupComplete: boolean
  blockedSites: string[]
  blockerActive: boolean
  blockedAttempts?: Array<{ url: string; data: string }>
}

const DEFAULT_RUNTIME_STATE: RuntimeState = {
  screen: 'setup',
  user: {
    nome: '',
    avatar: 1,
    diasObjetivo: 10,
    motivos: [],
    dataInicio: null,
    streak: 0,
  },
  checkins: [],
  journal: [],
  recaidas: [],
  licoes: {
    1: { concluida: false, dataConclusao: null },
    2: { concluida: false, dataConclusao: null },
    3: { concluida: false, dataConclusao: null },
  },
  licoesStreak: 0,
  setupComplete: false,
  blockedSites: [],
  blockerActive: false,
  blockedAttempts: [],
}

function canUseStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

export function readLegacyBlockerActive() {
  if (!canUseStorage()) return false

  try {
    return JSON.parse(window.localStorage.getItem(LEGACY_BLOCKER_ACTIVE_KEY) || 'false') === true
  } catch {
    return false
  }
}

function writeLegacyBlockerActive(value: boolean) {
  if (!canUseStorage()) return
  window.localStorage.setItem(LEGACY_BLOCKER_ACTIVE_KEY, JSON.stringify(value))
}

export function getCurrentStreakFromStartDate(dataInicio?: string | null, now?: Date) {
  if (!dataInicio) return 0

  const inicio = new Date(dataInicio)
  if (Number.isNaN(inicio.getTime())) return 0

  inicio.setHours(0, 0, 0, 0)

  const hoje = now ? new Date(now) : new Date()
  hoje.setHours(0, 0, 0, 0)

  const diffMs = hoje.getTime() - inicio.getTime()
  const diffDias = Math.round(diffMs / (1000 * 60 * 60 * 24))

  return Math.max(0, diffDias)
}

export function loadRuntimeState(): RuntimeState {
  if (!canUseStorage()) {
    return {
      ...DEFAULT_RUNTIME_STATE,
      user: { ...DEFAULT_RUNTIME_STATE.user },
      licoes: { ...DEFAULT_RUNTIME_STATE.licoes },
      blockedAttempts: [],
    }
  }

  try {
    const saved = JSON.parse(window.localStorage.getItem(RUNTIME_STATE_KEY) || 'null')

    const state: RuntimeState = saved
      ? {
          ...DEFAULT_RUNTIME_STATE,
          ...saved,
          user: {
            ...DEFAULT_RUNTIME_STATE.user,
            ...(saved.user || {}),
          },
          licoes: {
            ...DEFAULT_RUNTIME_STATE.licoes,
            ...(saved.licoes || {}),
          },
          checkins: Array.isArray(saved.checkins) ? saved.checkins : [],
          journal: Array.isArray(saved.journal) ? saved.journal : [],
          recaidas: Array.isArray(saved.recaidas) ? saved.recaidas : [],
          blockedSites: Array.isArray(saved.blockedSites) ? saved.blockedSites : [],
          blockedAttempts: Array.isArray(saved.blockedAttempts) ? saved.blockedAttempts : [],
          blockerActive:
            typeof saved.blockerActive === 'boolean'
              ? saved.blockerActive
              : readLegacyBlockerActive(),
        }
      : {
          ...DEFAULT_RUNTIME_STATE,
          user: { ...DEFAULT_RUNTIME_STATE.user },
          licoes: { ...DEFAULT_RUNTIME_STATE.licoes },
          blockedAttempts: [],
          blockerActive: readLegacyBlockerActive(),
        }

    state.user.streak = getCurrentStreakFromStartDate(state.user.dataInicio)
    return state
  } catch {
    return {
      ...DEFAULT_RUNTIME_STATE,
      user: { ...DEFAULT_RUNTIME_STATE.user },
      licoes: { ...DEFAULT_RUNTIME_STATE.licoes },
      blockedAttempts: [],
      blockerActive: readLegacyBlockerActive(),
    }
  }
}

export function saveRuntimeState(state: RuntimeState) {
  if (!canUseStorage()) return

  const normalizedState: RuntimeState = {
    ...DEFAULT_RUNTIME_STATE,
    ...state,
    user: {
      ...DEFAULT_RUNTIME_STATE.user,
      ...(state.user || {}),
    },
    licoes: {
      ...DEFAULT_RUNTIME_STATE.licoes,
      ...(state.licoes || {}),
    },
    checkins: Array.isArray(state.checkins) ? state.checkins : [],
    journal: Array.isArray(state.journal) ? state.journal : [],
    recaidas: Array.isArray(state.recaidas) ? state.recaidas : [],
    blockedSites: Array.isArray(state.blockedSites) ? state.blockedSites : [],
    blockedAttempts: Array.isArray(state.blockedAttempts) ? state.blockedAttempts : [],
    blockerActive: state.blockerActive === true,
  }

  normalizedState.user.streak = getCurrentStreakFromStartDate(normalizedState.user.dataInicio)

  window.localStorage.setItem(RUNTIME_STATE_KEY, JSON.stringify(normalizedState))
  writeLegacyBlockerActive(normalizedState.blockerActive)
}

export function patchUserRuntimeState(patch: Partial<RuntimeUserState>) {
  const state = loadRuntimeState()
  const nextState: RuntimeState = {
    ...state,
    user: {
      ...state.user,
      ...patch,
    },
  }

  saveRuntimeState(nextState)
  return nextState
}

export function patchBlockerRuntimeState(patch: {
  blockedSites?: string[]
  blockerActive?: boolean
}) {
  const state = loadRuntimeState()
  const nextState: RuntimeState = {
    ...state,
    blockedSites: Array.isArray(patch.blockedSites) ? patch.blockedSites : state.blockedSites,
    blockerActive:
      typeof patch.blockerActive === 'boolean' ? patch.blockerActive : state.blockerActive,
  }

  saveRuntimeState(nextState)
  return nextState
}
