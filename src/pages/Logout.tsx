import { useEffect } from 'react'
import { Preferences } from '@capacitor/preferences'
import { supabase } from '@/lib/supabase'
import { clearAccountInfo, getAccountInfo } from '@/lib/accountStorage'
import { getPreservedDeviceIdentity, releaseDeviceAccess, restorePreservedDeviceIdentity } from '@/lib/deviceAccess'
import {
  clearSupabaseStorage,
  finalizeLogoutCleanup,
  LOGOUT_REDIRECT_PATH,
  releaseDeviceAccessWithRetries,
  waitForAuthenticatedUserId,
  waitForSignedOutEvent,
  withTimeout,
} from '@/lib/logoutFlow'

export default function Logout() {
  useEffect(() => {
    async function run() {
      console.log('[Reboot][logout] route entered')
      // Preserve install identity before clearing storage so the same device
      // can claim access again after the account session is removed.
      const deviceIdentity = getPreservedDeviceIdentity()
      const account = getAccountInfo()
      console.log('[Reboot][logout] cleanup started')
      let userId = await withTimeout(
        'waitForAuthenticatedUserId',
        waitForAuthenticatedUserId(supabase),
        3000,
      ).catch((error) => {
        console.warn('[Reboot][logout] waitForAuthenticatedUserId timed out', error)
        return ''
      })

      if (!userId) {
        userId = account?.userId ?? ''
      }

      if (userId) {
        try {
          await withTimeout(
            'releaseDeviceAccessWithRetries',
            releaseDeviceAccessWithRetries(
              userId,
              (currentUserId, source) => releaseDeviceAccess(currentUserId, { source }),
            ),
            9000,
          )
        } catch (error) {
          console.warn('[Reboot][logout] releaseDeviceAccess failed or timed out', error)
        }
      }

      try {
        console.log('[Reboot][logout] signOut started')
        const signedOutEvent = waitForSignedOutEvent(supabase)
        await withTimeout('supabase.auth.signOut(global)', supabase.auth.signOut({ scope: 'global' }), 3500)
        await withTimeout('waitForSignedOutEvent', signedOutEvent, 2500)
        await withTimeout('supabase.auth.signOut(local)', supabase.auth.signOut({ scope: 'local' }), 2500)
        console.log('[Reboot][logout] signOut finished')
        console.log('[Reboot][logout] supabase session cleared')
      } catch (error) {
        console.warn('[Reboot][logout] signOut failed or timed out:', error)
      }

      console.log('[Reboot][logout] clearing Supabase storage mirrors')
      clearSupabaseStorage(window.localStorage)
      clearSupabaseStorage(window.sessionStorage)

      // Logout is intentionally aggressive: clear local/session storage and
      // Capacitor Preferences, then restore only the preserved install identity.
      try {
        await withTimeout(
          'finalizeLogoutCleanup',
          finalizeLogoutCleanup({
            preferences: Preferences,
            deviceIdentity,
            restoreDeviceIdentity: restorePreservedDeviceIdentity,
            clearAccountInfo,
          }),
          5000,
        )
      } catch (error) {
        console.warn('[Reboot][logout] finalizeLogoutCleanup failed or timed out', error)
      }

      console.log('[Reboot][logout] local session cleared')
      console.log(`[Reboot][logout] redirecting to ${LOGOUT_REDIRECT_PATH}`)
      window.location.replace(LOGOUT_REDIRECT_PATH)
      console.log('[Reboot][logout] logout completed')
    }

    run()
  }, [])

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#020617',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'column',
      gap: '16px',
      color: '#7A8BB5',
      fontFamily: "'DM Sans', sans-serif",
    }}>
      <div style={{
        width: '36px',
        height: '36px',
        borderRadius: '50%',
        border: '3px solid rgba(61,139,255,0.2)',
        borderTopColor: '#3D8BFF',
        animation: 'spin 0.8s linear infinite',
      }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      Saindo da conta...
    </div>
  )
}
