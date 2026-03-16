import { useEffect, useRef, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Capacitor } from "@capacitor/core"
import { loadBootRuntimeState } from "@/lib/runtimeBootstrap"

// ── Sequência ─────────────────────────────────────────────────────────────────
const WORDS    = ["clareza", "foco", "disciplina", "liberdade"]
const WORD_MS  = 1200   // duração de cada palavra
const LABEL_IN = 900    // quando "Sua mente merece" aparece
const WORDS_IN = 1600   // quando o ciclo de palavras começa
const REBOOT_IN = WORDS_IN + WORDS.length * WORD_MS + 400  // ≈ 6800ms
const EXIT_AT   = REBOOT_IN + 2600                         // ≈ 9400ms

// ── Hook: aurora + estrelas (idêntico ao AppShell) ────────────────────────────
function useAurora(
  auroraRef: React.RefObject<HTMLDivElement>,
  canvasRef: React.RefObject<HTMLCanvasElement>
) {
  useEffect(() => {
    const aurora = auroraRef.current
    const canvas = canvasRef.current
    if (!aurora || !canvas) return

    let t = 0
    const cur = [2, 6, 23]
    const tgt = [26, 5, 51]
    let araf: number
    function tickAurora() {
      cur[0] += (tgt[0] - cur[0]) * 0.025
      cur[1] += (tgt[1] - cur[1]) * 0.025
      cur[2] += (tgt[2] - cur[2]) * 0.025
      t += 0.004
      const sx = 130 + Math.sin(t) * 10
      const sy = 130 + Math.cos(t * 0.7) * 10
      aurora.style.backgroundImage =
        `radial-gradient(${sx}% ${sy}% at 50% 0%, #020617 38%, rgb(${Math.round(cur[0])},${Math.round(cur[1])},${Math.round(cur[2])}))`
      araf = requestAnimationFrame(tickAurora)
    }
    araf = requestAnimationFrame(tickAurora)

    const ctx = canvas.getContext("2d")!
    let w = (canvas.width = canvas.offsetWidth)
    let h = (canvas.height = canvas.offsetHeight)
    const onResize = () => {
      w = canvas.width = canvas.offsetWidth
      h = canvas.height = canvas.offsetHeight
    }
    window.addEventListener("resize", onResize)

    const stars = Array.from({ length: 350 }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      size: Math.random() * 0.9 + 0.2,
      vx: (Math.random() - 0.5) * 0.06,
      vy: (Math.random() - 0.5) * 0.06,
      opacity: Math.random() * 0.7,
      blinkSpeed: Math.random() * 0.007 + 0.002,
      dir: (Math.random() > 0.5 ? 1 : -1) as 1 | -1,
    }))

    let sraf: number
    function tickStars() {
      ctx.clearRect(0, 0, w, h)
      for (const s of stars) {
        s.x += s.vx; s.y += s.vy
        if (s.x < 0) s.x = w; if (s.x > w) s.x = 0
        if (s.y < 0) s.y = h; if (s.y > h) s.y = 0
        s.opacity += s.blinkSpeed * s.dir
        if (s.opacity >= 1) { s.opacity = 1; s.dir = -1 }
        else if (s.opacity <= 0) { s.opacity = 0; s.dir = 1; s.x = Math.random() * w; s.y = Math.random() * h }
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(255,255,255,${s.opacity * 0.55})`
        ctx.fill()
      }
      sraf = requestAnimationFrame(tickStars)
    }
    sraf = requestAnimationFrame(tickStars)

    return () => {
      cancelAnimationFrame(araf)
      cancelAnimationFrame(sraf)
      window.removeEventListener("resize", onResize)
    }
  }, [auroraRef, canvasRef])
}

// ─────────────────────────────────────────────────────────────────────────────

export default function Intro() {
  const auroraRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const [showLabel,    setShowLabel]    = useState(false)
  const [wordIndex,    setWordIndex]    = useState(0)
  const [phase,        setPhase]        = useState<"words" | "reboot">("words")
  const [exiting,      setExiting]      = useState(false)
  const [ready,        setReady]        = useState(false)
  const [splashVisible, setSplashVisible] = useState(true)  // splash enquanto resolve

  useAurora(auroraRef, canvasRef)

  useEffect(() => {
    // ── 1. Verifica se o usuário já fez setup ──────────────────────────────
    // React-side boot gate: decide between the acquisition funnel and the
    // post-purchase app before the user reaches the HTML surfaces.
    async function checkAndStart() {
      const runtimeState = await loadBootRuntimeState()


      // Novo usuário — pula a intro e vai direto para a landing
      if (!runtimeState.setupComplete) {
        if (Capacitor.isNativePlatform()) {
          try {
            const { initPurchasesAnonymous } = await import("@/lib/purchases")
            // Timeout de 3s: se o SDK travar sem resolver/rejeitar, o app continua
            await Promise.race([
              initPurchasesAnonymous(),
              new Promise<void>((_, reject) =>
                setTimeout(() => reject(new Error("RevenueCat timeout")), 3000)
              ),
            ])
          } catch (e) {
            console.warn("[Reboot] initPurchasesAnonymous falhou:", e)
          }
        }
        window.location.href = "/pre-compra.html"
        return
      }

      // ── 2. Usuário com setup feito: mostra a intro ─────────────────────
      setReady(true)
      // Remove o splash do DOM após a transição de opacity concluir (300ms)
      setTimeout(() => setSplashVisible(false), 350)

      // Carrega RevenueCat em background enquanto a animação toca
      if (Capacitor.isNativePlatform()) {
        try {
          const { supabase } = await import("@/lib/supabase")
          const { data: { user } } = await supabase.auth.getUser()
          if (user) {
            const { initPurchases } = await import("@/lib/purchases")
            // Timeout de 5s em background — animação segue independente
            await Promise.race([
              initPurchases(user.id),
              new Promise<void>((_, reject) =>
                setTimeout(() => reject(new Error("RevenueCat timeout")), 5000)
              ),
            ])
          }
        } catch (e) {
          console.warn("[Reboot] initPurchases falhou:", e)
        }
      }
    }

    checkAndStart()
  }, [])

  // ── Sequência da animação (só inicia quando ready) ─────────────────────────
  useEffect(() => {
    if (!ready) return

    const ids: ReturnType<typeof setTimeout>[] = []
    const at = (ms: number, fn: () => void) => ids.push(setTimeout(fn, ms))

    at(LABEL_IN, () => setShowLabel(true))
    WORDS.forEach((_, i) => at(WORDS_IN + i * WORD_MS, () => setWordIndex(i)))
    at(REBOOT_IN, () => { setShowLabel(false); setPhase("reboot") })
    at(EXIT_AT, () => {
      setExiting(true)
      ids.push(setTimeout(() => { window.location.href = "/pos-compra.html" }, 700))
    })

    return () => ids.forEach(clearTimeout)
  }, [ready])

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@300;400&display=swap');
        @keyframes glowPulse {
          0%,100% { text-shadow: 0 0 30px rgba(0,212,255,0.45), 0 0 80px rgba(0,212,255,0.18); }
          50%      { text-shadow: 0 0 50px rgba(0,212,255,0.75), 0 0 120px rgba(0,212,255,0.3); }
        }
      `}</style>

      {/* ── Splash screen mínimo (enquanto checkAndStart() resolve) ── */}
      {splashVisible && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 999,
          background: "#020617",
          display: "flex", alignItems: "center", justifyContent: "center",
          transition: "opacity 300ms ease",
          opacity: ready ? 0 : 1,
          pointerEvents: "none",
        }}>
          <span style={{
            fontFamily: "'Syne', sans-serif",
            fontWeight: 800,
            fontSize: "52px",
            letterSpacing: "-0.5px",
            color: "#ffffff",
          }}>
            Reboot<span style={{ color: "#00D4FF" }}>.</span>
          </span>
        </div>
      )}

      {/* ── Centra o container mobile na tela ── */}
      <div style={{
        position: "fixed", inset: 0,
        background: "var(--reboot-page-bg)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        {/* ── Container mobile (390px no browser, full-screen no nativo) ── */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: exiting ? 0 : 1 }}
          transition={{ duration: exiting ? 0.7 : 1, ease: "easeInOut" }}
          style={{
            width: "100%",
            maxWidth: "var(--reboot-shell-max-width)",
            height: "100vh",
            maxHeight: "var(--reboot-shell-max-height)",
            background: "#020617",
            borderRadius: "var(--reboot-shell-radius)",
            border: "var(--reboot-shell-border)",
            boxShadow: "var(--reboot-shell-shadow)",
            overflow: "hidden",
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "'DM Sans', sans-serif",
          }}
        >
          {/* Aurora */}
          <div ref={auroraRef} style={{
            position: "absolute", inset: 0, zIndex: 0, pointerEvents: "none",
            backgroundImage: "radial-gradient(130% 130% at 50% 0%, #020617 38%, #1a0533)",
            opacity: 0.9,
          }} />

          {/* Estrelas */}
          <canvas ref={canvasRef} style={{
            position: "absolute", inset: 0,
            width: "100%", height: "100%",
            zIndex: 1, pointerEvents: "none",
          }} />

          {/* Orbs de profundidade */}
          <div style={{
            position: "absolute", top: "6%", right: "5%",
            width: 200, height: 200,
            background: "radial-gradient(circle, rgba(61,139,255,0.11) 0%, transparent 70%)",
            borderRadius: "50%", zIndex: 2, pointerEvents: "none",
          }} />
          <div style={{
            position: "absolute", bottom: "10%", left: "4%",
            width: 180, height: 180,
            background: "radial-gradient(circle, rgba(138,43,226,0.09) 0%, transparent 70%)",
            borderRadius: "50%", zIndex: 2, pointerEvents: "none",
          }} />

          {/* ── Conteúdo central ── */}
          <div style={{
            position: "relative", zIndex: 10,
            display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center",
            textAlign: "center",
            padding: "0 32px",
            minHeight: "140px",
            width: "100%",
          }}>

            {/* FASE: palavras */}
            <AnimatePresence mode="wait">
              {phase === "words" && (
                <motion.div
                  key="words-phase"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.5 } }}
                  style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}
                >
                  {/* "Sua mente merece" */}
                  <AnimatePresence>
                    {showLabel && (
                      <motion.p
                        key="label"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8, transition: { duration: 0.4 } }}
                        transition={{ duration: 0.8, ease: "easeOut" }}
                        style={{
                          margin: 0,
                          fontSize: "17px",
                          fontWeight: 300,
                          color: "rgba(255,255,255,0.35)",
                          letterSpacing: "0.04em",
                        }}
                      >
                        Sua mente merece
                      </motion.p>
                    )}
                  </AnimatePresence>

                  {/* Palavra ciclada */}
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={wordIndex}
                      initial={{ opacity: 0, y: 20, filter: "blur(6px)" }}
                      animate={{ opacity: 1, y: 0,  filter: "blur(0px)" }}
                      exit={{    opacity: 0, y: -16, filter: "blur(6px)" }}
                      transition={{ duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }}
                      style={{
                        display: "block",
                        fontFamily: "'Syne', sans-serif",
                        fontWeight: 800,
                        fontSize: "44px",
                        color: "#ffffff",
                        letterSpacing: "-0.01em",
                        lineHeight: 1,
                      }}
                    >
                      {WORDS[wordIndex]}
                    </motion.span>
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>

            {/* FASE: REBOOT */}
            <AnimatePresence>
              {phase === "reboot" && (
                <motion.div
                  key="reboot-phase"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.3 }}
                  style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "14px" }}
                >
                  {/* Linha acima */}
                  <motion.div
                    initial={{ scaleX: 0, opacity: 0 }}
                    animate={{ scaleX: 1, opacity: 1 }}
                    transition={{ duration: 0.8, delay: 0.15, ease: "easeOut" }}
                    style={{
                      width: "64px", height: "1px",
                      background: "linear-gradient(90deg, transparent, rgba(61,139,255,0.55), rgba(138,43,226,0.55), transparent)",
                      transformOrigin: "center",
                    }}
                  />

                  {/* Logo — mesmo padrão do dashboard e da landing */}
                  <motion.h1
                    initial={{ opacity: 0, scale: 0.82, y: 20 }}
                    animate={{ opacity: 1, scale: 1,    y: 0  }}
                    transition={{ duration: 0.9, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                    style={{
                      margin: 0,
                      fontFamily: "'Syne', sans-serif",
                      fontWeight: 800,
                      fontSize: "52px",
                      letterSpacing: "-0.5px",
                      lineHeight: 1,
                      color: "#ffffff",
                      maxWidth: "100%",
                      textShadow: "0 0 30px rgba(0,212,255,0.45), 0 0 80px rgba(0,212,255,0.18)",
                      animation: "glowPulse 2.4s ease-in-out infinite",
                    }}
                  >
                    Reboot<span style={{ color: "#00D4FF" }}>.</span>
                  </motion.h1>

                  {/* Linha abaixo */}
                  <motion.div
                    initial={{ scaleX: 0, opacity: 0 }}
                    animate={{ scaleX: 1, opacity: 1 }}
                    transition={{ duration: 0.8, delay: 0.45, ease: "easeOut" }}
                    style={{
                      width: "64px", height: "1px",
                      background: "linear-gradient(90deg, transparent, rgba(138,43,226,0.55), rgba(61,139,255,0.55), transparent)",
                      transformOrigin: "center",
                    }}
                  />
                </motion.div>
              )}
            </AnimatePresence>

          </div>
        </motion.div>
      </div>
    </>
  )
}
