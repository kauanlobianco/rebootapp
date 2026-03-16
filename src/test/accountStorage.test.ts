import { beforeEach, describe, expect, it } from 'vitest'
import {
  ACCOUNT_KEY,
  clearAccountInfo,
  getAccountInfo,
  saveAccountInfo,
} from '@/lib/accountStorage'

describe('accountStorage', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('salva e carrega reboot_account', () => {
    saveAccountInfo({
      email: 'user@example.com',
      userId: 'user-1',
      lastBackupAt: '2025-06-15T12:00:00.000Z',
    })

    expect(localStorage.getItem(ACCOUNT_KEY)).not.toBeNull()
    expect(getAccountInfo()).toEqual({
      email: 'user@example.com',
      userId: 'user-1',
      lastBackupAt: '2025-06-15T12:00:00.000Z',
    })
  })

  it('limpa reboot_account', () => {
    saveAccountInfo({
      email: 'user@example.com',
      userId: 'user-1',
      lastBackupAt: null,
    })

    clearAccountInfo()

    expect(getAccountInfo()).toBeNull()
  })
})
