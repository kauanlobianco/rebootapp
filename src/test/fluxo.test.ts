import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  getCurrentStreakFromStartDate,
  loadRuntimeState,
  patchBlockerRuntimeState,
  saveRuntimeState,
  patchUserRuntimeState,
  RUNTIME_STATE_KEY,
} from '@/lib/runtimeState'

// Data fixa para testes determinísticos
const FIXED_NOW = new Date('2025-06-15T12:00:00.000Z')

function daysAgoISO(n: number, from = FIXED_NOW): string {
  const d = new Date(from)
  d.setDate(d.getDate() - n)
  return d.toISOString()
}

function daysAheadISO(n: number, from = FIXED_NOW): string {
  const d = new Date(from)
  d.setDate(d.getDate() + n)
  return d.toISOString()
}

// ─── Bloco D: getCurrentStreakFromStartDate ────────────────────────────────

describe('getCurrentStreakFromStartDate', () => {
  it('retorna 0 para null', () => {
    expect(getCurrentStreakFromStartDate(null, FIXED_NOW)).toBe(0)
  })

  it('retorna 0 para undefined', () => {
    expect(getCurrentStreakFromStartDate(undefined, FIXED_NOW)).toBe(0)
  })

  it('retorna 0 para ISO string inválida', () => {
    expect(getCurrentStreakFromStartDate('nao-e-uma-data', FIXED_NOW)).toBe(0)
  })

  it('retorna 0 quando dataInicio é hoje', () => {
    expect(getCurrentStreakFromStartDate(FIXED_NOW.toISOString(), FIXED_NOW)).toBe(0)
  })

  it('retorna 0 quando dataInicio é hoje à meia-noite local', () => {
    // Meia-noite no fuso local do mesmo dia que FIXED_NOW
    const hojeLocal = new Date(FIXED_NOW)
    hojeLocal.setHours(0, 0, 0, 0)
    expect(getCurrentStreakFromStartDate(hojeLocal.toISOString(), FIXED_NOW)).toBe(0)
  })

  it('retorna 1 quando dataInicio foi ontem', () => {
    expect(getCurrentStreakFromStartDate(daysAgoISO(1), FIXED_NOW)).toBe(1)
  })

  it('retorna 10 quando dataInicio foi 10 dias atrás', () => {
    expect(getCurrentStreakFromStartDate(daysAgoISO(10), FIXED_NOW)).toBe(10)
  })

  it('retorna 30 quando dataInicio foi 30 dias atrás', () => {
    expect(getCurrentStreakFromStartDate(daysAgoISO(30), FIXED_NOW)).toBe(30)
  })

  it('retorna 0 quando dataInicio é no futuro', () => {
    expect(getCurrentStreakFromStartDate(daysAheadISO(1), FIXED_NOW)).toBe(0)
  })

  it('usa new Date() quando now não é fornecido (smoke test)', () => {
    // Apenas verifica que não lança erro — valor exato depende da data real
    const result = getCurrentStreakFromStartDate(daysAgoISO(5))
    expect(typeof result).toBe('number')
    expect(result).toBeGreaterThanOrEqual(0)
  })
})

// ─── Bloco D: loadRuntimeState ─────────────────────────────────────────────

describe('loadRuntimeState', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('retorna estado padrão quando localStorage está vazio', () => {
    const state = loadRuntimeState()
    expect(state.setupComplete).toBe(false)
    expect(state.user.nome).toBe('')
    expect(state.user.streak).toBe(0)
    expect(state.user.dataInicio).toBeNull()
    expect(state.checkins).toEqual([])
    expect(state.recaidas).toEqual([])
    expect(state.journal).toEqual([])
    expect(state.blockedSites).toEqual([])
  })

  it('retorna estado padrão quando localStorage tem JSON inválido', () => {
    localStorage.setItem(RUNTIME_STATE_KEY, 'INVALID_JSON{{{')
    const state = loadRuntimeState()
    expect(state.setupComplete).toBe(false)
    expect(state.user.streak).toBe(0)
  })

  it('carrega estado salvo corretamente', () => {
    const saved = {
      setupComplete: true,
      user: { nome: 'Carlos', avatar: 2, diasObjetivo: 15, motivos: ['saúde'], dataInicio: daysAgoISO(5), streak: 0 },
      checkins: [{ data: '2025-06-10' }],
      journal: [],
      recaidas: [],
      licoes: {},
      licoesStreak: 0,
      blockedSites: ['instagram.com'],
      blockerActive: false,
      blockedAttempts: [],
      screen: 'main',
    }
    localStorage.setItem(RUNTIME_STATE_KEY, JSON.stringify(saved))

    const state = loadRuntimeState()
    expect(state.setupComplete).toBe(true)
    expect(state.user.nome).toBe('Carlos')
    expect(state.checkins).toHaveLength(1)
    expect(state.blockedSites).toContain('instagram.com')
  })

  it('recalcula streak ao carregar (ignora valor salvo)', () => {
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_NOW)

    const saved = {
      setupComplete: true,
      user: { nome: 'Test', avatar: 1, diasObjetivo: 10, motivos: [], dataInicio: daysAgoISO(7), streak: 999 },
      checkins: [], journal: [], recaidas: [], licoes: {}, licoesStreak: 0,
      blockedSites: [], blockerActive: false, blockedAttempts: [], screen: 'main',
    }
    localStorage.setItem(RUNTIME_STATE_KEY, JSON.stringify(saved))

    const state = loadRuntimeState()
    expect(state.user.streak).toBe(7) // recalculado, não 999

    vi.useRealTimers()
  })

  it('substitui arrays corrompidos por []', () => {
    const saved = {
      setupComplete: false,
      user: { nome: '', avatar: 1, diasObjetivo: 10, motivos: null, dataInicio: null, streak: 0 },
      checkins: 'CORROMPIDO',
      journal: 42,
      recaidas: null,
      licoes: {}, licoesStreak: 0,
      blockedSites: undefined,
      blockerActive: false, blockedAttempts: [], screen: 'setup',
    }
    localStorage.setItem(RUNTIME_STATE_KEY, JSON.stringify(saved))

    const state = loadRuntimeState()
    expect(Array.isArray(state.checkins)).toBe(true)
    expect(state.checkins).toEqual([])
    expect(Array.isArray(state.journal)).toBe(true)
    expect(state.journal).toEqual([])
    expect(Array.isArray(state.recaidas)).toBe(true)
    expect(state.recaidas).toEqual([])
    expect(Array.isArray(state.blockedSites)).toBe(true)
    expect(state.blockedSites).toEqual([])
  })

  it('migra legacy blockerActive key quando campo não existe no JSON', () => {
    localStorage.setItem('blockerActive', 'true')
    const saved = {
      setupComplete: true,
      user: { nome: 'A', avatar: 1, diasObjetivo: 10, motivos: [], dataInicio: null, streak: 0 },
      checkins: [], journal: [], recaidas: [], licoes: {}, licoesStreak: 0,
      blockedSites: [], blockedAttempts: [], screen: 'main',
      // blockerActive ausente intencionalmente
    }
    localStorage.setItem(RUNTIME_STATE_KEY, JSON.stringify(saved))

    const state = loadRuntimeState()
    expect(state.blockerActive).toBe(true)
  })

  it('campos padrão (licoes) preenchidos quando estado salvo não os tem', () => {
    const saved = {
      setupComplete: true,
      user: { nome: 'B', avatar: 1, diasObjetivo: 10, motivos: [], dataInicio: null, streak: 0 },
      checkins: [], journal: [], recaidas: [], licoesStreak: 0,
      blockedSites: [], blockerActive: false, blockedAttempts: [], screen: 'main',
      // licoes ausente
    }
    localStorage.setItem(RUNTIME_STATE_KEY, JSON.stringify(saved))

    const state = loadRuntimeState()
    expect(state.licoes[1]).toBeDefined()
    expect(state.licoes[1].concluida).toBe(false)
  })
})

// ─── Bloco D: saveRuntimeState ─────────────────────────────────────────────

describe('saveRuntimeState', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('grava reboot_state em localStorage', () => {
    const state = loadRuntimeState()
    state.setupComplete = true
    state.user.nome = 'Kauan'
    saveRuntimeState(state)

    const raw = localStorage.getItem(RUNTIME_STATE_KEY)
    expect(raw).not.toBeNull()
    const parsed = JSON.parse(raw!)
    expect(parsed.setupComplete).toBe(true)
    expect(parsed.user.nome).toBe('Kauan')
  })

  it('grava legacy blockerActive key', () => {
    const state = loadRuntimeState()
    state.blockerActive = true
    saveRuntimeState(state)

    expect(localStorage.getItem('blockerActive')).toBe('true')
  })

  it('grava legacy blockerActive=false quando desativado', () => {
    const state = loadRuntimeState()
    state.blockerActive = false
    saveRuntimeState(state)

    expect(localStorage.getItem('blockerActive')).toBe('false')
  })

  it('recalcula streak na gravação (ignora valor passado)', () => {
    const state = loadRuntimeState()
    state.user.dataInicio = daysAgoISO(5)
    state.user.streak = 999 // valor errado intencionalmente
    saveRuntimeState(state)

    const raw = JSON.parse(localStorage.getItem(RUNTIME_STATE_KEY)!)
    expect(raw.user.streak).toBe(5) // recalculado
  })

  it('normaliza arrays não-array na gravação', () => {
    const state = loadRuntimeState()
    // @ts-expect-error: forçando valor inválido para testar normalização
    state.checkins = 'LIXO'
    saveRuntimeState(state)

    const raw = JSON.parse(localStorage.getItem(RUNTIME_STATE_KEY)!)
    expect(Array.isArray(raw.checkins)).toBe(true)
    expect(raw.checkins).toEqual([])
  })
})

describe('patchBlockerRuntimeState', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('atualiza blockedSites e blockerActive preservando o restante do estado', () => {
    const initial = loadRuntimeState()
    initial.user.nome = 'Teste'
    initial.blockedSites = ['instagram.com']
    saveRuntimeState(initial)

    const updated = patchBlockerRuntimeState({
      blockedSites: ['youtube.com', 'reddit.com'],
      blockerActive: true,
    })

    expect(updated.user.nome).toBe('Teste')
    expect(updated.blockedSites).toEqual(['youtube.com', 'reddit.com'])
    expect(updated.blockerActive).toBe(true)
    expect(localStorage.getItem('blockerActive')).toBe('true')
  })
})

// ─── Bloco D: patchUserRuntimeState ───────────────────────────────────────

describe('patchUserRuntimeState', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('aplica patch parcial sem sobrescrever outros campos', () => {
    // Salvar estado inicial
    const initial = loadRuntimeState()
    initial.user.nome = 'Initial'
    initial.user.diasObjetivo = 20
    initial.setupComplete = true
    saveRuntimeState(initial)

    // Patch apenas nome
    const updated = patchUserRuntimeState({ nome: 'Atualizado' })
    expect(updated.user.nome).toBe('Atualizado')
    expect(updated.user.diasObjetivo).toBe(20) // não alterado
    expect(updated.setupComplete).toBe(true) // não alterado
  })

  it('persiste patch em localStorage', () => {
    patchUserRuntimeState({ nome: 'Persistido', diasObjetivo: 30 })
    const state = loadRuntimeState()
    expect(state.user.nome).toBe('Persistido')
    expect(state.user.diasObjetivo).toBe(30)
  })

  it('atualiza dataInicio via patch', () => {
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_NOW)

    const dataAntes = daysAgoISO(3)
    patchUserRuntimeState({ dataInicio: dataAntes })

    const state = loadRuntimeState()
    expect(state.user.streak).toBe(3)

    vi.useRealTimers()
  })
})

// ─── Bloco E: Persistência round-trip ─────────────────────────────────────

describe('Persistência round-trip (save → load)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('dados completos sobrevivem a um ciclo save/load', () => {
    const state = loadRuntimeState()
    state.setupComplete = true
    state.user.nome = 'Pedro'
    state.user.diasObjetivo = 21
    state.user.motivos = ['saúde', 'foco']
    state.user.dataInicio = daysAgoISO(4)
    state.checkins = [{ data: '2025-06-11', nota: 'bem' }]
    state.recaidas = [{ data: '2025-06-01', motivo: 'estresse' }]
    state.blockedSites = ['twitter.com', 'reddit.com']
    state.blockerActive = true
    saveRuntimeState(state)

    const reloaded = loadRuntimeState()
    expect(reloaded.setupComplete).toBe(true)
    expect(reloaded.user.nome).toBe('Pedro')
    expect(reloaded.user.diasObjetivo).toBe(21)
    expect(reloaded.user.motivos).toEqual(['saúde', 'foco'])
    expect(reloaded.user.streak).toBe(4) // recalculado
    expect(reloaded.checkins).toHaveLength(1)
    expect(reloaded.recaidas).toHaveLength(1)
    expect(reloaded.blockedSites).toContain('twitter.com')
    expect(reloaded.blockerActive).toBe(true)
  })

  it('streak muda ao reabrir no dia seguinte (simula reabertura)', () => {
    const ontem = daysAgoISO(1)
    const state = loadRuntimeState()
    state.user.dataInicio = ontem
    saveRuntimeState(state)

    // Avança 1 dia
    const amanha = new Date(FIXED_NOW)
    amanha.setDate(amanha.getDate() + 1)
    vi.setSystemTime(amanha)

    const state2 = loadRuntimeState()
    expect(state2.user.streak).toBe(2) // era 1, agora é 2
  })
})

// ─── Bloco E: Bridge sessionStorage de compatibilidade ───────────────────

describe('Bridge sessionStorage de compatibilidade (formato reboot_user_data)', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it('JSON com campos exigidos pelo pos-compra.html', () => {
    // Simula o payload de handoff ainda aceito pelo pos-compra.html
    const bridgeData = {
      nome: 'Kauan',
      diasObjetivo: 10,
      motivos: ['saúde', 'foco'],
      dataInicio: new Date().toISOString(),
    }
    sessionStorage.setItem('reboot_user_data', JSON.stringify(bridgeData))

    const parsed = JSON.parse(sessionStorage.getItem('reboot_user_data')!)

    // Campos que pos-compra.html lê
    expect(parsed).toHaveProperty('nome')
    expect(parsed).toHaveProperty('diasObjetivo')
    expect(parsed).toHaveProperty('motivos')
    expect(parsed).toHaveProperty('dataInicio')

    expect(typeof parsed.nome).toBe('string')
    expect(typeof parsed.diasObjetivo).toBe('number')
    expect(Array.isArray(parsed.motivos)).toBe(true)
    expect(typeof parsed.dataInicio).toBe('string')
  })

  it('nome vazio ainda é gravado (usuário pulou campo opcional)', () => {
    const bridgeData = {
      nome: '',
      diasObjetivo: 10,
      motivos: [],
      dataInicio: new Date().toISOString(),
    }
    sessionStorage.setItem('reboot_user_data', JSON.stringify(bridgeData))

    const parsed = JSON.parse(sessionStorage.getItem('reboot_user_data')!)
    expect(parsed.nome).toBe('')
    expect(Array.isArray(parsed.motivos)).toBe(true)
  })
})
