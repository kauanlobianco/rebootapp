import { Capacitor } from '@capacitor/core'
import { supabase } from './supabase'

// Importação condicional — SDK é nativo, não funciona no browser
let Purchases: typeof import('@revenuecat/purchases-capacitor').Purchases | null = null

async function getPurchases() {
  if (!Capacitor.isNativePlatform()) return null
  if (!Purchases) {
    const mod = await import('@revenuecat/purchases-capacitor')
    Purchases = mod.Purchases
  }
  return Purchases
}

// ─── Inicialização anônima (antes do login, para pre-compra.html) ─────
export async function initPurchasesAnonymous(): Promise<void> {
  const sdk = await getPurchases()
  if (!sdk) return
  const platform = Capacitor.getPlatform()
  const apiKey =
    platform === 'ios'
      ? (import.meta.env.VITE_REVENUECAT_KEY_IOS as string)
      : (import.meta.env.VITE_REVENUECAT_KEY_ANDROID as string)
  if (!apiKey) {
    console.warn('[RevenueCat] API key não configurada — SDK não inicializado.')
    return
  }
  await sdk.configure({ apiKey })
}

// ─── Inicialização com userId ──────────────────────────────────────────
export async function initPurchases(userId: string): Promise<void> {
  const sdk = await getPurchases()
  if (!sdk) {
    console.log('[RevenueCat] Ambiente web — SDK não inicializado.')
    return
  }

  const platform = Capacitor.getPlatform()
  const apiKey =
    platform === 'ios'
      ? (import.meta.env.VITE_REVENUECAT_KEY_IOS as string)
      : (import.meta.env.VITE_REVENUECAT_KEY_ANDROID as string)
  if (!apiKey) {
    console.warn('[RevenueCat] API key não configurada — SDK não inicializado.')
    return
  }
  await sdk.configure({ apiKey, appUserID: userId })
}

// ─── Verificar status Pro ─────────────────────────────────────────────
export async function checkProStatus(): Promise<boolean> {
  const sdk = await getPurchases()
  if (!sdk) return false

  try {
    const { customerInfo } = await sdk.getCustomerInfo()
    return customerInfo.entitlements.active['pro'] !== undefined
  } catch {
    return false
  }
}

// ─── Comprar plano Pro ────────────────────────────────────────────────
export async function purchasePro(
  packageId: 'annual' | 'lifetime'
): Promise<{ success: boolean; error?: string }> {
  const sdk = await getPurchases()
  if (!sdk) return { success: false, error: 'SDK não disponível neste ambiente.' }

  try {
    const { offerings } = await sdk.getOfferings()
    const current = offerings.current
    if (!current) return { success: false, error: 'Nenhuma oferta disponível.' }

    const pkg =
      packageId === 'lifetime'
        ? current.lifetime ?? current.availablePackages.find(p => p.packageType === 'LIFETIME') ?? current.availablePackages[0]
        : current.annual ?? current.availablePackages[0]

    if (!pkg) return { success: false, error: 'Pacote não encontrado.' }

    const { customerInfo } = await sdk.purchasePackage({ aPackage: pkg })

    const isPro = customerInfo.entitlements.active['pro'] !== undefined

    if (isPro) {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        await supabase
          .from('profiles')
          .update({ plan: 'pro' })
          .eq('id', user.id)
      }
      return { success: true }
    }

    return { success: false, error: 'Entitlement pro não encontrado após compra.' }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro desconhecido na compra.'
    return { success: false, error: msg }
  }
}

// ─── Restaurar compras ────────────────────────────────────────────────
export async function restorePurchases(): Promise<{ restored: boolean; error?: string }> {
  const sdk = await getPurchases()
  if (!sdk) return { restored: false, error: 'SDK não disponível neste ambiente.' }

  try {
    const { customerInfo } = await sdk.restorePurchases()
    const isPro = customerInfo.entitlements.active['pro'] !== undefined

    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      await supabase
        .from('profiles')
        .update({ plan: isPro ? 'pro' : 'free' })
        .eq('id', user.id)
    }

    return { restored: isPro }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao restaurar.'
    return { restored: false, error: msg }
  }
}
