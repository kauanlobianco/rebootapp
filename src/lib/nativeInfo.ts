import { Capacitor, registerPlugin } from '@capacitor/core'

// ── Tipos ────────────────────────────────────────────────────────────────────

export interface DeviceInfo {
  androidVersion: string
  deviceModel: string
  batteryLevel: number
  isCharging: boolean
  networkType: 'wifi' | 'cellular' | 'ethernet' | 'none' | 'unknown' | 'other'
}

export interface PingResult {
  success: boolean
  message: string
}

interface NativeInfoPlugin {
  ping(): Promise<PingResult>
  getDeviceInfo(): Promise<DeviceInfo>
}

// ── Registro do plugin ───────────────────────────────────────────────────────

const NativeInfo = registerPlugin<NativeInfoPlugin>('NativeInfo')

// ── Funções exportadas com fallback para browser ─────────────────────────────

export async function ping(): Promise<PingResult> {
  if (!Capacitor.isNativePlatform()) {
    return { success: true, message: 'Bridge simulada — ambiente web (browser)' }
  }
  return NativeInfo.ping()
}

export async function getDeviceInfo(): Promise<DeviceInfo> {
  if (!Capacitor.isNativePlatform()) {
    return {
      androidVersion: 'N/A (browser)',
      deviceModel: navigator.userAgent.slice(0, 60),
      batteryLevel: -1,
      isCharging: false,
      networkType: 'unknown',
    }
  }
  return NativeInfo.getDeviceInfo()
}
