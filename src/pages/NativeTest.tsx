import { useState } from "react"
import AppShell from "@/components/AppShell"
import { ping, getDeviceInfo, DeviceInfo, PingResult } from "@/lib/nativeInfo"
import { checkVpnPermission, requestVpnPermission, getVpnStatus } from "@/lib/vpnPermission"
import { startVpn, stopVpn, isVpnRunning, DEFAULT_BLOCKED_DOMAINS } from "@/lib/vpnControl"
import { useNavigate } from "react-router-dom"

type Status = "idle" | "loading" | "success" | "error"

type ResultType = "ping" | "device" | "vpn-check" | "vpn-request" | "vpn-status" | "vpn-start" | "vpn-stop" | "vpn-running"

interface Result {
  type: ResultType
  data: PingResult | DeviceInfo | { granted: boolean } | { active: boolean } | null
  error?: string
}

export default function NativeTest() {
  const navigate = useNavigate()
  const [status, setStatus] = useState<Status>("idle")
  const [result, setResult] = useState<Result | null>(null)

  async function run<T>(type: ResultType, fn: () => Promise<T>) {
    setStatus("loading")
    setResult(null)
    try {
      const data = await fn()
      setResult({ type, data: data as Result["data"] })
      setStatus("success")
    } catch (e) {
      setResult({ type, data: null, error: String(e) })
      setStatus("error")
    }
  }

  const btnBase: React.CSSProperties = {
    width: "100%",
    padding: "14px",
    borderRadius: "14px",
    border: "none",
    fontSize: "15px",
    fontWeight: 700,
    fontFamily: "'DM Sans', sans-serif",
    cursor: "pointer",
    transition: "opacity 0.2s",
    color: "#fff",
  }

  const [testDomain, setTestDomain] = useState("pornhub.com")
  const loading = status === "loading"

  return (
    <AppShell>
      <div style={{ padding: "24px 20px", display: "flex", flexDirection: "column", gap: "16px" }}>

        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
          <button
            onClick={() => navigate(-1)}
            style={{ background: "none", border: "none", color: "#7A8BB5", cursor: "pointer", padding: 0, fontSize: "22px" }}
          >
            ←
          </button>
          <div>
            <h1 style={{ margin: 0, fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: "22px", color: "#fff" }}>
              Bridge Nativa
            </h1>
            <p style={{ margin: 0, fontSize: "13px", color: "#7A8BB5" }}>
              Validação Capacitor → Kotlin → React
            </p>
          </div>
        </div>

        {/* Seção NativeInfo */}
        <SectionLabel>NativeInfo</SectionLabel>

        <button
          onClick={() => run("ping", ping)}
          disabled={loading}
          style={{ ...btnBase, background: loading ? "rgba(61,139,255,0.4)" : "linear-gradient(135deg, #3D8BFF, #1a5fd6)", opacity: loading ? 0.7 : 1 }}
        >
          🔌 Testar Bridge (ping)
        </button>

        <button
          onClick={() => run("device", getDeviceInfo)}
          disabled={loading}
          style={{ ...btnBase, background: loading ? "rgba(138,43,226,0.4)" : "linear-gradient(135deg, #8A2BE2, #5b1fa8)", opacity: loading ? 0.7 : 1 }}
        >
          📱 Info do Dispositivo
        </button>

        {/* Seção VPN Permission */}
        <SectionLabel>VPN Permission</SectionLabel>

        <button
          onClick={() => run("vpn-check", checkVpnPermission)}
          disabled={loading}
          style={{ ...btnBase, background: loading ? "rgba(0,212,255,0.3)" : "linear-gradient(135deg, #00D4FF, #0099bb)", opacity: loading ? 0.7 : 1 }}
        >
          🔒 Verificar Permissão VPN
        </button>

        <button
          onClick={() => run("vpn-request", requestVpnPermission)}
          disabled={loading}
          style={{ ...btnBase, background: loading ? "rgba(251,191,36,0.3)" : "linear-gradient(135deg, #FBBF24, #d97706)", opacity: loading ? 0.7 : 1 }}
        >
          🛡️ Solicitar Permissão VPN
        </button>

        <button
          onClick={() => run("vpn-status", getVpnStatus)}
          disabled={loading}
          style={{ ...btnBase, background: loading ? "rgba(52,211,153,0.3)" : "linear-gradient(135deg, #34D399, #059669)", opacity: loading ? 0.7 : 1 }}
        >
          📡 Status da VPN
        </button>

        {/* Seção VPN Blocker */}
        <SectionLabel>VPN Blocker</SectionLabel>

        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <label style={{ fontSize: "12px", color: "#7A8BB5", fontWeight: 600 }}>
            Domínio de teste adicional
          </label>
          <input
            value={testDomain}
            onChange={e => setTestDomain(e.target.value)}
            placeholder="ex: example.com"
            style={{
              background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: "10px",
              padding: "10px 14px",
              color: "#fff",
              fontSize: "14px",
              fontFamily: "'DM Sans', sans-serif",
              outline: "none",
            }}
          />
        </div>

        <button
          onClick={() => run("vpn-start", () => startVpn([testDomain.trim(), ...DEFAULT_BLOCKED_DOMAINS]))}
          disabled={loading}
          style={{ ...btnBase, background: loading ? "rgba(251,191,36,0.3)" : "linear-gradient(135deg, #FBBF24, #d97706)", opacity: loading ? 0.7 : 1 }}
        >
          ▶ Iniciar VPN Blocker
        </button>

        <button
          onClick={() => run("vpn-stop", stopVpn)}
          disabled={loading}
          style={{ ...btnBase, background: loading ? "rgba(248,113,113,0.3)" : "linear-gradient(135deg, #F87171, #dc2626)", opacity: loading ? 0.7 : 1 }}
        >
          ■ Parar VPN Blocker
        </button>

        <button
          onClick={() => run("vpn-running", isVpnRunning)}
          disabled={loading}
          style={{ ...btnBase, background: loading ? "rgba(52,211,153,0.3)" : "linear-gradient(135deg, #34D399, #059669)", opacity: loading ? 0.7 : 1 }}
        >
          📡 Status VPN Blocker
        </button>

        {/* Resultado */}
        {result && (
          <div style={{
            background: status === "error" ? "rgba(248,113,113,0.1)" : "rgba(61,139,255,0.08)",
            border: `1px solid ${status === "error" ? "rgba(248,113,113,0.3)" : "rgba(61,139,255,0.25)"}`,
            borderRadius: "14px",
            padding: "16px",
          }}>
            <p style={{ margin: "0 0 10px 0", fontSize: "12px", fontWeight: 700, letterSpacing: "0.08em", color: status === "error" ? "#F87171" : "#00D4FF", textTransform: "uppercase" }}>
              {status === "error" ? "Erro" : LABELS[result.type]}
            </p>

            {status === "error" ? (
              <p style={{ margin: 0, color: "#F87171", fontSize: "13px", wordBreak: "break-all" }}>{result.error}</p>
            ) : result.type === "ping" ? (
              <PingDisplay data={result.data as PingResult} />
            ) : result.type === "device" ? (
              <DeviceDisplay data={result.data as DeviceInfo} />
            ) : result.type === "vpn-check" || result.type === "vpn-request" ? (
              <BoolDisplay label="granted" value={(result.data as { granted: boolean }).granted} />
            ) : result.type === "vpn-status" ? (
              <BoolDisplay label="active" value={(result.data as { active: boolean }).active} />
            ) : result.type === "vpn-start" ? (
              <BoolDisplay label="started" value={(result.data as { started: boolean }).started} />
            ) : result.type === "vpn-stop" ? (
              <BoolDisplay label="stopped" value={(result.data as { stopped: boolean }).stopped} />
            ) : (
              <BoolDisplay label="running" value={(result.data as { running: boolean }).running} />
            )}
          </div>
        )}

        <p style={{ margin: 0, fontSize: "12px", color: "#7A8BB5", textAlign: "center", lineHeight: 1.5 }}>
          Em browser: retorna dados simulados.<br />
          No Android nativo: chama o plugin Kotlin real.
        </p>
      </div>
    </AppShell>
  )
}

const LABELS: Record<ResultType, string> = {
  "ping": "Ping",
  "device": "Device Info",
  "vpn-check": "Verificar Permissão",
  "vpn-request": "Solicitar Permissão",
  "vpn-status": "Status VPN",
  "vpn-start": "Iniciar VPN Blocker",
  "vpn-stop": "Parar VPN Blocker",
  "vpn-running": "Status VPN Blocker",
}

function SectionLabel({ children }: { children: string }) {
  return (
    <p style={{ margin: "4px 0 0 0", fontSize: "11px", fontWeight: 700, letterSpacing: "0.1em", color: "#7A8BB5", textTransform: "uppercase" }}>
      {children}
    </p>
  )
}

function BoolDisplay({ label, value }: { label: string; value: boolean }) {
  return <Row label={label} value={value ? "✅ true" : "❌ false"} />
}

function PingDisplay({ data }: { data: PingResult }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <Row label="success" value={data.success ? "✅ true" : "❌ false"} />
      <Row label="message" value={data.message} />
    </div>
  )
}

function DeviceDisplay({ data }: { data: DeviceInfo }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <Row label="Android" value={data.androidVersion} />
      <Row label="Dispositivo" value={data.deviceModel} />
      <Row label="Bateria" value={data.batteryLevel >= 0 ? `${data.batteryLevel}%` : "N/A"} />
      <Row label="Carregando" value={data.isCharging ? "✅ sim" : "❌ não"} />
      <Row label="Rede" value={data.networkType} />
    </div>
  )
}

function Row({ label, value }: { label: string; value: string | boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px" }}>
      <span style={{ fontSize: "12px", color: "#7A8BB5", fontWeight: 600, flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: "13px", color: "#fff", textAlign: "right", wordBreak: "break-all" }}>{String(value)}</span>
    </div>
  )
}
