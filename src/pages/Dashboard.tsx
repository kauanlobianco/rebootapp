import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { initPurchases } from '@/lib/purchases'
import { loadBootRuntimeState } from '@/lib/runtimeBootstrap'

export default function Dashboard() {
  const [statusMsg, setStatusMsg] = useState('Carregando...')

  useEffect(() => {
    async function load() {
      try {
        const runtimeState = await loadBootRuntimeState()

        if (!runtimeState.setupComplete) {
          if (Capacitor.isNativePlatform()) {
            try {
              const { initPurchasesAnonymous } = await import('@/lib/purchases')
              await initPurchasesAnonymous()
            } catch (e) {
              console.warn('[Reboot] initPurchasesAnonymous falhou:', e)
            }
          }
          window.location.href = '/pre-compra.html'
          return
        }

        setStatusMsg('Preparando seu dashboard...')

        if (Capacitor.isNativePlatform()) {
          try {
            const { supabase } = await import('@/lib/supabase')
            const {
              data: { user },
            } = await supabase.auth.getUser()
            if (user) await initPurchases(user.id)
          } catch (e) {
            console.warn('[Reboot] initPurchases falhou:', e)
          }
        }
      } catch (e) {
        console.warn('[Reboot] Dashboard load falhou:', e)
      }

      // This route is only a bridge into pos-compra.html.
      // Other React flows may still populate compatibility payloads there.
      window.location.href = '/pos-compra.html'
    }

    load()
  }, [])

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#020617',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'column',
        gap: '16px',
        fontFamily: "'DM Sans', sans-serif",
        color: '#7A8BB5',
        fontSize: '15px',
      }}
    >
      <div
        style={{
          width: '36px',
          height: '36px',
          borderRadius: '50%',
          border: '3px solid rgba(61,139,255,0.2)',
          borderTopColor: '#3D8BFF',
          animation: 'spin 0.8s linear infinite',
        }}
      />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      {statusMsg}
    </div>
  )
}
