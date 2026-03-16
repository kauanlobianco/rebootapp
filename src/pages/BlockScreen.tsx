import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { getCurrentStreakFromStartDate, loadRuntimeState } from '@/lib/runtimeState'
import AppShell from '@/components/AppShell'

const MOTIVATIONAL_PHRASES = [
  'Cada momento de resistência constrói quem você quer ser.',
  'Você não está fugindo de algo. Está correndo em direção a uma vida melhor.',
  'O desejo passa. O arrependimento fica. A força que você mostra agora, fica para sempre.',
  'Pense em por que você começou. Esse motivo ainda é real.',
  'Você já resistiu antes. Você consegue resistir agora.',
]

function BreathingModal({ onClose }: { onClose: () => void }) {
  const [phase, setPhase] = useState<'inspire' | 'segure' | 'expire'>('inspire')
  const [count, setCount] = useState(4)

  useEffect(() => {
    const interval = setInterval(() => {
      setCount(prev => {
        if (prev <= 1) {
          setPhase(p => {
            if (p === 'inspire') return 'segure'
            if (p === 'segure') return 'expire'
            return 'inspire'
          })
          return 4
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  const phaseConfig = {
    inspire: { label: 'Inspire', color: '#3D8BFF', instruction: 'Respire fundo pelo nariz' },
    segure:  { label: 'Segure',  color: '#8A2BE2', instruction: 'Mantenha o ar nos pulmões' },
    expire:  { label: 'Expire',  color: '#00D4FF', instruction: 'Solte lentamente pela boca' },
  }

  const cfg = phaseConfig[phase]

  return (
    <div style={s.modalOverlay}>
      <div style={s.modal}>
        <h2 style={s.modalTitle}>Respiração Box</h2>
        <p style={s.modalSubtitle}>4 segundos em cada fase. Repita 4 vezes.</p>

        <div style={{ ...s.breathCircle, borderColor: cfg.color, boxShadow: `0 0 40px ${cfg.color}44` }}>
          <span style={{ ...s.breathPhase, color: cfg.color }}>{cfg.label}</span>
          <span style={s.breathCount}>{count}</span>
        </div>

        <p style={s.breathInstruction}>{cfg.instruction}</p>

        <button style={s.btnClose} onClick={onClose}>Fechar</button>
      </div>
    </div>
  )
}

function MotivationsModal({ motivations, onClose }: { motivations: string[], onClose: () => void }) {
  return (
    <div style={s.modalOverlay}>
      <div style={s.modal}>
        <h2 style={s.modalTitle}>Por que você está aqui</h2>
        <p style={s.modalSubtitle}>Lembre-se do que você está construindo.</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '16px' }}>
          {motivations.length === 0 && (
            <p style={{ color: '#7A8BB5', textAlign: 'center', fontSize: '14px' }}>
              Nenhum motivo cadastrado ainda.
            </p>
          )}
          {motivations.map((m, i) => (
            <div key={i} style={s.motivItem}>
              <span style={{ fontSize: '18px' }}>⭐</span>
              <span style={s.motivText}>{m}</span>
            </div>
          ))}
        </div>
        <button style={{ ...s.btnClose, marginTop: '24px' }} onClick={onClose}>Fechar</button>
      </div>
    </div>
  )
}

export default function BlockScreen() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  // ?site= vem da notificação do VPN service; ?url= vem do safeBrowser.ts (legado)
  const blockedUrl = searchParams.get('site') ?? searchParams.get('url') ?? 'site bloqueado'

  const [streak, setStreak] = useState<number | null>(null)
  const [motivations, setMotivations] = useState<string[]>([])
  const [phrase] = useState(
    MOTIVATIONAL_PHRASES[Math.floor(Math.random() * MOTIVATIONAL_PHRASES.length)]
  )
  const [showBreathing, setShowBreathing] = useState(false)
  const [showMotivations, setShowMotivations] = useState(false)

  useEffect(() => {
    function load() {
      try {
        const runtimeState = loadRuntimeState()
        setStreak(getCurrentStreakFromStartDate(runtimeState.user.dataInicio))
        setMotivations(runtimeState.user.motivos ?? [])
      } catch (e) {
        console.warn('[Reboot] BlockScreen load falhou:', e)
        setStreak(0)
      }
    }
    load()
  }, [])

  return (
    <AppShell centered>
      {showBreathing && <BreathingModal onClose={() => setShowBreathing(false)} />}
      {showMotivations && (
        <MotivationsModal motivations={motivations} onClose={() => setShowMotivations(false)} />
      )}

      <div style={s.container}>
        {/* Ícone de bloqueio */}
        <div style={s.shieldWrapper}>
          <div style={s.shieldIcon}>🛡️</div>
          <div style={s.shieldGlow} />
        </div>

        <h1 style={s.headline}>Acesso Bloqueado</h1>

        <div style={s.blockedBadge}>
          <span style={s.blockedUrl}>{blockedUrl}</span>
        </div>

        {/* Streak */}
        {streak !== null && (
          <div style={s.streakCard}>
            <span style={s.streakNumber}>{streak}</span>
            <span style={s.streakLabel}>{streak === 1 ? 'dia limpo' : 'dias limpos'}</span>
            <p style={s.streakSub}>Não perca sua sequência agora.</p>
          </div>
        )}

        {/* Frase motivacional */}
        <div style={s.phraseCard}>
          <p style={s.phraseText}>"{phrase}"</p>
        </div>

        {/* Botões */}
        <div style={s.buttonsStack}>
          <button style={s.btnPrimary} onClick={() => setShowMotivations(true)}>
            ⭐ Ver meus motivos
          </button>
          <button style={s.btnSecondary} onClick={() => setShowBreathing(true)}>
            🫁 Técnica de respiração
          </button>
          <button style={s.btnGhost} onClick={() => {
            // Se aberto da notificação não há histórico — ir direto ao dashboard
            if (window.history.length <= 1) {
              window.location.href = '/pos-compra.html'
            } else {
              navigate(-1)
            }
          }}>
            Sair daqui
          </button>
        </div>
      </div>
    </AppShell>
  )
}

const s: Record<string, React.CSSProperties> = {
  container: {
    width: '100%',
    padding: '24px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '20px',
  },
  shieldWrapper: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shieldIcon: {
    fontSize: '64px',
    position: 'relative',
    zIndex: 2,
  },
  shieldGlow: {
    position: 'absolute',
    width: '100px',
    height: '100px',
    borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(217,45,32,0.3) 0%, transparent 70%)',
  },
  headline: {
    fontFamily: "'Syne', sans-serif",
    fontWeight: 800,
    fontSize: '30px',
    color: '#FFFFFF',
    letterSpacing: '-1px',
    margin: 0,
    textAlign: 'center',
  },
  blockedBadge: {
    backgroundColor: 'rgba(217,45,32,0.12)',
    border: '1px solid rgba(217,45,32,0.3)',
    borderRadius: '9999px',
    padding: '8px 20px',
  },
  blockedUrl: {
    fontSize: '13px',
    color: '#F87171',
    fontWeight: 600,
  },
  streakCard: {
    width: '100%',
    backgroundColor: 'rgba(61,139,255,0.08)',
    border: '1px solid rgba(61,139,255,0.2)',
    borderRadius: '24px',
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '4px',
  },
  streakNumber: {
    fontFamily: "'Syne', sans-serif",
    fontWeight: 800,
    fontSize: '48px',
    color: '#3D8BFF',
    lineHeight: 1,
  },
  streakLabel: {
    fontSize: '15px',
    fontWeight: 600,
    color: '#FFFFFF',
  },
  streakSub: {
    fontSize: '13px',
    color: '#7A8BB5',
    marginTop: '4px',
  },
  phraseCard: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.04)',
    border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: '20px',
    padding: '18px 20px',
  },
  phraseText: {
    fontSize: '15px',
    color: '#C8D3E8',
    lineHeight: 1.6,
    textAlign: 'center',
    fontStyle: 'italic',
    margin: 0,
  },
  buttonsStack: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  btnPrimary: {
    width: '100%',
    padding: '16px',
    borderRadius: '9999px',
    border: 'none',
    background: 'linear-gradient(135deg, #3D8BFF 0%, #8A2BE2 100%)',
    color: '#FFFFFF',
    fontFamily: "'DM Sans', sans-serif",
    fontWeight: 700,
    fontSize: '15px',
    cursor: 'pointer',
    boxShadow: '0 8px 25px rgba(138,43,226,0.35)',
  },
  btnSecondary: {
    width: '100%',
    padding: '16px',
    borderRadius: '9999px',
    border: '1px solid rgba(255,255,255,0.15)',
    background: 'rgba(255,255,255,0.06)',
    color: '#FFFFFF',
    fontFamily: "'DM Sans', sans-serif",
    fontWeight: 600,
    fontSize: '15px',
    cursor: 'pointer',
  },
  btnGhost: {
    background: 'none',
    border: 'none',
    color: '#7A8BB5',
    fontFamily: "'DM Sans', sans-serif",
    fontSize: '14px',
    cursor: 'pointer',
    padding: '8px',
    textDecoration: 'underline',
  },
  // Modal
  modalOverlay: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(0,0,0,0.75)',
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'center',
    zIndex: 100,
  },
  modal: {
    width: '100%',
    maxWidth: '390px',
    backgroundColor: '#0d1424',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: '28px 28px 0 0',
    padding: '32px 24px 40px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  modalTitle: {
    fontFamily: "'Syne', sans-serif",
    fontWeight: 800,
    fontSize: '22px',
    color: '#FFFFFF',
    margin: 0,
    marginBottom: '6px',
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: '14px',
    color: '#7A8BB5',
    textAlign: 'center',
    margin: 0,
  },
  breathCircle: {
    width: '160px',
    height: '160px',
    borderRadius: '50%',
    border: '3px solid #3D8BFF',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    margin: '28px 0 16px',
    transition: 'border-color 1s ease, box-shadow 1s ease',
  },
  breathPhase: {
    fontFamily: "'Syne', sans-serif",
    fontWeight: 700,
    fontSize: '16px',
    letterSpacing: '1px',
  },
  breathCount: {
    fontFamily: "'Syne', sans-serif",
    fontWeight: 800,
    fontSize: '52px',
    color: '#FFFFFF',
    lineHeight: 1,
  },
  breathInstruction: {
    fontSize: '14px',
    color: '#7A8BB5',
    textAlign: 'center',
  },
  btnClose: {
    marginTop: '24px',
    padding: '14px 40px',
    borderRadius: '9999px',
    border: '1px solid rgba(255,255,255,0.15)',
    background: 'transparent',
    color: '#FFFFFF',
    fontFamily: "'DM Sans', sans-serif",
    fontWeight: 600,
    fontSize: '15px',
    cursor: 'pointer',
  },
  motivItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '12px 16px',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: '14px',
    border: '1px solid rgba(255,255,255,0.07)',
  },
  motivText: {
    fontSize: '14px',
    color: '#FFFFFF',
    fontWeight: 500,
  },
}
