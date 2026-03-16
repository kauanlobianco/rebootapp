import { supabase } from './supabase'
import {
  getAccountInfo,
  saveAccountInfo,
  clearAccountInfo,
  type AccountInfo,
} from './accountStorage'
import {
  loadRuntimeState,
  saveRuntimeState,
  getCurrentStreakFromStartDate,
  type RuntimeState,
} from './runtimeState'
import {
  loadLocalData,
  saveOnboardingData,
  type LocalOnboardingData,
  type Trigger,
} from './localStore'

const DEFAULT_LICOES: RuntimeState['licoes'] = {
  1: { concluida: false, dataConclusao: null },
  2: { concluida: false, dataConclusao: null },
  3: { concluida: false, dataConclusao: null },
}

interface BackupStatePayload extends Partial<RuntimeState> {
  user?: Partial<RuntimeState['user']>
  onboarding?: Partial<LocalOnboardingData> & { goalDays?: number }
  [key: string]: unknown
}

interface ProfileBackupRow {
  backup_state: BackupStatePayload | null
  last_backup_at: string | null
  goal_days: number | null
  motivations: string[] | null
  onboarding_done: boolean | null
}

export { getAccountInfo, saveAccountInfo, clearAccountInfo }
export type { AccountInfo }

/**
 * Envia o estado completo do app para o Supabase.
 * O backup em `profiles.backup_state` vira a fonte de verdade para restore:
 * runtimeState + onboarding salvo em Preferences.
 */
export async function uploadToSupabase(userId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const rawState = loadStoredRuntimeState()
    const state = loadRuntimeState()
    const localData = await loadLocalData()
    const onboarding = buildOnboardingSnapshot(state, localData)
    const now = new Date().toISOString()
    const backupState = buildBackupStatePayload(rawState, state, onboarding)
    console.log('[Reboot][sync] runtime state read summary', {
      userId,
      rawStatePresent: Object.keys(rawState).length > 0,
      screen: state.screen,
      setupComplete: state.setupComplete,
      streak: state.user.streak,
      checkins: state.checkins.length,
      journal: state.journal.length,
      recaidas: state.recaidas.length,
      blockedAttempts: (state.blockedAttempts || []).length,
    })
    console.log('[Reboot][sync] uploadToSupabase started', {
      userId,
      streak: state.user.streak,
      checkins: state.checkins.length,
      journal: state.journal.length,
      recaidas: state.recaidas.length,
      setupComplete: state.setupComplete,
    })

    const { error } = await supabase
      .from('profiles')
      .upsert(
        {
          id: userId,
          goal_days: onboarding.goal_days || state.user.diasObjetivo,
          motivations: onboarding.motivations,
          onboarding_done: onboarding.onboarding_done,
          backup_state: backupState,
          last_backup_at: now,
        },
        { onConflict: 'id' },
      )

    if (error) throw error

    const account = getAccountInfo()
    if (account) saveAccountInfo({ ...account, lastBackupAt: now })
    console.log('[Reboot][sync] uploadToSupabase succeeded', {
      userId,
      lastBackupAt: now,
      accountUpdated: !!account,
    })

    return { success: true }
  } catch (e: unknown) {
    const msg = getErrorMessage(e)
    console.warn('[Reboot][sync] uploadToSupabase failed', { userId, error: msg })
    return { success: false, error: msg }
  }
}

/**
 * Baixa dados da nuvem e faz merge com o local.
 * Estratégia:
 * - app resetado: nuvem vence e repopula localStorage + Preferences
 * - app já em uso: arrays são unidos e o usuário com maior streak vence
 */
export async function downloadFromSupabase(userId: string): Promise<{ success: boolean; merged?: boolean; error?: string }> {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('backup_state, last_backup_at, goal_days, motivations, onboarding_done')
      .eq('id', userId)
      .single<ProfileBackupRow>()

    if (error || !data) return { success: true, merged: false }

    const localRawState = loadStoredRuntimeState()
    const localState = loadRuntimeState()
    const localData = await loadLocalData()
    const remoteTriggers = await loadRemoteTriggers(userId)
    const remoteState = normalizeRemoteState(data, remoteTriggers)
    const remoteRawState = buildHydratedRemoteState(data, remoteState)

    if (!hasRemoteData(remoteState)) {
      updateLastBackupTimestamp(data.last_backup_at)
      return { success: true, merged: false }
    }

    const localIsEmpty = isLocalStateEmpty(localState, localData)
    const remotePreferred = localIsEmpty || remoteState.user.streak >= localState.user.streak

    const mergedOnboarding = mergeOnboardingData(localData, extractRemoteOnboarding(data, remoteState, remoteTriggers), remotePreferred)
    const mergedState = localIsEmpty
      ? restoreRemoteState(remoteRawState, mergedOnboarding)
      : mergeRuntimeState(localState, remoteState, localRawState, remoteRawState, mergedOnboarding, remotePreferred)

    saveRuntimeState(mergedState)

    if (mergedOnboarding.onboarding_done) {
      await saveOnboardingData({
        name: mergedOnboarding.name || mergedState.user.nome || 'Usuario',
        goalDays: mergedOnboarding.goal_days || mergedState.user.diasObjetivo || 10,
        motivations: mergedOnboarding.motivations.length > 0
          ? mergedOnboarding.motivations
          : mergedState.user.motivos,
        triggers: mergedOnboarding.triggers,
      })
    }

    updateLastBackupTimestamp(data.last_backup_at)

    return {
      success: true,
      merged: localIsEmpty || remotePreferred || mergedOnboarding.onboarding_done !== localData.onboarding_done,
    }
  } catch (e: unknown) {
    const msg = getErrorMessage(e)
    return { success: false, error: msg }
  }
}

/** Chamar no boot — faz upload silencioso se passou mais de 24h. */
export async function scheduleAutoSync(): Promise<void> {
  try {
    const account = getAccountInfo()
    if (!account?.userId) return

    const last = account.lastBackupAt ? new Date(account.lastBackupAt) : null
    const hoursAgo = last ? (Date.now() - last.getTime()) / 36e5 : 999

    if (hoursAgo >= 24) uploadToSupabase(account.userId).catch(() => {})
  } catch {
    // silencioso — nunca bloquear o app
  }
}

function buildOnboardingSnapshot(state: RuntimeState, localData: LocalOnboardingData): LocalOnboardingData {
  const motivations = mergeStrings(localData.motivations, state.user.motivos)

  return {
    onboarding_done: localData.onboarding_done || state.setupComplete,
    name: localData.name || state.user.nome || '',
    goal_days: positiveNumber(localData.goal_days, state.user.diasObjetivo || 10),
    motivations,
    triggers: normalizeTriggers(localData.triggers),
  }
}

type StoredRuntimeState = Record<string, unknown> & Partial<RuntimeState>

function loadStoredRuntimeState(): StoredRuntimeState {
  try {
    const raw = localStorage.getItem('reboot_state')
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return isRecord(parsed) ? parsed as StoredRuntimeState : {}
  } catch {
    return {}
  }
}

function buildBackupStatePayload(
  rawState: StoredRuntimeState,
  state: RuntimeState,
  onboarding: LocalOnboardingData,
): BackupStatePayload {
  return {
    ...rawState,
    ...state,
    user: {
      ...getRecord(rawState.user),
      ...state.user,
      nome: onboarding.name || state.user.nome,
      diasObjetivo: onboarding.goal_days || state.user.diasObjetivo,
      motivos: onboarding.motivations,
    },
    checkins: state.checkins,
    journal: state.journal,
    recaidas: state.recaidas,
    licoes: state.licoes,
    licoesStreak: state.licoesStreak,
    blockedSites: state.blockedSites,
    blockerActive: state.blockerActive,
    blockedAttempts: state.blockedAttempts ?? [],
    setupComplete: state.setupComplete || onboarding.onboarding_done,
    screen: state.screen,
    onboarding,
  }
}

function extractRemoteOnboarding(
  row: ProfileBackupRow,
  remoteState: RuntimeState,
  remoteTriggers: Trigger[],
): LocalOnboardingData {
  const backup = row.backup_state?.onboarding

  return {
    onboarding_done: Boolean(
      backup?.onboarding_done ??
      remoteState.setupComplete ??
      row.onboarding_done,
    ),
    name: asNonEmptyString(backup?.name) || remoteState.user.nome || '',
    goal_days: positiveNumber(
      backup?.goal_days ?? backup?.goalDays,
      remoteState.user.diasObjetivo || row.goal_days || 10,
    ),
    motivations: mergeStrings(
      normalizeStringArray(backup?.motivations),
      remoteState.user.motivos,
      normalizeStringArray(row.motivations),
    ),
    triggers: mergeTriggers(normalizeTriggers(backup?.triggers), remoteTriggers),
  }
}

function normalizeRemoteState(row: ProfileBackupRow, remoteTriggers: Trigger[]): RuntimeState {
  const backup = row.backup_state ?? {}
  const remoteUser = backup.user ?? {}
  const remoteOnboarding = extractRemoteOnboarding(
    row,
    {
      screen: typeof backup.screen === 'string' ? backup.screen : 'dashboard',
      user: {
        nome: asNonEmptyString(remoteUser.nome),
        avatar: numberOr(remoteUser.avatar, 1),
        diasObjetivo: positiveNumber(remoteUser.diasObjetivo, row.goal_days || 10),
        motivos: mergeStrings(normalizeStringArray(remoteUser.motivos), normalizeStringArray(row.motivations)),
        dataInicio: asDateString(remoteUser.dataInicio),
        streak: 0,
      },
      checkins: normalizeItems(backup.checkins),
      journal: normalizeItems(backup.journal),
      recaidas: normalizeItems(backup.recaidas),
      licoes: normalizeLicoes(backup.licoes),
      licoesStreak: numberOr(backup.licoesStreak, 0),
      setupComplete: Boolean(backup.setupComplete ?? row.onboarding_done),
      blockedSites: normalizeStringArray(backup.blockedSites),
      blockerActive: backup.blockerActive === true,
      blockedAttempts: normalizeItems(backup.blockedAttempts) as RuntimeState['blockedAttempts'],
    },
    remoteTriggers,
  )

  const dataInicio = asDateString(remoteUser.dataInicio)
  const diasObjetivo = positiveNumber(
    remoteUser.diasObjetivo,
    remoteOnboarding.goal_days || row.goal_days || 10,
  )

  return {
    screen: typeof backup.screen === 'string' ? backup.screen : 'dashboard',
    user: {
      nome: asNonEmptyString(remoteUser.nome) || remoteOnboarding.name || '',
      avatar: numberOr(remoteUser.avatar, 1),
      diasObjetivo,
      motivos: mergeStrings(
        normalizeStringArray(remoteUser.motivos),
        remoteOnboarding.motivations,
        normalizeStringArray(row.motivations),
      ),
      dataInicio,
      streak: getCurrentStreakFromStartDate(dataInicio),
    },
    checkins: normalizeItems(backup.checkins),
    journal: normalizeItems(backup.journal),
    recaidas: normalizeItems(backup.recaidas),
    licoes: normalizeLicoes(backup.licoes),
    licoesStreak: numberOr(backup.licoesStreak, 0),
    setupComplete: Boolean(backup.setupComplete ?? remoteOnboarding.onboarding_done ?? row.onboarding_done),
    blockedSites: normalizeStringArray(backup.blockedSites),
    blockerActive: backup.blockerActive === true,
    blockedAttempts: normalizeItems(backup.blockedAttempts) as RuntimeState['blockedAttempts'],
  }
}

function mergeRuntimeState(
  local: RuntimeState,
  remote: RuntimeState,
  localRaw: StoredRuntimeState,
  remoteRaw: StoredRuntimeState,
  onboarding: LocalOnboardingData,
  remotePreferred: boolean,
): RuntimeState {
  const preferredUser = remotePreferred ? remote.user : local.user
  const secondaryUser = remotePreferred ? local.user : remote.user
  const preferredRaw = remotePreferred ? remoteRaw : localRaw
  const fallbackRaw = remotePreferred ? localRaw : remoteRaw

  return {
    ...fallbackRaw,
    ...preferredRaw,
    ...local,
    ...remote,
    screen: local.screen || remote.screen || 'dashboard',
    user: {
      ...getRecord(fallbackRaw.user),
      ...getRecord(preferredRaw.user),
      ...preferredUser,
      nome: preferredUser.nome || secondaryUser.nome || onboarding.name || '',
      avatar: numberOr(preferredUser.avatar, secondaryUser.avatar || 1),
      diasObjetivo: positiveNumber(
        preferredUser.diasObjetivo,
        secondaryUser.diasObjetivo || onboarding.goal_days || 10,
      ),
      motivos: mergeStrings(preferredUser.motivos, secondaryUser.motivos, onboarding.motivations),
      dataInicio: pickStartDate(preferredUser.dataInicio, secondaryUser.dataInicio),
      streak: 0,
    },
    checkins: mergeByIdentity(local.checkins as Item[], remote.checkins as Item[]),
    journal: mergeByIdentity(local.journal as Item[], remote.journal as Item[]),
    recaidas: mergeByIdentity(local.recaidas as Item[], remote.recaidas as Item[]),
    licoes: mergeLicoes(local.licoes, remote.licoes),
    licoesStreak: Math.max(local.licoesStreak ?? 0, remote.licoesStreak ?? 0),
    blockedSites: mergeStrings(local.blockedSites, remote.blockedSites),
    blockerActive: local.blockerActive || remote.blockerActive,
    blockedAttempts: mergeByIdentity(
      (local.blockedAttempts ?? []) as Item[],
      (remote.blockedAttempts ?? []) as Item[],
    ) as RuntimeState['blockedAttempts'],
    setupComplete: local.setupComplete || remote.setupComplete || onboarding.onboarding_done,
  }
}

function buildHydratedRemoteState(
  row: ProfileBackupRow,
  normalizedState: RuntimeState,
): StoredRuntimeState {
  const backup = isRecord(row.backup_state) ? row.backup_state : {}
  const onboarding = backup.onboarding
  return {
    ...backup,
    ...normalizedState,
    user: {
      ...getRecord(backup.user),
      ...normalizedState.user,
    },
    onboarding: isRecord(onboarding) ? onboarding : undefined,
  }
}

function restoreRemoteState(
  remoteRaw: StoredRuntimeState,
  onboarding: LocalOnboardingData,
): RuntimeState {
  const fallbackState = loadRuntimeState()
  const restoredState = {
    ...remoteRaw,
    ...fallbackState,
    ...remoteRaw,
    user: {
      ...fallbackState.user,
      ...getRecord(remoteRaw.user),
      nome: asNonEmptyString(getRecord(remoteRaw.user).nome) || onboarding.name || fallbackState.user.nome,
      diasObjetivo: positiveNumber(
        getRecord(remoteRaw.user).diasObjetivo,
        onboarding.goal_days || fallbackState.user.diasObjetivo,
      ),
      motivos: mergeStrings(
        normalizeStringArray(getRecord(remoteRaw.user).motivos),
        onboarding.motivations,
      ),
      dataInicio: pickStartDate(
        asDateString(getRecord(remoteRaw.user).dataInicio),
        fallbackState.user.dataInicio,
      ),
      streak: 0,
    },
    screen: typeof remoteRaw.screen === 'string' ? remoteRaw.screen : (fallbackState.screen || 'dashboard'),
    checkins: Array.isArray(remoteRaw.checkins) ? remoteRaw.checkins : [],
    journal: Array.isArray(remoteRaw.journal) ? remoteRaw.journal : [],
    recaidas: Array.isArray(remoteRaw.recaidas) ? remoteRaw.recaidas : [],
    licoes: normalizeLicoes(remoteRaw.licoes),
    licoesStreak: numberOr(remoteRaw.licoesStreak, 0),
    setupComplete: Boolean(remoteRaw.setupComplete ?? onboarding.onboarding_done ?? fallbackState.setupComplete),
    blockedSites: normalizeStringArray(remoteRaw.blockedSites),
    blockerActive: remoteRaw.blockerActive === true,
    blockedAttempts: normalizeItems(remoteRaw.blockedAttempts) as RuntimeState['blockedAttempts'],
  }

  return restoredState as RuntimeState
}

function mergeOnboardingData(
  local: LocalOnboardingData,
  remote: LocalOnboardingData,
  remotePreferred: boolean,
): LocalOnboardingData {
  const primary = remotePreferred ? remote : local
  const fallback = remotePreferred ? local : remote

  return {
    onboarding_done: local.onboarding_done || remote.onboarding_done,
    name: primary.name || fallback.name || '',
    goal_days: positiveNumber(primary.goal_days, fallback.goal_days || 10),
    motivations: mergeStrings(local.motivations, remote.motivations),
    triggers: mergeTriggers(local.triggers, remote.triggers),
  }
}

async function loadRemoteTriggers(userId: string): Promise<Trigger[]> {
  try {
    const { data, error } = await supabase
      .from('triggers')
      .select('label, emoji')
      .eq('user_id', userId)

    if (error || !Array.isArray(data)) return []
    return normalizeTriggers(
      (data as Trigger[]).filter(trigger => !String(trigger?.label || '').startsWith('__device_lock__::')),
    )
  } catch {
    return []
  }
}

function updateLastBackupTimestamp(lastBackupAt: string | null) {
  const account = getAccountInfo()
  if (!account || !lastBackupAt) return
  saveAccountInfo({ ...account, lastBackupAt })
}

function isLocalStateEmpty(local: RuntimeState, localData: LocalOnboardingData) {
  return !local.setupComplete &&
    !localData.onboarding_done &&
    !local.user.nome &&
    local.user.motivos.length === 0 &&
    localData.triggers.length === 0 &&
    (local.checkins?.length ?? 0) === 0 &&
    (local.journal?.length ?? 0) === 0 &&
    (local.recaidas?.length ?? 0) === 0
}

function hasRemoteData(remote: RuntimeState) {
  return remote.setupComplete ||
    !!remote.user.nome ||
    remote.user.motivos.length > 0 ||
    remote.checkins.length > 0 ||
    remote.journal.length > 0 ||
    remote.recaidas.length > 0 ||
    (remote.blockedAttempts?.length ?? 0) > 0
}

interface Item {
  data?: string
  id?: string | number
}

function mergeByIdentity(local: Item[], remote: Item[]): Item[] {
  const seen = new Set<string>()
  const result: Item[] = []

  for (const item of [...local, ...remote]) {
    const key = getItemKey(item)
    if (seen.has(key)) continue
    seen.add(key)
    result.push(item)
  }

  return result.sort((a, b) =>
    new Date(a?.data ?? 0).getTime() - new Date(b?.data ?? 0).getTime(),
  )
}

function getItemKey(item: Item) {
  if (item?.id !== undefined && item?.id !== null) return String(item.id)
  if (item?.data) return String(item.data)
  return JSON.stringify(item)
}

function mergeStrings(...lists: Array<string[] | null | undefined>): string[] {
  return [...new Set(lists.flatMap(list => normalizeStringArray(list)))]
}

function mergeTriggers(...lists: Array<Trigger[] | null | undefined>): Trigger[] {
  const byKey = new Map<string, Trigger>()

  for (const trigger of lists.flatMap(list => normalizeTriggers(list))) {
    const key = `${trigger.label}::${trigger.emoji}`
    if (!byKey.has(key)) byKey.set(key, trigger)
  }

  return [...byKey.values()]
}

function mergeLicoes(
  local: RuntimeState['licoes'],
  remote: RuntimeState['licoes'],
): RuntimeState['licoes'] {
  const result = { ...DEFAULT_LICOES, ...local }

  for (const key of Object.keys({ ...DEFAULT_LICOES, ...remote })) {
    const localEntry = local?.[key]
    const remoteEntry = remote?.[key]

    result[key] = {
      concluida: Boolean(localEntry?.concluida || remoteEntry?.concluida),
      dataConclusao: localEntry?.dataConclusao ?? remoteEntry?.dataConclusao ?? null,
    }
  }

  return result
}

function normalizeLicoes(input: unknown): RuntimeState['licoes'] {
  if (!input || typeof input !== 'object') return { ...DEFAULT_LICOES }
  return mergeLicoes(DEFAULT_LICOES, input as RuntimeState['licoes'])
}

function normalizeItems(input: unknown): Item[] {
  return Array.isArray(input) ? input : []
}

function normalizeStringArray(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  return input
    .map(value => typeof value === 'string' ? value.trim() : '')
    .filter(Boolean)
}

function normalizeTriggers(input: unknown): Trigger[] {
  if (!Array.isArray(input)) return []

  return input
    .map(value => {
      if (!value || typeof value !== 'object') return null
      const label = asNonEmptyString((value as Trigger).label)
      if (!label) return null
      return {
        label,
        emoji: asNonEmptyString((value as Trigger).emoji) || '⚠️',
      }
    })
    .filter((value): value is Trigger => value !== null)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function getRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {}
}

function asNonEmptyString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function asDateString(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : value
}

function positiveNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : fallback
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function pickStartDate(primary?: string | null, fallback?: string | null) {
  return asDateString(primary) ?? asDateString(fallback) ?? null
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message

  if (error && typeof error === 'object') {
    const candidate = error as Record<string, unknown>
    const parts = [
      typeof candidate.message === 'string' ? candidate.message : '',
      typeof candidate.details === 'string' ? candidate.details : '',
      typeof candidate.hint === 'string' ? candidate.hint : '',
      typeof candidate.code === 'string' ? `code: ${candidate.code}` : '',
    ].filter(Boolean)

    if (parts.length > 0) {
      const raw = parts.join(' | ')
      const normalized = raw.toLowerCase()

      if (normalized.includes('backup_state') || normalized.includes('last_backup_at')) {
        return 'O schema do Supabase ainda nao tem as colunas de backup (backup_state / last_backup_at) ou elas nao estao acessiveis.'
      }

      if (normalized.includes('permission denied') || normalized.includes('row-level security')) {
        return 'O Supabase bloqueou a sincronizacao por permissao/RLS. Verifique as policies da tabela profiles.'
      }

      return raw
    }
  }

  return 'Erro desconhecido'
}
