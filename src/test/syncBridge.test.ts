import { describe, expect, it } from 'vitest'
import {
  AUTO_SYNC_DONE_KEY,
  SYNC_MESSAGE_TYPE,
  SYNC_MODE_LEASE_ONLY,
  SYNC_MODE_UPLOAD_ONLY,
  buildSyncParentMessage,
  getSyncClaimSource,
  getSyncContractKeys,
  getSyncErrorCode,
  parseSyncSearchParams,
} from '@/lib/syncBridge'
import { DEVICE_ACCESS_DENIED_MESSAGE } from '@/lib/deviceAccess'
import { ACCOUNT_KEY } from '@/lib/accountStorage'
import { LOGOUT_IN_PROGRESS_KEY } from '@/lib/logoutFlow'

describe('syncBridge', () => {
  it('interpreta query params do sync em modo background upload-only', () => {
    const params = new URLSearchParams('background=1&mode=upload-only')
    const parsed = parseSyncSearchParams(params)

    expect(parsed.background).toBe(true)
    expect(parsed.mode).toBe(SYNC_MODE_UPLOAD_ONLY)
    expect(parsed.uploadOnly).toBe(true)
    expect(parsed.leaseOnly).toBe(false)
  })

  it('interpreta query params do sync em modo lease-only', () => {
    const params = new URLSearchParams('mode=lease-only')
    const parsed = parseSyncSearchParams(params)

    expect(parsed.background).toBe(false)
    expect(parsed.mode).toBe(SYNC_MODE_LEASE_ONLY)
    expect(parsed.uploadOnly).toBe(false)
    expect(parsed.leaseOnly).toBe(true)
  })

  it('monta payload de postMessage com o tipo esperado', () => {
    expect(buildSyncParentMessage({ status: 'success', mode: 'upload-only' })).toEqual({
      type: SYNC_MESSAGE_TYPE,
      status: 'success',
      mode: 'upload-only',
    })
  })

  it('deriva claim source e error code do contrato atual', () => {
    expect(getSyncClaimSource('')).toBe('sync')
    expect(getSyncClaimSource(SYNC_MODE_UPLOAD_ONLY)).toBe('sync-upload')
    expect(getSyncClaimSource(SYNC_MODE_LEASE_ONLY)).toBe('lease-only')
    expect(getSyncErrorCode(DEVICE_ACCESS_DENIED_MESSAGE)).toBe('device-conflict')
    expect(getSyncErrorCode('erro genérico')).toBe('sync-error')
  })

  it('expõe as chaves compartilhadas do contrato híbrido', () => {
    expect(getSyncContractKeys()).toEqual({
      accountKey: ACCOUNT_KEY,
      logoutInProgressKey: LOGOUT_IN_PROGRESS_KEY,
      autoSyncDoneKey: AUTO_SYNC_DONE_KEY,
      messageType: SYNC_MESSAGE_TYPE,
    })
  })
})
