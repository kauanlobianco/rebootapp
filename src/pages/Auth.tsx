import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import AppShell from '@/components/AppShell'
import { claimDeviceAccess } from '@/lib/deviceAccess'

type Tab = 'login' | 'signup'

export default function Auth() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const loginOnly = searchParams.get('loginOnly') === '1'
  const signupOnly = searchParams.get('signupOnly') === '1'
  const forcedTab = loginOnly ? 'login' : (signupOnly ? 'signup' : null)
  const initialTab = forcedTab ?? ((searchParams.get('mode') as Tab) ?? 'signup')
  const [tab, setTab] = useState<Tab>(initialTab)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const authLocked = loginOnly || signupOnly

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    console.log('[Reboot][auth] login started')
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    setLoading(false)
    if (error) {
      setError(error.message === 'Invalid login credentials'
        ? 'E-mail ou senha incorretos.'
        : error.message)
    } else {
      console.log('[Reboot][auth] auth success')
      const userId = data.user?.id ?? data.session?.user?.id
      if (!userId) {
        setError('Nao foi possivel validar sua sessao.')
        await supabase.auth.signOut({ scope: 'local' })
        return
      }

      const access = await claimDeviceAccess(userId, { source: 'login' })
      if (!access.allowed) {
        setError(access.error || 'Esta conta nao pode ser usada neste dispositivo.')
        console.log('[Reboot][auth] login blocked')
        await supabase.auth.signOut({ scope: 'local' })
        return
      }

      console.log('[Reboot][auth] login allowed')
      navigate('/sync-backup')
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (password !== confirmPassword) { setError('As senhas nao coincidem.'); return }
    if (password.length < 6) { setError('A senha deve ter pelo menos 6 caracteres.'); return }
    setLoading(true)
    const { data, error } = await supabase.auth.signUp({ email, password })
    setLoading(false)
    if (error) {
      setError(error.message)
    } else if (data.session) {
      console.log('[Reboot][auth] signup auth success')
      const userId = data.user?.id ?? data.session.user.id
      const access = await claimDeviceAccess(userId, { source: 'signup' })
      if (!access.allowed) {
        setError(access.error || 'Esta conta nao pode ser usada neste dispositivo.')
        console.log('[Reboot][auth] signup blocked')
        await supabase.auth.signOut({ scope: 'local' })
        return
      }
      console.log('[Reboot][auth] signup allowed')
      navigate('/sync-backup')
    } else {
      setMessage('Conta criada! Confirme seu e-mail e depois entre para sincronizar seu backup.')
    }
  }

  async function handleForgotPassword() {
    if (!email) { setError('Digite seu e-mail acima para redefinir a senha.'); return }
    setError('')
    setLoading(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email)
    setLoading(false)
    if (error) setError(error.message)
    else setMessage('Link de redefinicao enviado para seu e-mail.')
  }

  function switchTab(nextTab: Tab) {
    setTab(nextTab)
    setError('')
    setMessage('')
  }

  const headline = loginOnly
    ? 'Entrar na sua conta'
    : signupOnly
      ? 'Criar conta para backup'
      : 'Proteja seu progresso'

  const leadText = loginOnly
    ? 'Use sua conta para restaurar seu backup na nuvem.'
    : signupOnly
      ? 'Crie uma conta nova para salvar os dados deste dispositivo na nuvem.\n'
      : 'Crie uma conta gratuita para salvar seus dados na nuvem.\n'

  const supportText = loginOnly
    ? 'Seus dados serao sincronizados depois do login.'
    : signupOnly
      ? 'Para restaurar um backup existente, use Entrar pela landing page.'
      : 'Seu app continua funcionando sem conta.'

  return (
    <AppShell centered>
      <div style={s.container}>
        {loginOnly && (
          <button style={s.backBtn} onClick={() => { window.location.href = '/pre-compra.html' }}>
            ← Voltar ao início
          </button>
        )}

        <div style={s.logoRow}>
          <span style={s.logoText}>Reboot<span style={{ color: '#00D4FF' }}>.</span></span>
        </div>

        <h1 style={s.headline}>{headline}</h1>
        <p style={s.tagline}>
          {leadText}
          <span style={{ color: '#7A8BB5' }}>{supportText}</span>
        </p>

        {!authLocked && (
          <div style={s.tabsWrapper}>
            <button
              style={{ ...s.tabBtn, ...(tab === 'signup' ? s.tabBtnActive : {}) }}
              onClick={() => switchTab('signup')}
            >
              Criar conta
            </button>
            <button
              style={{ ...s.tabBtn, ...(tab === 'login' ? s.tabBtnActive : {}) }}
              onClick={() => switchTab('login')}
            >
              Entrar
            </button>
          </div>
        )}

        <form onSubmit={tab === 'login' ? handleLogin : handleSignup} style={s.form}>
          <div style={s.fieldGroup}>
            <label style={s.label}>E-mail</label>
            <input
              type="email"
              required
              placeholder="seu@email.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              style={s.input}
              autoComplete="email"
            />
          </div>

          <div style={s.fieldGroup}>
            <label style={s.label}>Senha</label>
            <input
              type="password"
              required
              placeholder="********"
              value={password}
              onChange={e => setPassword(e.target.value)}
              style={s.input}
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
            />
          </div>

          {tab === 'signup' && (
            <div style={s.fieldGroup}>
              <label style={s.label}>Confirmar senha</label>
              <input
                type="password"
                required
                placeholder="********"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                style={s.input}
                autoComplete="new-password"
              />
            </div>
          )}

          {error && <p style={s.errorMsg}>{error}</p>}
          {message && <p style={s.successMsg}>{message}</p>}

          <button type="submit" disabled={loading} style={{ ...s.btnGradient, opacity: loading ? 0.75 : 1 }}>
            {loading ? 'Aguarde...' : tab === 'login' ? 'Entrar' : 'Criar conta'}
          </button>

          {tab === 'login' && (
            <button type="button" onClick={handleForgotPassword} style={s.forgotBtn}>
              Esqueceu a senha?
            </button>
          )}
        </form>

        {!loginOnly && (
          <button style={s.skipBtn} onClick={() => { window.location.href = '/pos-compra.html' }}>
            {signupOnly ? 'Voltar ao app' : 'Continuar sem conta'}
          </button>
        )}
      </div>
    </AppShell>
  )
}

const s: Record<string, React.CSSProperties> = {
  container: {
    width: '100%',
    padding: '40px 24px 32px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '0',
  },
  logoRow: { marginBottom: '24px' },
  backBtn: {
    alignSelf: 'flex-start',
    background: 'none',
    border: 'none',
    color: '#7A8BB5',
    fontFamily: "'DM Sans', sans-serif",
    fontSize: '14px',
    fontWeight: 600,
    cursor: 'pointer',
    marginBottom: '20px',
    padding: '0',
    textDecoration: 'underline',
    textUnderlineOffset: '4px',
  },
  logoText: {
    fontFamily: "'Syne', sans-serif",
    fontWeight: 800,
    fontSize: '28px',
    color: '#FFFFFF',
    letterSpacing: '-0.5px',
  },
  headline: {
    fontFamily: "'Syne', sans-serif",
    fontWeight: 800,
    fontSize: '26px',
    color: '#FFFFFF',
    letterSpacing: '-0.5px',
    margin: '0 0 8px',
    textAlign: 'center',
  },
  tagline: {
    fontSize: '14px',
    color: '#C8D3E8',
    marginBottom: '32px',
    textAlign: 'center',
    lineHeight: 1.6,
    whiteSpace: 'pre-line',
  },
  tabsWrapper: {
    display: 'flex',
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: '9999px',
    padding: '4px',
    marginBottom: '28px',
    gap: '4px',
  },
  tabBtn: {
    flex: 1,
    padding: '12px',
    borderRadius: '9999px',
    border: 'none',
    background: 'transparent',
    color: '#7A8BB5',
    fontFamily: "'DM Sans', sans-serif",
    fontWeight: 600,
    fontSize: '15px',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
  },
  tabBtnActive: {
    background: 'linear-gradient(135deg, #3D8BFF 0%, #8A2BE2 100%)',
    color: '#FFFFFF',
    boxShadow: '0 4px 15px rgba(138,43,226,0.4)',
  },
  form: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
  },
  fieldGroup: { display: 'flex', flexDirection: 'column', gap: '8px' },
  label: {
    fontSize: '13px',
    fontWeight: 600,
    color: '#7A8BB5',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.8px',
  },
  input: {
    width: '100%',
    padding: '16px 18px',
    backgroundColor: 'rgba(255,255,255,0.06)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: '16px',
    color: '#FFFFFF',
    fontFamily: "'DM Sans', sans-serif",
    fontSize: '16px',
    outline: 'none',
  },
  errorMsg: {
    fontSize: '14px',
    color: '#F87171',
    textAlign: 'center' as const,
    padding: '12px 16px',
    backgroundColor: 'rgba(248,113,113,0.1)',
    borderRadius: '12px',
    border: '1px solid rgba(248,113,113,0.2)',
    margin: 0,
  },
  successMsg: {
    fontSize: '14px',
    color: '#34D399',
    textAlign: 'center' as const,
    padding: '12px 16px',
    backgroundColor: 'rgba(52,211,153,0.1)',
    borderRadius: '12px',
    border: '1px solid rgba(52,211,153,0.2)',
    margin: 0,
  },
  btnGradient: {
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
  forgotBtn: {
    background: 'none',
    border: 'none',
    color: '#7A8BB5',
    fontFamily: "'DM Sans', sans-serif",
    fontSize: '14px',
    cursor: 'pointer',
    textAlign: 'center' as const,
    textDecoration: 'underline',
    padding: '4px',
  },
  skipBtn: {
    marginTop: '24px',
    background: 'none',
    border: 'none',
    color: '#7A8BB5',
    fontFamily: "'DM Sans', sans-serif",
    fontSize: '13px',
    cursor: 'pointer',
    textDecoration: 'underline',
    padding: '4px',
  },
}
