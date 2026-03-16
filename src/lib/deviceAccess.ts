import { Capacitor } from '@capacitor/core'
import { supabase } from './supabase'
import { getDeviceInfo } from './nativeInfo'

const INSTALL_ID_KEY = 'reboot_install_id'
const INSTALL_LABEL_KEY = 'reboot_install_label'
const DEVICE_LOCK_PREFIX = '__device_lock__::'
const DEVICE_LOCK_PARTS_SEPARATOR = '::'
const DEVICE_LOCK_LEASE_MS = 90 * 1000

export const DEVICE_LOCK_HEARTBEAT_MS = 30 * 1000

export const DEVICE_ACCESS_DENIED_MESSAGE =
  'Esta conta ja esta vinculada a outro dispositivo. Saia da conta no aparelho anterior para entrar aqui.'

interface DeviceLockPayload {
  installId: string
  label: string
  lockedAt: string
  expiresAt: string
}

type DeviceAccessErrorCode = 'device-conflict' | 'validation-error'

interface ClaimOptions {
  source?: string
}

interface DeviceAccessResult {
  allowed: boolean
  error?: string
  code?: DeviceAccessErrorCode
}

function canUseStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

function readLocalValue(key: string) {
  if (!canUseStorage()) return ''
  return window.localStorage.getItem(key) || ''
}

function writeLocalValue(key: string, value: string) {
  if (!canUseStorage()) return
  window.localStorage.setItem(key, value)
}

function randomId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }

  return `reboot-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function getPreservedDeviceIdentity() {
  return {
    installId: readLocalValue(INSTALL_ID_KEY),
    label: readLocalValue(INSTALL_LABEL_KEY),
  }
}

export function restorePreservedDeviceIdentity(snapshot: { installId?: string; label?: string } | null | undefined) {
  if (!snapshot?.installId) return
  writeLocalValue(INSTALL_ID_KEY, snapshot.installId)
  if (snapshot.label) writeLocalValue(INSTALL_LABEL_KEY, snapshot.label)
}

export async function getOrCreateInstallId() {
  const existing = readLocalValue(INSTALL_ID_KEY)
  if (existing) return existing

  const created = randomId()
  writeLocalValue(INSTALL_ID_KEY, created)
  return created
}

export async function getOrCreateDeviceLabel() {
  const existing = readLocalValue(INSTALL_LABEL_KEY)
  if (existing) return existing

  let label = Capacitor.isNativePlatform()
    ? `${Capacitor.getPlatform()} device`
    : 'Browser'

  try {
    const info = await getDeviceInfo()
    if (info?.deviceModel) {
      label = info.deviceModel.slice(0, 80)
    }
  } catch (error) {
    console.warn('[Reboot] getDeviceInfo falhou para device label:', error)
  }

  writeLocalValue(INSTALL_LABEL_KEY, label)
  return label
}

export async function getCurrentDeviceLock(): Promise<DeviceLockPayload> {
  const installId = await getOrCreateInstallId()
  const label = await getOrCreateDeviceLabel()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + DEVICE_LOCK_LEASE_MS)

  return {
    installId,
    label,
    lockedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  }
}

function logDeviceAccess(source: string, message: string, details?: Record<string, unknown>) {
  if (details) {
    console.log(`[Reboot][session] ${source} - ${message}`, details)
    return
  }

  console.log(`[Reboot][session] ${source} - ${message}`)
}

function summarizeLock(lock: DeviceLockPayload | null) {
  if (!lock) return null

  return {
    installId: lock.installId,
    expiresAt: lock.expiresAt,
    active: hasActiveSession(lock),
  }
}

function parseDeviceLockRow(row: { label?: string | null; emoji?: string | null } | null | undefined) {
  const rawLabel = typeof row?.label === 'string' ? row.label : ''
  const parts = parseDeviceLockLabel(rawLabel)
  if (!parts) return null

  const { installId, expiresAtRaw } = parts
  const expiresAtMs = Date.parse(expiresAtRaw)
  const hasValidExpiry = Number.isFinite(expiresAtMs)
  const expiresAt = hasValidExpiry
    ? new Date(expiresAtMs).toISOString()
    : new Date(0).toISOString()

  return {
    installId,
    label: typeof row?.emoji === 'string' && row.emoji.trim() ? row.emoji.trim() : 'Este dispositivo',
    lockedAt: new Date().toISOString(),
    expiresAt,
  } satisfies DeviceLockPayload
}

function parseDeviceLockLabel(rawLabel: string) {
  if (!rawLabel.startsWith(DEVICE_LOCK_PREFIX)) return null

  const parts = rawLabel.slice(DEVICE_LOCK_PREFIX.length).trim().split(DEVICE_LOCK_PARTS_SEPARATOR)
  const installId = parts[0]?.trim()
  if (!installId) return null

  return {
    installId,
    expiresAtRaw: parts[1]?.trim() || '',
  }
}

function buildDeviceLockLabel(lock: DeviceLockPayload) {
  return `${DEVICE_LOCK_PREFIX}${lock.installId}${DEVICE_LOCK_PARTS_SEPARATOR}${lock.expiresAt}`
}

async function readRemoteDeviceLock(userId: string) {
  const { data, error } = await supabase
    .from('triggers')
    .select('label, emoji')
    .eq('user_id', userId)

  if (error) throw error
  const rows = Array.isArray(data) ? data : []
  return rows
    .map(row => parseDeviceLockRow(row as { label?: string | null; emoji?: string | null }))
    .filter((value): value is DeviceLockPayload => value !== null)
    .sort((left, right) => Date.parse(right.expiresAt) - Date.parse(left.expiresAt))[0] ?? null
}

async function clearRemoteDeviceLock(userId: string) {
  const { error } = await supabase
    .from('triggers')
    .delete()
    .eq('user_id', userId)
    .like('label', `${DEVICE_LOCK_PREFIX}%`)

  if (error) throw error
}

async function writeRemoteDeviceLock(userId: string, lock: DeviceLockPayload) {
  await clearRemoteDeviceLock(userId)

  const { error } = await supabase
    .from('triggers')
    .insert({
      user_id: userId,
      label: buildDeviceLockLabel(lock),
      emoji: lock.label.slice(0, 120),
    })

  if (error) throw error
}

function hasActiveSession(lock: DeviceLockPayload | null) {
  if (!lock) return false
  return Date.parse(lock.expiresAt) > Date.now()
}

export async function claimDeviceAccess(
  userId: string,
  options: ClaimOptions = {},
): Promise<DeviceAccessResult> {
  const source = options.source || 'unknown'

  try {
    const currentLock = await getCurrentDeviceLock()
    const remoteLock = await readRemoteDeviceLock(userId)

    if (source !== 'heartbeat') {
      logDeviceAccess(source, 'current device_id resolved', summarizeLock(currentLock) ?? undefined)
      logDeviceAccess(
        source,
        remoteLock ? 'stored device_id found' : 'no stored device_id found',
        summarizeLock(remoteLock) ?? undefined,
      )
    }

    if (
      remoteLock &&
      remoteLock.installId !== currentLock.installId &&
      hasActiveSession(remoteLock)
    ) {
      logDeviceAccess(source, 'active session found in another device', {
        currentDeviceId: currentLock.installId,
        storedDeviceId: remoteLock.installId,
      })
      return {
        allowed: false,
        error: DEVICE_ACCESS_DENIED_MESSAGE,
        code: 'device-conflict',
      }
    }

    await writeRemoteDeviceLock(userId, currentLock)
    const confirmedLock = await readRemoteDeviceLock(userId)

    if (
      confirmedLock &&
      confirmedLock.installId !== currentLock.installId &&
      hasActiveSession(confirmedLock)
    ) {
      logDeviceAccess(source, 'device lock lost after write confirmation', {
        currentDeviceId: currentLock.installId,
        storedDeviceId: confirmedLock.installId,
      })
      return {
        allowed: false,
        error: DEVICE_ACCESS_DENIED_MESSAGE,
        code: 'device-conflict',
      }
    }

    if (source !== 'heartbeat') {
      logDeviceAccess(source, 'login/session allowed', {
        currentDeviceId: currentLock.installId,
      })
    }

    return { allowed: true }
  } catch (error) {
    console.warn('[Reboot] claimDeviceAccess falhou:', error)
    return {
      allowed: false,
      error: 'Nao foi possivel validar este dispositivo agora.',
      code: 'validation-error',
    }
  }
}

export async function releaseDeviceAccess(userId: string, options: ClaimOptions = {}) {
  const source = options.source || 'logout'

  try {
    logDeviceAccess(source, 'logout started')
    await clearRemoteDeviceLock(userId)
    logDeviceAccess(source, 'remote session cleared')
  } catch (error) {
    console.warn('[Reboot] releaseDeviceAccess falhou:', error)
  }
}
