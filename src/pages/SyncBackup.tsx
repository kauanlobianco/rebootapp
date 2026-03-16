import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { uploadToSupabase, downloadFromSupabase, getAccountInfo, saveAccountInfo } from '@/lib/syncService'
import { loadRuntimeState, saveRuntimeState } from '@/lib/runtimeState'
import AppShell from '@/components/AppShell'
import { claimDeviceAccess } from '@/lib/deviceAccess'
import { LOGOUT_IN_PROGRESS_KEY } from '@/lib/logoutFlow'
import { startAccountLinkGraceWindow } from '@/lib/accountLinkState'
import {
  buildSyncParentMessage,
  getSyncClaimSource,
  getSyncErrorCode,
  parseSyncSearchParams,
} from '@/lib/syncBridge'

type Status = 'syncing' | 'success' | 'error'
const NATIVE_DIRECT_SYNC_STATUS_KEY = 'reboot_native_sync_status'
const BACKUP_DIRTY_STORAGE_KEY = 'reboot_backup_dirty'

function notifyParent(payload: Record<string, unknown>) {
  if (typeof window === 'undefined' || window.parent === window) return

  try {
    // Hidden iframes in pos-compra.html rely on this postMessage contract.
    window.parent.postMessage(
      buildSyncParentMessage(payload),
      window.location.origin,
    )
  } catch (error) {
    console.warn('[Reboot] notifyParent falhou:', error)
  }
}

function isLogoutInProgress() {
  if (typeof window === 'undefined') return false

  try {
    return window.localStorage.getItem(LOGOUT_IN_PROGRESS_KEY) === '1'
  } catch {
    return false
  }
}

export default function SyncBackup() {
  const [searchParams] = useSearchParams()
  const { background, mode, uploadOnly, leaseOnly } = parseSyncSearchParams(searchParams)
  const nativeAutosync = searchParams.get('nativeAutosync') === '1'
  const returnTo = searchParams.get('returnTo') || '/pos-compra.html'
  const [status, setStatus] = useState<Status>('syncing')
  const [streak, setStreak] = useState(0)
  const [restored, setRestored] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    function normalizePostAuthLandingScreen() {
      if (background || nativeAutosync || leaseOnly) return

      try {
        const runtimeState = loadRuntimeState()
        saveRuntimeState({
          ...runtimeState,
          screen: 'dashboard',
        })
        console.log('[Reboot][sync] post-auth landing normalized to dashboard')
      } catch (error) {
        console.warn('[Reboot][sync] failed to normalize post-auth landing', error)
      }
    }

    function persistNativeAutosyncStatus(payload: Record<string, unknown>) {
      if (typeof window === 'undefined' || !nativeAutosync) return

      try {
        window.sessionStorage.setItem(
          NATIVE_DIRECT_SYNC_STATUS_KEY,
          JSON.stringify(payload),
        )
      } catch (error) {
        console.warn('[Reboot][backup] failed to persist native direct upload status', error)
      }
    }

    function finishNativeAutosync(
      nextStatus: 'success' | 'error',
      payload: Record<string, unknown>,
    ) {
      if (!nativeAutosync || typeof window === 'undefined') return false

      persistNativeAutosyncStatus({
        status: nextStatus,
        ...payload,
      })
      window.location.replace(returnTo)
      return true
    }

    async function run() {
      try {
        console.log('[Reboot][sync] route entered', {
          background,
          mode: mode || 'full',
          uploadOnly,
          leaseOnly,
          nativeAutosync,
          returnTo,
          native: typeof window !== 'undefined' && 'Capacitor' in window,
          uiMode: background || nativeAutosync ? 'silent-auto' : 'foreground-manual',
        })
        if (background && isLogoutInProgress()) {
          console.log('[Reboot][sync] background sync cancelled: logout in progress', { mode: mode || 'full' })
          notifyParent({ status: 'cancelled', mode })
          setStatus('success')
          return
        }

        console.log('[Reboot][sync] sync started', { background, mode: mode || 'full' })
        const { data: { user } } = await supabase.auth.getUser()
        console.log('[Reboot][sync] auth.getUser resolved', {
          background,
          mode: mode || 'full',
          hasUser: !!user,
        })

        if (!user) {
          if (background) {
            console.warn('[Reboot][sync] background sync aborted: missing session', { mode: mode || 'full' })
            notifyParent({ status: 'error', error: 'Sessao nao encontrada.', code: 'missing-session', mode })
            setStatus('error')
            setErrorMsg('Sessao nao encontrada.')
            return
          }

          if (finishNativeAutosync('error', {
            error: 'Sessao nao encontrada.',
            code: 'missing-session',
          })) {
            return
          }

          window.location.href = '/pos-compra.html'
          return
        }

        const access = await claimDeviceAccess(user.id, {
          source: getSyncClaimSource(mode),
        })
        if (!access.allowed) {
          // Drop the local auth session so the HTML host can recover from the
          // same device-conflict state the server just reported.
          await supabase.auth.signOut({ scope: 'local' })
          throw new Error(access.error || 'Esta conta nao pode ser usada neste dispositivo.')
        }

        const currentAccount = getAccountInfo()
        const isFirstLink = !currentAccount?.userId
        if (isFirstLink) {
          console.log('[Reboot][account] first link started', {
            userId: user.id,
            mode: mode || 'full',
          })
        }
        saveAccountInfo({
          email: user.email ?? '',
          userId: user.id,
          lastBackupAt: currentAccount?.lastBackupAt ?? null,
        })
        console.log('[Reboot][sync] reboot_account refreshed', {
          userId: user.id,
          lastBackupAt: currentAccount?.lastBackupAt ?? null,
        })

        if (leaseOnly) {
          console.log('[Reboot][sync] lease-only sync succeeded', { background, mode: mode || 'lease-only' })
          setStatus('success')
          if (background) {
            notifyParent({
              status: 'success',
              mode,
            })
          }
          return
        }

        let merged = false

        if (!uploadOnly) {
          console.log('[Reboot][sync] download phase started', { userId: user.id, mode: mode || 'full' })
          const dl = await downloadFromSupabase(user.id)
          if (!dl.success) throw new Error(dl.error)
          merged = dl.merged ?? false
          console.log('[Reboot][sync] download phase completed', { userId: user.id, merged })
        }

        console.log('[Reboot][sync] upload phase started', { userId: user.id, mode: mode || 'full' })
        const ul = await uploadToSupabase(user.id)
        if (!ul.success) throw new Error(ul.error)
        console.log('[Reboot][sync] upload phase completed', { userId: user.id })

        if (isFirstLink) {
          startAccountLinkGraceWindow(user.id, 'first-link-sync-success')
        }

        const latestAccount = getAccountInfo()
        const lastBackupAt = latestAccount?.lastBackupAt ?? null

        if (nativeAutosync) {
          try {
            window.localStorage.removeItem(BACKUP_DIRTY_STORAGE_KEY)
          } catch (error) {
            console.warn('[Reboot][backup] failed to clear pending native backup marker', error)
          }

          console.log('[Reboot][backup] native direct upload completed in main frame', {
            userId: user.id,
            lastBackupAt,
            returnTo,
          })
          if (finishNativeAutosync('success', { lastBackupAt })) {
            return
          }
        }

        normalizePostAuthLandingScreen()

        const finalState = loadRuntimeState()
        const finalStreak = finalState.user?.streak ?? 0

        setStreak(finalStreak)
        setRestored(merged)
        setStatus('success')
        console.log('[Reboot][sync] sync completed', {
          background,
          mode: mode || 'full',
          streak: finalStreak,
          restored: merged,
        })

        if (background) {
          notifyParent({
            status: 'success',
            restored: merged,
            streak: finalStreak,
            uploadOnly,
            mode,
          })
        }
      } catch (e: unknown) {
        console.error('[Reboot] SyncBackup falhou:', e)
        const message = e instanceof Error ? e.message : 'Erro ao sincronizar'
        setErrorMsg(message)
        setStatus('error')

        if (finishNativeAutosync('error', {
          error: message,
          code: getSyncErrorCode(message),
        })) {
          return
        }

        if (background) {
          notifyParent({
            status: 'error',
            error: message,
            uploadOnly,
            mode,
            code: getSyncErrorCode(message),
          })
        }
      }
    }

    run()
  }, [background, leaseOnly, mode, nativeAutosync, returnTo, uploadOnly])

  function goToApp() {
    window.location.href = '/pos-compra.html'
  }

  if (background || nativeAutosync) {
    return <div style={{ display: 'none' }} aria-hidden="true" />
  }

  return (
    <AppShell centered>
      <div style={s.container}>
        {status === 'syncing' && (
          <>
            <div style={s.spinner} />
            <h2 style={s.title}>
              {uploadOnly ? 'Salvando seu backup...' : 'Sincronizando seus dados...'}
            </h2>
            <p style={s.subtitle}>
              {uploadOnly ? 'Atualizando sua nuvem em segundo plano.' : 'Buscando seu progresso na nuvem.'}
            </p>
          </>
        )}

        {status === 'success' && (
          <>
            <div style={s.ring}>
              <span style={s.ringIcon}>OK</span>
            </div>
            <h2 style={s.title}>
              {restored ? 'Progresso restaurado!' : 'Tudo sincronizado!'}
            </h2>
            <p style={s.subtitle}>
              {streak > 0
                ? `${streak} ${streak === 1 ? 'dia limpo' : 'dias limpos'} - seu progresso esta seguro.`
                : 'Sua conta esta vinculada. Os dados serao salvos automaticamente.'}
            </p>
            {restored && (
              <div style={s.restoredBadge}>
                Dados restaurados da nuvem
              </div>
            )}
            <button style={s.btn} onClick={goToApp}>Continuar para o app</button>
          </>
        )}

        {status === 'error' && (
          <>
            <div style={{ ...s.ring, borderColor: 'rgba(248,113,113,0.4)', background: 'rgba(248,113,113,0.08)' }}>
              <span style={{ ...s.ringIcon, color: '#F87171' }}>!</span>
            </div>
            <h2 style={s.title}>Nao foi possivel sincronizar</h2>
            <p style={{ ...s.subtitle, color: '#F87171' }}>{errorMsg}</p>
            <button style={s.btn} onClick={goToApp}>Continuar sem sincronizar</button>
          </>
        )}
      </div>
    </AppShell>
  )
}

const s: Record<string, React.CSSProperties> = {
  container: {
    width: '100%',
    padding: '40px 24px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '16px',
    animation: 'fadeSlideUp 0.5s cubic-bezier(0.16,1,0.3,1) forwards',
  },
  spinner: {
    width: '52px',
    height: '52px',
    borderRadius: '50%',
    border: '3px solid rgba(61,139,255,0.2)',
    borderTopColor: '#3D8BFF',
    animation: 'spin 0.8s linear infinite',
    marginBottom: '8px',
  },
  ring: {
    width: '72px',
    height: '72px',
    borderRadius: '50%',
    border: '2px solid rgba(61,139,255,0.4)',
    background: 'rgba(61,139,255,0.08)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '8px',
  },
  ringIcon: {
    fontSize: '24px',
    color: '#3D8BFF',
    fontWeight: 700,
  },
  title: {
    fontFamily: "'Syne', sans-serif",
    fontWeight: 800,
    fontSize: '22px',
    color: '#FFFFFF',
    letterSpacing: '-0.5px',
    margin: 0,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: '15px',
    color: '#7A8BB5',
    textAlign: 'center',
    margin: 0,
    lineHeight: 1.5,
  },
  restoredBadge: {
    fontSize: '13px',
    color: '#00D4FF',
    backgroundColor: 'rgba(0,212,255,0.08)',
    border: '1px solid rgba(0,212,255,0.2)',
    borderRadius: '9999px',
    padding: '8px 16px',
    fontWeight: 600,
  },
  btn: {
    marginTop: '8px',
    width: '100%',
    padding: '18px 24px',
    borderRadius: '9999px',
    border: 'none',
    background: 'linear-gradient(135deg, #3D8BFF 0%, #8A2BE2 100%)',
    color: '#FFFFFF',
    fontFamily: "'DM Sans', sans-serif",
    fontWeight: 700,
    fontSize: '16px',
    cursor: 'pointer',
    boxShadow: '0 8px 25px rgba(138,43,226,0.4)',
  },
}
