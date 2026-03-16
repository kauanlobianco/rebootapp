# Testes Manuais — Reboot App

Checklist a executar antes de cada release. Marque com `[x]` os itens concluídos.

---

## Bloco A — Fluxo de Aquisição (pre-compra.html)

- [ ] Abrir app → tela Intro anima corretamente (aurora + palavras + "Reboot.")
- [ ] Intro redireciona para `/pre-compra.html` (usuário sem setupComplete)
- [ ] CTA (browser/demo) → vai direto para `/onboarding`
- [ ] CTA (nativo) → abre fluxo RevenueCat → após confirmação → `/onboarding`
- [ ] Erro técnico na compra → mensagem vermelha inline, botão restaurado (não avança)
- [ ] Cancelamento pelo usuário (PURCHASE_CANCELLED) → botão restaurado silenciosamente, sem mensagem de erro

---

## Bloco B — Onboarding

- [ ] Onboarding abre corretamente ao navegar para `/onboarding`
- [ ] Passo 1: campo de nome aceita texto livre
- [ ] Passo 2: seleção de motivos salva corretamente (mínimo 1)
- [ ] Passo 3: seleção de gatilhos salva corretamente
- [ ] Passo 4: seleção de meta de dias (5, 10, 15...) salva corretamente
- [ ] Ao finalizar o onboarding → redireciona para `/pos-compra.html`
- [ ] pos-compra.html mostra nome correto informado no onboarding
- [ ] pos-compra.html mostra os motivos selecionados no onboarding
- [ ] Completar onboarding sem internet → funciona (erro Supabase não bloqueia)

---

## Bloco C — Reabertura do App

- [ ] Reabrir app com `setupComplete = true` → vai direto para `pos-compra.html`
- [ ] Reabrir app com `setupComplete = false` → vai para `pre-compra.html`
- [ ] Intro não pisca tela preta (splash "Reboot." aparece imediatamente)

---

## Bloco D — Testes de Tempo (Crítico)

- [ ] Abrir app no dia seguinte → streak incrementou 1
- [ ] Ficar 3 dias sem abrir → streak avançou 3 dias corretamente
- [ ] Fazer check-in às 23:58, reabrir às 00:05 → sistema reconhece como novo dia
- [ ] Mudar horário manual do celular para frente → streak não avança artificialmente
- [ ] Mudar horário manual do celular para trás → streak não reseta indevidamente
- [ ] Registrar recaída no mesmo dia do check-in → recaída prevalece, streak vai a zero

---

## Bloco E — Persistência

- [ ] Fechar e reabrir app → streak mantido
- [ ] Check-in do dia → botão de check-in some/desativa após realizado
- [ ] Tentar fazer check-in 2x no mesmo dia → segundo bloqueado
- [ ] Recaída → streak zerado, dataInicio resetada para hoje
- [ ] Adicionar entrada no diário → aparece na lista ao reabrir
- [ ] Check-in offline → dados salvos em localStorage, aparece ao reabrir

---

## Bloco F — RevenueCat (somente nativo — iOS/Android)

- [ ] Compra anual completa com sucesso → entitlement `pro` ativo
- [ ] Compra vitalícia completa com sucesso → entitlement `pro` ativo
- [ ] Erro técnico na compra → mensagem vermelha no botão, não avança para onboarding
- [ ] PURCHASE_CANCELLED → botão restaurado silenciosamente
- [ ] "Restaurar compras" → verifica entitlement → vai para `/onboarding` (não `/auth`)
- [ ] API key ausente → SDK não inicializa (log de aviso, sem crash)

---

## Bloco G — Bloqueador de Sites

- [ ] Abrir `/blocker-config` → página carrega sem precisar de login
- [ ] Adicionar site (ex: `instagram.com`) → aparece na lista
- [ ] Remover site da lista → desaparece
- [ ] Toggle "Ativar bloqueador" → visual muda (funcionalidade de bloqueio real: fase futura)

---

## Observações

- Testes de RevenueCat exigem build nativo (`npx cap run ios` ou `npx cap run android`)
- Testes de Tempo podem ser acelerados usando o botão Demo em `pos-compra.html` (`debugDayOffset`)
- Para resetar o app completamente: `localStorage.clear()` no console do WebView
