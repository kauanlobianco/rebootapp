import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DEFAULT_BLOCKED_SITES } from '@/lib/safeBrowser'
import { loadRuntimeState, patchBlockerRuntimeState } from '@/lib/runtimeState'
import AppShell from '@/components/AppShell'

export default function BlockerConfig() {
  const navigate = useNavigate()
  const [blockedSites, setBlockedSites] = useState<string[]>([])
  const [customInput, setCustomInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [saveError, setSaveError] = useState('')

  async function load() {
    setLoading(true)
    setLoadError(false)
    try {
      const runtimeState = loadRuntimeState()
      setBlockedSites(runtimeState.blockedSites.length > 0 ? runtimeState.blockedSites : DEFAULT_BLOCKED_SITES)
    } catch (e) {
      console.warn('[Reboot] BlockerConfig load falhou:', e)
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  function toggleSite(site: string) {
    setBlockedSites(prev =>
      prev.includes(site) ? prev.filter(s => s !== site) : [...prev, site]
    )
  }

  function addCustomSite() {
    const domain = customInput.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0]
    if (!domain || blockedSites.includes(domain)) { setCustomInput(''); return }
    setBlockedSites(prev => [...prev, domain])
    setCustomInput('')
  }

  function removeSite(site: string) {
    setBlockedSites(prev => prev.filter(s => s !== site))
  }

  async function handleSave() {
    setSaving(true)
    setSavedMsg('')
    setSaveError('')
    try {
      patchBlockerRuntimeState({
        blockedSites,
        blockerActive: true,
      })
      setSavedMsg('Lista salva com sucesso!')
      setTimeout(() => setSavedMsg(''), 3000)
    } catch (e) {
      console.warn('[Reboot] BlockerConfig save falhou:', e)
      setSaveError('Erro ao salvar. Tente novamente.')
      setTimeout(() => setSaveError(''), 4000)
    } finally {
      setSaving(false)
    }
  }

  const defaultSites = DEFAULT_BLOCKED_SITES
  const customSites = blockedSites.filter(s => !defaultSites.includes(s))

  return (
    <AppShell>
      <div style={s.container}>
        {/* Header */}
        <div style={s.header}>
          <button style={s.backBtn} onClick={() => navigate(-1)}>←</button>
          <h1 style={s.headline}>Bloqueador</h1>
          <div style={{ width: '40px' }} />
        </div>

        <p style={s.subtitle}>
          Sites ativos são bloqueados quando você tentar acessá-los pelo app.
        </p>

        {loading ? (
          <div style={s.loadingRow}>
            <div style={s.spinner} />
          </div>
        ) : loadError ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', padding: '40px 0' }}>
            <p style={{ color: '#F87171', fontSize: '14px', textAlign: 'center', margin: 0 }}>
              Não foi possível carregar sua lista de sites.
            </p>
            <button style={s.btnGradient} onClick={load}>Tentar novamente</button>
          </div>
        ) : (
          <>
            {/* Sites padrão */}
            <p style={s.sectionLabel}>Sites padrão</p>
            <div style={s.siteList}>
              {defaultSites.map(site => {
                const active = blockedSites.includes(site)
                return (
                  <div key={site} style={s.siteRow}>
                    <span style={s.siteDomain}>{site}</span>
                    <button
                      style={{ ...s.toggle, ...(active ? s.toggleOn : s.toggleOff) }}
                      onClick={() => toggleSite(site)}
                    >
                      <div style={{ ...s.toggleKnob, ...(active ? s.knobOn : s.knobOff) }} />
                    </button>
                  </div>
                )
              })}
            </div>

            {/* Sites personalizados */}
            <p style={{ ...s.sectionLabel, marginTop: '24px' }}>Sites personalizados</p>
            <div style={s.customRow}>
              <input
                style={s.input}
                placeholder="ex: reddit.com"
                value={customInput}
                onChange={e => setCustomInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addCustomSite()}
              />
              <button style={s.addBtn} onClick={addCustomSite}>+</button>
            </div>

            {customSites.length > 0 && (
              <div style={{ ...s.siteList, marginTop: '10px' }}>
                {customSites.map(site => (
                  <div key={site} style={s.siteRow}>
                    <span style={s.siteDomain}>{site}</span>
                    <button style={s.removeBtn} onClick={() => removeSite(site)}>×</button>
                  </div>
                ))}
              </div>
            )}

            {customSites.length === 0 && (
              <p style={s.emptyMsg}>Nenhum site personalizado adicionado.</p>
            )}

            {savedMsg && <p style={s.successMsg}>{savedMsg}</p>}
            {saveError && <p style={s.errorMsg}>{saveError}</p>}

            <button
              style={{ ...s.btnGradient, opacity: saving ? 0.7 : 1 }}
              disabled={saving}
              onClick={handleSave}
            >
              {saving ? 'Salvando...' : 'Salvar configurações'}
            </button>
          </>
        )}
      </div>
    </AppShell>
  )
}

const s: Record<string, React.CSSProperties> = {
  container: {
    width: '100%',
    padding: '0 24px 40px',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '48px 0 8px',
  },
  backBtn: {
    width: '40px',
    height: '40px',
    borderRadius: '50%',
    border: '1px solid rgba(255,255,255,0.12)',
    background: 'rgba(255,255,255,0.05)',
    color: '#FFFFFF',
    fontSize: '18px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headline: {
    fontFamily: "'Syne', sans-serif",
    fontWeight: 800,
    fontSize: '22px',
    color: '#FFFFFF',
    margin: 0,
    letterSpacing: '-0.5px',
  },
  subtitle: {
    fontSize: '14px',
    color: '#7A8BB5',
    lineHeight: 1.5,
    margin: 0,
  },
  sectionLabel: {
    fontSize: '12px',
    fontWeight: 700,
    color: '#7A8BB5',
    textTransform: 'uppercase',
    letterSpacing: '1px',
    margin: 0,
  },
  siteList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    backgroundColor: 'rgba(255,255,255,0.03)',
    border: '1px solid rgba(255,255,255,0.07)',
    borderRadius: '20px',
    overflow: 'hidden',
    padding: '4px 0',
  },
  siteRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '13px 18px',
    borderBottom: '1px solid rgba(255,255,255,0.05)',
  },
  siteDomain: {
    fontSize: '14px',
    color: '#FFFFFF',
    fontWeight: 500,
  },
  toggle: {
    width: '44px',
    height: '26px',
    borderRadius: '9999px',
    border: 'none',
    cursor: 'pointer',
    position: 'relative',
    transition: 'background 0.2s ease',
    padding: 0,
    flexShrink: 0,
  },
  toggleOn: {
    background: 'linear-gradient(135deg, #3D8BFF, #8A2BE2)',
  },
  toggleOff: {
    background: 'rgba(255,255,255,0.12)',
  },
  toggleKnob: {
    position: 'absolute',
    top: '3px',
    width: '20px',
    height: '20px',
    borderRadius: '50%',
    backgroundColor: '#FFFFFF',
    transition: 'left 0.2s ease',
  },
  knobOn: { left: '21px' },
  knobOff: { left: '3px' },
  removeBtn: {
    background: 'none',
    border: 'none',
    color: '#7A8BB5',
    fontSize: '20px',
    cursor: 'pointer',
    padding: '0 4px',
    lineHeight: 1,
  },
  customRow: {
    display: 'flex',
    gap: '8px',
  },
  input: {
    flex: 1,
    padding: '14px 16px',
    backgroundColor: 'rgba(255,255,255,0.06)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: '14px',
    color: '#FFFFFF',
    fontFamily: "'DM Sans', sans-serif",
    fontSize: '15px',
    outline: 'none',
  },
  addBtn: {
    width: '50px',
    height: '50px',
    borderRadius: '14px',
    border: 'none',
    background: 'linear-gradient(135deg, #3D8BFF, #8A2BE2)',
    color: '#fff',
    fontSize: '22px',
    cursor: 'pointer',
    flexShrink: 0,
  },
  emptyMsg: {
    fontSize: '13px',
    color: '#7A8BB5',
    textAlign: 'center',
    margin: '4px 0',
  },
  successMsg: {
    fontSize: '14px',
    color: '#34D399',
    textAlign: 'center',
    padding: '12px 16px',
    backgroundColor: 'rgba(52,211,153,0.1)',
    borderRadius: '12px',
    border: '1px solid rgba(52,211,153,0.2)',
    margin: 0,
  },
  errorMsg: {
    fontSize: '14px',
    color: '#F87171',
    textAlign: 'center',
    padding: '12px 16px',
    backgroundColor: 'rgba(248,113,113,0.1)',
    borderRadius: '12px',
    border: '1px solid rgba(248,113,113,0.2)',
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
    marginTop: '8px',
  },
  loadingRow: {
    display: 'flex',
    justifyContent: 'center',
    padding: '40px 0',
  },
  spinner: {
    width: '36px',
    height: '36px',
    borderRadius: '50%',
    border: '3px solid rgba(61,139,255,0.2)',
    borderTopColor: '#3D8BFF',
    animation: 'spin 0.8s linear infinite',
  },
}
