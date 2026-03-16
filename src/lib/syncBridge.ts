import { DEVICE_ACCESS_DENIED_MESSAGE } from './deviceAccess'
import { ACCOUNT_KEY } from './accountStorage'
import { LOGOUT_IN_PROGRESS_KEY } from './logoutFlow'

export const SYNC_MESSAGE_TYPE = 'reboot-sync'
export const AUTO_SYNC_DONE_KEY = 'reboot_autosync_done'
export const SYNC_MODE_UPLOAD_ONLY = 'upload-only'
export const SYNC_MODE_LEASE_ONLY = 'lease-only'

export type SyncMode = '' | typeof SYNC_MODE_UPLOAD_ONLY | typeof SYNC_MODE_LEASE_ONLY
export type SyncErrorCode = 'missing-session' | 'device-conflict' | 'sync-error'

export function parseSyncSearchParams(searchParams: URLSearchParams) {
  const background = searchParams.get('background') === '1'
  const mode = normalizeSyncMode(searchParams.get('mode'))

  return {
    background,
    mode,
    uploadOnly: mode === SYNC_MODE_UPLOAD_ONLY,
    leaseOnly: mode === SYNC_MODE_LEASE_ONLY,
  }
}

export function normalizeSyncMode(value: string | null | undefined): SyncMode {
  if (value === SYNC_MODE_UPLOAD_ONLY || value === SYNC_MODE_LEASE_ONLY) {
    return value
  }

  return ''
}

export function getSyncClaimSource(mode: SyncMode) {
  if (mode === SYNC_MODE_LEASE_ONLY) return 'lease-only'
  if (mode === SYNC_MODE_UPLOAD_ONLY) return 'sync-upload'
  return 'sync'
}

export function buildSyncParentMessage(payload: Record<string, unknown>) {
  return {
    type: SYNC_MESSAGE_TYPE,
    ...payload,
  }
}

export function getSyncErrorCode(message: string): SyncErrorCode {
  return message === DEVICE_ACCESS_DENIED_MESSAGE
    ? 'device-conflict'
    : 'sync-error'
}

export function getSyncContractKeys() {
  return {
    accountKey: ACCOUNT_KEY,
    logoutInProgressKey: LOGOUT_IN_PROGRESS_KEY,
    autoSyncDoneKey: AUTO_SYNC_DONE_KEY,
    messageType: SYNC_MESSAGE_TYPE,
  }
}
