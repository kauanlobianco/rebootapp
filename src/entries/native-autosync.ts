import { supabase } from '@/lib/supabase'
import { claimDeviceAccess } from '@/lib/deviceAccess'
import { getSyncErrorCode } from '@/lib/syncBridge'
import {
  getAccountInfo,
  saveAccountInfo,
  uploadToSupabase,
} from '@/lib/syncService'

export interface NativeAutosyncResult {
  success: boolean
  userId?: string
  lastBackupAt?: string | null
  error?: string
  code?: string
}

declare global {
  interface Window {
    RebootNativeAutosync?: {
      upload: (reason?: string) => Promise<NativeAutosyncResult>
    }
  }
}

export async function performNativeAutosyncUpload(
  reason = 'state-change',
): Promise<NativeAutosyncResult> {
  try {
    console.log('[Reboot][backup] native direct upload started in current frame', {
      reason,
    })

    const {
      data: { user },
    } = await supabase.auth.getUser()

    console.log('[Reboot][sync] native direct auth.getUser resolved', {
      reason,
      hasUser: !!user,
    })

    if (!user) {
      return {
        success: false,
        error: 'Sessao nao encontrada.',
        code: 'missing-session',
      }
    }

    const access = await claimDeviceAccess(user.id, {
      source: 'sync-upload',
    })

    if (!access.allowed) {
      await supabase.auth.signOut({ scope: 'local' })
      const message =
        access.error || 'Esta conta nao pode ser usada neste dispositivo.'

      return {
        success: false,
        error: message,
        code: getSyncErrorCode(message),
      }
    }

    const currentAccount = getAccountInfo()
    saveAccountInfo({
      email: user.email ?? '',
      userId: user.id,
      lastBackupAt: currentAccount?.lastBackupAt ?? null,
    })

    console.log('[Reboot][sync] native direct reboot_account refreshed', {
      userId: user.id,
      lastBackupAt: currentAccount?.lastBackupAt ?? null,
    })

    const upload = await uploadToSupabase(user.id)
    if (!upload.success) {
      return {
        success: false,
        error: upload.error || 'Erro ao sincronizar',
        code: getSyncErrorCode(upload.error || 'Erro ao sincronizar'),
      }
    }

    const latestAccount = getAccountInfo()

    console.log('[Reboot][backup] native direct upload success', {
      userId: user.id,
      lastBackupAt: latestAccount?.lastBackupAt ?? null,
    })

    return {
      success: true,
      userId: user.id,
      lastBackupAt: latestAccount?.lastBackupAt ?? null,
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erro ao sincronizar'

    console.warn('[Reboot][backup] native direct upload failure', {
      reason,
      error: message,
    })

    return {
      success: false,
      error: message,
      code: getSyncErrorCode(message),
    }
  }
}

export function installNativeAutosyncBridge(target: Window = window) {
  target.RebootNativeAutosync = {
    upload: performNativeAutosyncUpload,
  }
}

installNativeAutosyncBridge()
