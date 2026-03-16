import { useEffect, useRef } from 'react'

interface AppShellProps {
  children: React.ReactNode
  /** Centraliza o conteúdo verticalmente (para Auth, BlockScreen) */
  centered?: boolean
}

export default function AppShell({ children, centered = false }: AppShellProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const auroraRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const aurora = auroraRef.current
    const canvas = canvasRef.current
    if (!aurora || !canvas) return

    // ── Aurora animada (lerp RGB multi-color) ────────────────────────
    const AURORA_PALETTE = [
      [30,  103, 198],  // #1E67C6 azul
      [75,    0, 130],  // #4B0082 índigo escuro
      [138,  43, 226],  // #8A2BE2 roxo
      [61,   42, 107],  // #3D2A6B roxo profundo
      [0,    80, 160],  // #0050A0 ciano-azul escuro
      [30,  103, 198],  // volta ao azul (loop suave)
    ]
    let t = 0
    let colorIdx = 0
    const cur = [...AURORA_PALETTE[0]]
    let auroraRaf: number

    function tickAurora() {
      const tgt = AURORA_PALETTE[colorIdx]
      cur[0] += (tgt[0] - cur[0]) * 0.006
      cur[1] += (tgt[1] - cur[1]) * 0.006
      cur[2] += (tgt[2] - cur[2]) * 0.006
      const dist = Math.abs(cur[0] - tgt[0]) + Math.abs(cur[1] - tgt[1]) + Math.abs(cur[2] - tgt[2])
      if (dist < 2) colorIdx = (colorIdx + 1) % AURORA_PALETTE.length
      t += 0.004
      const sx = 125 + Math.sin(t) * 3
      const sy = 125 + Math.cos(t * 0.7) * 3
      aurora.style.backgroundImage =
        `radial-gradient(${sx}% ${sy}% at 50% 0%, #020617 50%, rgb(${Math.round(cur[0])},${Math.round(cur[1])},${Math.round(cur[2])}))`
      auroraRaf = requestAnimationFrame(tickAurora)
    }
    auroraRaf = requestAnimationFrame(tickAurora)

    // ── Estrelas (canvas) ─────────────────────────────────────────────
    const ctx = canvas.getContext('2d')!
    let w = (canvas.width = canvas.offsetWidth)
    let h = (canvas.height = canvas.offsetHeight)

    function onResize() {
      w = canvas.width = canvas.offsetWidth
      h = canvas.height = canvas.offsetHeight
    }
    window.addEventListener('resize', onResize)

    const stars = Array.from({ length: 300 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      size: Math.random() * 0.8 + 0.2,
      vx: (Math.random() - 0.5) * 0.08,
      vy: (Math.random() - 0.5) * 0.08,
      opacity: Math.random() * 0.6,
      blinkSpeed: Math.random() * 0.008 + 0.002,
      dir: Math.random() > 0.5 ? 1 : -1,
    }))

    let starsRaf: number
    function tickStars() {
      ctx.clearRect(0, 0, w, h)
      for (const s of stars) {
        s.x += s.vx
        s.y += s.vy
        if (s.x < 0) s.x = w
        if (s.x > w) s.x = 0
        if (s.y < 0) s.y = h
        if (s.y > h) s.y = 0
        s.opacity += s.blinkSpeed * s.dir
        if (s.opacity >= 1) { s.opacity = 1; s.dir = -1 }
        else if (s.opacity <= 0) {
          s.opacity = 0; s.dir = 1
          s.x = Math.random() * w
          s.y = Math.random() * h
        }
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(255,255,255,${s.opacity * 0.5})`
        ctx.fill()
      }
      starsRaf = requestAnimationFrame(tickStars)
    }
    starsRaf = requestAnimationFrame(tickStars)

    return () => {
      cancelAnimationFrame(auroraRaf)
      cancelAnimationFrame(starsRaf)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&family=Syne:wght@600;700;800&display=swap');
        html, body, #root {
          margin: 0; padding: 0; min-height: 100vh;
          -webkit-font-smoothing: antialiased;
        }
        body {
          background: var(--reboot-page-bg) !important;
          display: flex !important;
          justify-content: center !important;
          align-items: center !important;
        }
        #root {
          display: flex;
          justify-content: center;
          align-items: center;
          width: 100%;
          min-height: 100vh;
        }
        .shell-inner::-webkit-scrollbar { display: none; }
        @keyframes fadeSlideUp { to { opacity: 1; transform: translateY(0); } }
        @keyframes cascadeIn { to { opacity: 1; transform: translateY(0); } }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulseRed {
          0%,100% { opacity: 1; text-shadow: 0 0 10px rgba(255,77,77,0.8); }
          50%      { opacity: 0.6; text-shadow: none; }
        }
      `}</style>

      {/* Container mobile — 390px no browser, full-screen no nativo */}
      <div style={{
        width: '100%',
        maxWidth: 'var(--reboot-shell-max-width)',
        height: '100vh',
        maxHeight: 'var(--reboot-shell-max-height)',
        backgroundColor: '#020617',
        position: 'relative',
        overflow: 'hidden',
        boxShadow: 'var(--reboot-shell-shadow)',
        borderRadius: 'var(--reboot-shell-radius)',
        border: 'var(--reboot-shell-border)',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: "'DM Sans', sans-serif",
        color: '#FFFFFF',
      }}>
        {/* Aurora — camada 0 */}
        <div ref={auroraRef} style={{
          position: 'absolute',
          top: 0, left: 0, right: 0, bottom: 0,
          zIndex: 0,
          backgroundImage: 'radial-gradient(125% 125% at 50% 0%, #020617 50%, #1a0533)',
          opacity: 0.6,
          pointerEvents: 'none',
        }} />

        {/* Estrelas — camada 1 */}
        <canvas ref={canvasRef} style={{
          position: 'absolute',
          top: 0, left: 0,
          width: '100%', height: '100%',
          zIndex: 1,
          pointerEvents: 'none',
        }} />

        {/* Conteúdo scrollável — camada 10 */}
        <div
          className="shell-inner"
          style={{
            position: 'relative',
            zIndex: 10,
            width: '100%',
            height: '100%',
            overflowY: 'auto',
            overflowX: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            msOverflowStyle: 'none',
            scrollbarWidth: 'none',
            ...(centered ? { alignItems: 'center', justifyContent: 'center' } : {}),
          } as React.CSSProperties}
        >
          {children}
        </div>
      </div>
    </>
  )
}
