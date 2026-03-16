import { loadLocalData } from '@/lib/localStore'
import { loadRuntimeState, saveRuntimeState, type RuntimeState } from '@/lib/runtimeState'

function runtimeStateSeemsEmpty(state: RuntimeState) {
  return (
    !state.setupComplete &&
    !state.user.nome &&
    state.user.motivos.length === 0 &&
    !state.user.dataInicio
  )
}

export async function loadBootRuntimeState() {
  let runtimeState = loadRuntimeState()

  if (runtimeState.setupComplete) {
    return runtimeState
  }

  try {
    const localData = await loadLocalData()

    if (localData.onboarding_done && runtimeStateSeemsEmpty(runtimeState)) {
      runtimeState = {
        ...runtimeState,
        setupComplete: true,
        screen: 'dashboard',
        user: {
          ...runtimeState.user,
          nome: localData.name || runtimeState.user.nome,
          motivos:
            localData.motivations.length > 0
              ? localData.motivations
              : runtimeState.user.motivos,
          diasObjetivo: localData.goal_days || runtimeState.user.diasObjetivo,
          dataInicio: runtimeState.user.dataInicio ?? new Date().toISOString(),
        },
      }

      saveRuntimeState(runtimeState)
    }
  } catch (error) {
    console.warn('[Reboot] loadBootRuntimeState fallback falhou:', error)
  }

  return runtimeState
}
