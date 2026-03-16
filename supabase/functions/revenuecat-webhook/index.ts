import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const PURCHASE_EVENTS = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'UNCANCELLATION',
  'NON_RENEWING_PURCHASE',
])

const CANCELLATION_EVENTS = new Set([
  'CANCELLATION',
  'EXPIRATION',
  'BILLING_ISSUE',
])

Deno.serve(async (req: Request) => {
  // Valida secret do webhook
  const authHeader = req.headers.get('Authorization') ?? ''
  const secret = Deno.env.get('REVENUECAT_WEBHOOK_SECRET') ?? ''

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 })
  }

  let body: { event?: { type?: string; app_user_id?: string } }
  try {
    body = await req.json()
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }

  const eventType = body?.event?.type
  const userId = body?.event?.app_user_id

  if (!eventType || !userId) {
    return new Response('Missing event type or user id', { status: 400 })
  }

  // Determina novo plano
  let newPlan: 'pro' | 'free' | null = null
  if (PURCHASE_EVENTS.has(eventType)) newPlan = 'pro'
  if (CANCELLATION_EVENTS.has(eventType)) newPlan = 'free'

  if (!newPlan) {
    // Evento não relevante — responde 200 para não re-tentar
    return new Response(JSON.stringify({ ignored: true, eventType }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  // Usa service role para bypass de RLS
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  const { error } = await supabase
    .from('profiles')
    .update({ plan: newPlan })
    .eq('id', userId)

  if (error) {
    console.error('Supabase update error:', error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  console.log(`[webhook] userId=${userId} eventType=${eventType} → plan=${newPlan}`)

  return new Response(
    JSON.stringify({ ok: true, userId, eventType, plan: newPlan }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
})
