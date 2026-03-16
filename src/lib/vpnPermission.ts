import { Capacitor, registerPlugin } from '@capacitor/core'

interface VpnPermissionPlugin {
  checkPermission(): Promise<{ granted: boolean }>
  requestPermission(): Promise<{ granted: boolean }>
  getVpnStatus(): Promise<{ active: boolean }>
}

const VpnPermission = registerPlugin<VpnPermissionPlugin>('VpnPermission')

export async function checkVpnPermission(): Promise<{ granted: boolean }> {
  if (!Capacitor.isNativePlatform()) {
    return { granted: true }
  }
  return VpnPermission.checkPermission()
}

export async function requestVpnPermission(): Promise<{ granted: boolean }> {
  if (!Capacitor.isNativePlatform()) {
    return { granted: true }
  }
  return VpnPermission.requestPermission()
}

export async function getVpnStatus(): Promise<{ active: boolean }> {
  if (!Capacitor.isNativePlatform()) {
    return { active: false }
  }
  return VpnPermission.getVpnStatus()
}
