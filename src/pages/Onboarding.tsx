import { useState } from 'react'
import { saveOnboardingData } from '@/lib/localStore'
import { loadRuntimeState, saveRuntimeState } from '@/lib/runtimeState'
import {
  addUniqueTrigger,
  buildOnboardingMotivations,
  readPrefilledOnboardingName,
  removeTriggerByLabel,
} from '@/lib/onboardingFlow'
import AppShell from '@/components/AppShell'

// ─── Dados das opções ────────────────────────────────────────────────
const MOTIVATION_OPTIONS = [
  { id: 'health',        emoji: '💪', label: 'Saúde' },
  { id: 'relationship',  emoji: '❤️', label: 'Relacionamento' },
  { id: 'focus',         emoji: '🎯', label: 'Foco' },
  { id: 'productivity',  emoji: '🚀', label: 'Produtividade' },
  { id: 'self_esteem',   emoji: '🌟', label: 'Autoestima' },
  { id: 'spirituality',  emoji: '🙏', label: 'Espiritualidade' },
]

const TRIGGER_SUGGESTIONS = [
  { emoji: '😤', label: 'Estresse' },
  { emoji: '😑', label: 'Tédio' },
  { emoji: '😔', label: 'Solidão' },
  { emoji: '🌙', label: 'Antes de dormir' },
  { emoji: '😡', label: 'Após discutir' },
]

const GOAL_OPTIONS = [
  { days: 5,  label: '5 dias',  emoji: '🌱', desc: 'Primeiro passo' },
  { days: 10, label: '10 dias', emoji: '💪', desc: 'Construindo o hábito' },
  { days: 15, label: '15 dias', emoji: '🔥', desc: 'Desafio recomendado' },
  { days: 30, label: '30 dias', emoji: '🏆', desc: 'Um mês inteiro' },
]

interface Trigger {
  emoji: string
  label: string
}

// ─── Componente ───────────────────────────────────────────────────────
export default function Onboarding() {
  const [step, setStep] = useState(1)

  // Passo 1 — lê nome do pre-compra.html se disponível
  const [name, setName] = useState(() => {
    return readPrefilledOnboardingName()
  })

  // Passo 2
  const [selectedMotivations, setSelectedMotivations] = useState<string[]>([])
  const [customMotivation, setCustomMotivation] = useState('')

  // Passo 3
  const [triggers, setTriggers] = useState<Trigger[]>([])
  const [customTriggerLabel, setCustomTriggerLabel] = useState('')
  const [customTriggerEmoji, setCustomTriggerEmoji] = useState('')

  // Passo 4
  const [goalDays, setGoalDays] = useState<number>(15)

  // Passo 5
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const TOTAL_STEPS = 5
  const progress = (step / TOTAL_STEPS) * 100

  // ── Motivos ──
  function toggleMotivation(id: string) {
    setSelectedMotivations(prev =>
      prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]
    )
  }

  // ── Gatilhos ──
  function addSuggestion(t: Trigger) {
    setTriggers(prev => addUniqueTrigger(prev, t))
  }

  function addCustomTrigger() {
    const label = customTriggerLabel.trim()
    if (!label) return
    const emoji = customTriggerEmoji.trim() || '⚠️'
    setTriggers(prev => addUniqueTrigger(prev, { emoji, label }))
    setCustomTriggerLabel('')
    setCustomTriggerEmoji('')
  }

  function removeTrigger(label: string) {
    setTriggers(prev => removeTriggerByLabel(prev, label))
  }

  // ── Salvar localmente (e opcionalmente no Supabase se logado) ──
  async function handleFinish() {
    setError('')
    setLoading(true)

    const allMotivations = buildOnboardingMotivations(selectedMotivations, customMotivation)

    try {
      // Salva em @capacitor/preferences (sempre, não requer conta)
      await saveOnboardingData({
        name:        name.trim() || 'Usuário',
        goalDays,
        motivations: allMotivations,
        triggers,
      })

      // Sincroniza com Supabase se houver sessão (best-effort, silencioso)
      try {
        const { supabase } = await import('@/lib/supabase')
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          supabase.from('profiles')
            .upsert({ id: user.id, motivations: allMotivations, onboarding_done: true, goal_days: goalDays })
            .then(() => {})
          if (triggers.length > 0) {
            const rows = triggers.map(t => ({ user_id: user.id, label: t.label, emoji: t.emoji }))
            supabase.from('triggers').insert(rows).then(() => {})
          }
        }
      } catch (_) { /* sem sessão — ok */ }

      const runtimeState = loadRuntimeState()
      saveRuntimeState({
        ...runtimeState,
        setupComplete: true,
        screen: 'dashboard',
        user: {
          ...runtimeState.user,
          nome: name.trim() || 'Usuário',
          motivos: allMotivations,
          diasObjetivo: goalDays,
          dataInicio: runtimeState.user.dataInicio ?? new Date().toISOString(),
        },
      })

      window.location.href = '/pos-compra.html'
    } catch (e) {
      console.error('[Reboot] handleFinish falhou:', e)
      setError('Erro ao salvar dados. Tente novamente.')
      setLoading(false)
    }
  }

  return (
    <AppShell>
      <div style={s.container}>
        {/* Barra de progresso */}
        <div style={s.progressTrack}>
          <div style={{ ...s.progressFill, width: `${progress}%` }} />
        </div>

        {/* ── PASSO 1: Boas-vindas ── */}
        {step === 1 && (
          <div style={s.stepWrapper}>

            {/* Logo */}
            <div style={{ ...s.cascadeItem, animationDelay: '0s' }}>
              <div style={s.logoRow}>
                <span style={s.logoText}>Reboot<span style={{ color: '#00D4FF' }}>.</span></span>
              </div>
            </div>

            {name ? (
              <>
                {/* Headline */}
                <div style={{ ...s.cascadeItem, animationDelay: '0.18s' }}>
                  <h1 style={s.headline}>
                    Olá, <span style={{ color: '#00D4FF' }}>{name}</span>.
                  </h1>
                </div>

                {/* Subtexto curto */}
                <div style={{ ...s.cascadeItem, animationDelay: '0.36s' }}>
                  <p style={s.body}>
                    Você chegou até aqui.{' '}
                    <span style={{ color: '#FFFFFF', fontWeight: 600 }}>Isso já diz tudo.</span>
                    {'\n'}Agora vamos montar sua jornada — leva menos de 2 minutos.
                  </p>
                </div>

                {/* Badge privacidade */}
                <div style={{ ...s.cascadeItem, animationDelay: '0.54s' }}>
                  <div style={s.badge}>
                    <span style={{ fontSize: '18px' }}>🔒</span>
                    <span style={s.badgeText}>Seus dados ficam só no seu dispositivo.</span>
                  </div>
                </div>

                {/* Botão */}
                <div style={{ ...s.cascadeItem, animationDelay: '0.72s' }}>
                  <button style={s.btnGradient} onClick={() => setStep(2)}>
                    Vamos começar
                  </button>
                </div>
              </>
            ) : (
              <>
                {/* Headline fallback */}
                <div style={{ ...s.cascadeItem, animationDelay: '0.18s' }}>
                  <h1 style={s.headline}>Bem-vindo.</h1>
                </div>

                {/* Subtexto */}
                <div style={{ ...s.cascadeItem, animationDelay: '0.36s' }}>
                  <p style={s.body}>
                    Sua jornada começa agora.{' '}
                    <span style={{ color: '#FFFFFF', fontWeight: 600 }}>Como você quer ser chamado?</span>
                  </p>
                </div>

                {/* Input nome */}
                <div style={{ ...s.cascadeItem, animationDelay: '0.50s' }}>
                  <div style={s.fieldGroup}>
                    <input
                      style={s.input}
                      placeholder="Seu nome"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      maxLength={40}
                    />
                  </div>
                </div>

                {/* Badge */}
                <div style={{ ...s.cascadeItem, animationDelay: '0.64s' }}>
                  <div style={s.badge}>
                    <span style={{ fontSize: '18px' }}>🔒</span>
                    <span style={s.badgeText}>Seus dados ficam só no seu dispositivo.</span>
                  </div>
                </div>

                {/* Botão */}
                <div style={{ ...s.cascadeItem, animationDelay: '0.78s' }}>
                  <button style={s.btnGradient} onClick={() => setStep(2)}>
                    Começar minha jornada
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* ── PASSO 2: Motivos ── */}
        {step === 2 && (
          <div style={s.stepWrapper}>
            <p style={s.stepLabel}>Passo 1 de 4</p>
            <h1 style={s.headline}>Por que você{'\n'}está aqui?</h1>
            <p style={s.subtitle}>Selecione todos que se aplicam. Mínimo 1.</p>

            <div style={s.motivGrid}>
              {MOTIVATION_OPTIONS.map(opt => {
                const active = selectedMotivations.includes(opt.id)
                return (
                  <button
                    key={opt.id}
                    style={{ ...s.motivCard, ...(active ? s.motivCardActive : {}) }}
                    onClick={() => toggleMotivation(opt.id)}
                  >
                    <span style={{ fontSize: '28px' }}>{opt.emoji}</span>
                    <span style={{ ...s.motivLabel, ...(active ? { color: '#FFFFFF' } : {}) }}>
                      {opt.label}
                    </span>
                    {active && <div style={s.checkBadge}>✓</div>}
                  </button>
                )
              })}
            </div>

            <div style={s.fieldGroup}>
              <label style={s.label}>Outro motivo (opcional)</label>
              <input
                style={s.input}
                placeholder="Ex: Quero me tornar um homem melhor"
                value={customMotivation}
                onChange={e => setCustomMotivation(e.target.value)}
              />
            </div>

            <button
              style={{
                ...s.btnGradient,
                ...(selectedMotivations.length === 0 ? s.btnDisabled : {}),
              }}
              disabled={selectedMotivations.length === 0}
              onClick={() => setStep(3)}
            >
              Continuar
            </button>
          </div>
        )}

        {/* ── PASSO 3: Gatilhos ── */}
        {step === 3 && (
          <div style={s.stepWrapper}>
            <p style={s.stepLabel}>Passo 2 de 4</p>
            <h1 style={s.headline}>O que te{'\n'}coloca em risco?</h1>
            <p style={s.subtitle}>
              Identificar seus gatilhos é o primeiro passo para controlá-los.
            </p>

            <p style={s.sectionLabel}>Sugestões</p>
            <div style={s.chipsRow}>
              {TRIGGER_SUGGESTIONS.map(t => {
                const added = !!triggers.find(x => x.label === t.label)
                return (
                  <button
                    key={t.label}
                    style={{ ...s.chip, ...(added ? s.chipActive : {}) }}
                    onClick={() => added ? removeTrigger(t.label) : addSuggestion(t)}
                  >
                    {t.emoji} {t.label} {added ? '✓' : '+'}
                  </button>
                )
              })}
            </div>

            <p style={{ ...s.sectionLabel, marginTop: '20px' }}>Adicionar personalizado</p>
            <div style={s.customTriggerRow}>
              <input
                style={{ ...s.input, width: '52px', textAlign: 'center', padding: '14px 8px' }}
                placeholder="🔥"
                value={customTriggerEmoji}
                onChange={e => setCustomTriggerEmoji(e.target.value)}
                maxLength={2}
              />
              <input
                style={{ ...s.input, flex: 1 }}
                placeholder="Descreva o gatilho..."
                value={customTriggerLabel}
                onChange={e => setCustomTriggerLabel(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addCustomTrigger()}
              />
              <button style={s.addBtn} onClick={addCustomTrigger}>+</button>
            </div>

            {triggers.length > 0 && (
              <>
                <p style={{ ...s.sectionLabel, marginTop: '20px' }}>
                  Seus gatilhos ({triggers.length})
                </p>
                <div style={s.triggerList}>
                  {triggers.map(t => (
                    <div key={t.label} style={s.triggerItem}>
                      <span style={{ fontSize: '18px' }}>{t.emoji}</span>
                      <span style={s.triggerLabel}>{t.label}</span>
                      <button style={s.removeBtn} onClick={() => removeTrigger(t.label)}>×</button>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
              <button style={s.btnSecondary} onClick={() => setStep(2)}>Voltar</button>
              <button style={s.btnGradient} onClick={() => setStep(4)}>
                Continuar
              </button>
            </div>
          </div>
        )}

        {/* ── PASSO 4: Meta de dias ── */}
        {step === 4 && (
          <div style={s.stepWrapper}>
            <p style={s.stepLabel}>Passo 3 de 4</p>
            <h1 style={s.headline}>Qual é o seu{'\n'}objetivo?</h1>
            <p style={s.subtitle}>
              Escolha a duração do seu desafio. Você pode mudar depois.
            </p>

            <div style={s.motivGrid}>
              {GOAL_OPTIONS.map(opt => {
                const active = goalDays === opt.days
                return (
                  <button
                    key={opt.days}
                    style={{ ...s.motivCard, ...(active ? s.motivCardActive : {}) }}
                    onClick={() => setGoalDays(opt.days)}
                  >
                    <span style={{ fontSize: '28px' }}>{opt.emoji}</span>
                    <span style={{ ...s.motivLabel, ...(active ? { color: '#FFFFFF' } : {}), fontSize: '15px', fontWeight: 700 }}>
                      {opt.label}
                    </span>
                    <span style={{ fontSize: '11px', color: active ? 'rgba(255,255,255,0.6)' : '#7A8BB5' }}>
                      {opt.desc}
                    </span>
                    {active && <div style={s.checkBadge}>✓</div>}
                  </button>
                )
              })}
            </div>

            <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
              <button style={s.btnSecondary} onClick={() => setStep(3)}>Voltar</button>
              <button style={s.btnGradient} onClick={() => setStep(5)}>
                Continuar
              </button>
            </div>
          </div>
        )}

        {/* ── PASSO 5: Resumo ── */}
        {step === 5 && (
          <div style={s.stepWrapper}>
            <p style={s.stepLabel}>Passo 4 de 4</p>
            <div style={{ fontSize: '48px', textAlign: 'center', marginBottom: '16px' }}>🎯</div>
            <h1 style={{ ...s.headline, textAlign: 'center' }}>Tudo pronto!</h1>
            <p style={{ ...s.subtitle, textAlign: 'center' }}>
              Veja o que configuramos para a sua jornada:
            </p>

            <div style={s.summaryCard}>
              <p style={s.summaryTitle}>Seus motivos</p>
              <div style={s.summaryChips}>
                {selectedMotivations.map(id => {
                  const opt = MOTIVATION_OPTIONS.find(o => o.id === id)!
                  return (
                    <span key={id} style={s.summaryChip}>
                      {opt.emoji} {opt.label}
                    </span>
                  )
                })}
                {customMotivation.trim() && (
                  <span style={s.summaryChip}>✍️ {customMotivation.trim()}</span>
                )}
              </div>
            </div>

            {triggers.length > 0 && (
              <div style={{ ...s.summaryCard, marginTop: '12px' }}>
                <p style={s.summaryTitle}>Seus gatilhos identificados</p>
                <div style={s.summaryChips}>
                  {triggers.map(t => (
                    <span key={t.label} style={s.summaryChip}>{t.emoji} {t.label}</span>
                  ))}
                </div>
              </div>
            )}

            {triggers.length === 0 && (
              <div style={{ ...s.summaryCard, marginTop: '12px' }}>
                <p style={{ ...s.summaryTitle, color: '#7A8BB5' }}>
                  Nenhum gatilho adicionado — você pode adicionar depois.
                </p>
              </div>
            )}

            <div style={{ ...s.summaryCard, marginTop: '12px' }}>
              <p style={s.summaryTitle}>Seu objetivo</p>
              <div style={s.summaryChips}>
                <span style={s.summaryChip}>
                  {GOAL_OPTIONS.find(o => o.days === goalDays)?.emoji}{' '}
                  {GOAL_OPTIONS.find(o => o.days === goalDays)?.label}
                </span>
              </div>
            </div>

            {error && <p style={s.errorMsg}>{error}</p>}

            <div style={{ display: 'flex', gap: '12px', marginTop: '24px', paddingBottom: '40px' }}>
              <button style={s.btnSecondary} onClick={() => setStep(4)}>Voltar</button>
              <button
                style={{ ...s.btnGradient, opacity: loading ? 0.7 : 1 }}
                disabled={loading}
                onClick={handleFinish}
              >
                {loading ? 'Salvando...' : 'Iniciar minha recuperação'}
              </button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  )
}

// ─── Estilos ──────────────────────────────────────────────────────────
const s: Record<string, React.CSSProperties> = {
  container: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
  },
  progressTrack: {
    width: '100%',
    height: '4px',
    backgroundColor: 'rgba(255,255,255,0.08)',
    position: 'sticky',
    top: 0,
    zIndex: 20,
    flexShrink: 0,
  },
  progressFill: {
    height: '100%',
    background: 'linear-gradient(90deg, #3D8BFF, #00D4FF)',
    boxShadow: '0 0 8px rgba(0,212,255,0.5)',
    transition: 'width 0.4s ease-out',
    borderRadius: '0 4px 4px 0',
  },
  stepWrapper: {
    padding: '40px 24px 0',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    animation: 'fadeSlideUp 0.5s cubic-bezier(0.16,1,0.3,1) forwards',
  },
  cascadeItem: {
    opacity: 0,
    transform: 'translateY(24px)',
    animation: 'cascadeIn 0.65s cubic-bezier(0.16,1,0.3,1) forwards',
    width: '100%',
  },
  logoRow: {
    display: 'flex',
    alignItems: 'center',
    marginBottom: '4px',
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
    fontSize: '34px',
    color: '#FFFFFF',
    lineHeight: 1.1,
    letterSpacing: '-1px',
    whiteSpace: 'pre-line',
    margin: 0,
  },
  body: {
    fontSize: '15px',
    color: '#7A8BB5',
    lineHeight: 1.6,
    whiteSpace: 'pre-line',
  },
  subtitle: {
    fontSize: '15px',
    color: '#7A8BB5',
    lineHeight: 1.5,
    margin: 0,
  },
  stepLabel: {
    fontSize: '12px',
    fontWeight: 700,
    color: '#3D8BFF',
    textTransform: 'uppercase',
    letterSpacing: '1.5px',
    margin: 0,
  },
  sectionLabel: {
    fontSize: '13px',
    fontWeight: 700,
    color: '#7A8BB5',
    textTransform: 'uppercase',
    letterSpacing: '1px',
    margin: 0,
  },
  badge: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    backgroundColor: 'rgba(61,139,255,0.08)',
    border: '1px solid rgba(61,139,255,0.2)',
    borderRadius: '16px',
    padding: '14px 16px',
  },
  badgeText: {
    fontSize: '13px',
    color: '#7A8BB5',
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
    transition: 'transform 0.2s ease, opacity 0.2s ease',
    flex: 1,
  },
  btnDisabled: {
    opacity: 0.4,
    cursor: 'not-allowed',
  },
  btnSecondary: {
    padding: '18px 20px',
    borderRadius: '9999px',
    border: '1px solid rgba(255,255,255,0.12)',
    background: 'transparent',
    color: '#7A8BB5',
    fontFamily: "'DM Sans', sans-serif",
    fontWeight: 600,
    fontSize: '15px',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  motivGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '10px',
  },
  motivCard: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '8px',
    padding: '20px 12px',
    backgroundColor: 'rgba(255,255,255,0.04)',
    border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: '20px',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
  },
  motivCardActive: {
    backgroundColor: 'rgba(61,139,255,0.12)',
    border: '1px solid rgba(61,139,255,0.5)',
    boxShadow: '0 0 20px rgba(61,139,255,0.15)',
  },
  motivLabel: {
    fontSize: '13px',
    fontWeight: 600,
    color: '#7A8BB5',
    textAlign: 'center',
  },
  checkBadge: {
    position: 'absolute',
    top: '8px',
    right: '8px',
    width: '18px',
    height: '18px',
    borderRadius: '50%',
    background: 'linear-gradient(135deg, #3D8BFF, #8A2BE2)',
    color: '#fff',
    fontSize: '11px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 700,
  },
  fieldGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  label: {
    fontSize: '13px',
    fontWeight: 600,
    color: '#7A8BB5',
    textTransform: 'uppercase',
    letterSpacing: '0.8px',
  },
  input: {
    width: '100%',
    padding: '14px 16px',
    backgroundColor: 'rgba(255,255,255,0.06)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: '14px',
    color: '#FFFFFF',
    fontFamily: "'DM Sans', sans-serif",
    fontSize: '15px',
    outline: 'none',
  },
  chipsRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px',
  },
  chip: {
    padding: '10px 16px',
    borderRadius: '9999px',
    border: '1px solid rgba(255,255,255,0.12)',
    background: 'rgba(255,255,255,0.05)',
    color: '#7A8BB5',
    fontFamily: "'DM Sans', sans-serif",
    fontSize: '14px',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s ease',
  },
  chipActive: {
    background: 'rgba(61,139,255,0.15)',
    border: '1px solid rgba(61,139,255,0.5)',
    color: '#FFFFFF',
  },
  customTriggerRow: {
    display: 'flex',
    gap: '8px',
    alignItems: 'center',
  },
  addBtn: {
    width: '48px',
    height: '48px',
    borderRadius: '14px',
    border: 'none',
    background: 'linear-gradient(135deg, #3D8BFF, #8A2BE2)',
    color: '#fff',
    fontSize: '22px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  triggerList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  triggerItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '12px 16px',
    backgroundColor: 'rgba(255,255,255,0.04)',
    border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: '14px',
  },
  triggerLabel: {
    flex: 1,
    fontSize: '14px',
    color: '#FFFFFF',
    fontWeight: 500,
  },
  removeBtn: {
    background: 'none',
    border: 'none',
    color: '#7A8BB5',
    fontSize: '20px',
    cursor: 'pointer',
    lineHeight: 1,
    padding: '0 4px',
  },
  summaryCard: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: '20px',
    padding: '16px 18px',
  },
  summaryTitle: {
    fontSize: '13px',
    fontWeight: 700,
    color: '#7A8BB5',
    textTransform: 'uppercase',
    letterSpacing: '0.8px',
    marginBottom: '10px',
  },
  summaryChips: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px',
  },
  summaryChip: {
    padding: '6px 12px',
    borderRadius: '9999px',
    background: 'rgba(61,139,255,0.12)',
    border: '1px solid rgba(61,139,255,0.3)',
    color: '#FFFFFF',
    fontSize: '13px',
    fontWeight: 500,
  },
  errorMsg: {
    fontSize: '14px',
    color: '#F87171',
    textAlign: 'center',
    padding: '12px 16px',
    backgroundColor: 'rgba(248,113,113,0.1)',
    borderRadius: '12px',
    border: '1px solid rgba(248,113,113,0.2)',
  },
}
