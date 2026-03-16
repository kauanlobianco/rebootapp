# Testes Android — Reboot App

Checklist para validar o app em emulador/device Android.
Marque com `[x]` os itens concluídos.

> **Setup necessário antes de testar:**
> ```bash
> npm run build
> npx cap sync android
> npx cap open android   # ou: npx cap run android
> ```

---

## GRUPO 1 — Capacitor e Armazenamento Nativo

Estes testes validam que os dados persistem corretamente no Android,
diferente do browser onde localStorage pode ser limpo pelo OS.

- [ ] `@capacitor/preferences` persiste após fechar o app normalmente (botão home)
- [ ] `@capacitor/preferences` persiste após swipe-up (forçar encerramento)
- [ ] `localStorage` (`reboot_state`) persiste após fechar o app normalmente
- [ ] `localStorage` (`reboot_state`) persiste após swipe-up (forçar encerramento)
- [ ] Dados do onboarding (nome, motivos, meta) sobrevivem a restart do emulador
- [ ] `reboot_state` no localStorage sobrevive a restart do emulador
- [ ] Após reinstalar o app, dados são apagados (comportamento esperado)

**Como verificar via logs:**
```bash
adb logcat -s Capacitor/Console | grep -i "reboot"
```

---

## GRUPO 2 — Fluxo Completo Nativo

Percorrer o fluxo completo de um usuário novo do início ao fim.

**Primeiro acesso:**
- [ ] Intro.tsx: splash "Reboot." aparece imediatamente (sem tela preta visível)
- [ ] Animação cinematic (~9.4s) roda sem travamentos ou jank
- [ ] Redirecionamento para `pre-compra.html` funciona (primeira abertura)
- [ ] Quiz Q1–Q13 funciona no touch (toque nas opções registra corretamente)
- [ ] Campo de nome aceita teclado Android sem sobrepor a tela
- [ ] Diagnóstico com marcadores clínicos aparece corretamente ao final do quiz
- [ ] CTA "Começar minha jornada" redireciona para `/onboarding`
- [ ] Onboarding Step 1: nome do pre-compra aparece na tela de boas-vindas ("Olá, [Nome].")
- [ ] Onboarding 5 passos funcionam no touch (scroll, seleção de chips, input)
- [ ] Teclado Android não sobrepõe campos de input no onboarding
- [ ] Dashboard (`pos-compra.html`) carrega com nome, meta e motivos corretos
- [ ] Streak inicia em 0 no primeiro acesso
- [ ] Check-in funciona e reflete no streak

**Reabertura (usuário retornando):**
- [ ] Intro.tsx exibe animação cinematic (~9.4s) sem tela preta
- [ ] Redirect direto para `pos-compra.html` (não passa pelo quiz)
- [ ] Streak está correto ao reabrir
- [ ] Dados do usuário (nome, motivos) estão presentes

---

## GRUPO 3 — RevenueCat no Nativo (Sandbox)

> ⚠️ Requer `VITE_REVENUECAT_KEY_ANDROID` configurado no `.env` e rebuild.
> Para testar compras em sandbox, configurar "License Tester" no Google Play Console
> e adicionar o email da conta Google no emulador.

- [ ] `initPurchasesAnonymous()` executa sem erro no cold start
  - Verificar: `adb logcat | grep -i revenuecat`
  - Log esperado se key ausente: `[RevenueCat] API key não configurada`
  - Log esperado se key presente: sem erro de inicialização
- [ ] SDK inicializa sem crash (se API key configurada)
- [ ] Botão de compra abre modal nativo do Google Play
- [ ] Após compra simulada (sandbox): redireciona para `/onboarding`
- [ ] "Restaurar compras": navega para `/onboarding` (não para `/auth`)
- [ ] Erro de compra: mensagem vermelha inline, botão restaurado, não avança

---

## GRUPO 4 — Comportamentos Específicos Android

- [ ] Botão físico "voltar" do Android: fecha o app quando na tela inicial (não causa loop ou crash)
- [ ] Botão físico "voltar" dentro do quiz: não navega para fora do app inesperadamente
- [ ] App vai para background (botão home) e volta sem perder estado
- [ ] App volta do background após longa ausência (>5min) sem recarregar do zero
- [ ] Rotação de tela: conteúdo se mantém ou trava em portrait (verificar qual é o comportamento)
- [ ] Notch/barra de status não sobrepõe o conteúdo do Intro.tsx
- [ ] Barra de navegação inferior do Android não sobrepõe botões CTA
- [ ] Scroll suave em telas longas: pre-compra.html, onboarding, journal, pos-compra dashboard
- [ ] Teclado virtual fecha ao tocar fora de campos de input
- [ ] Scroll no pos-compra.html (dashboard) não trava em seções com overflow

---

## GRUPO 5 — Performance

- [ ] **Cold start** (primeira abertura após install): abaixo de 3 segundos até a primeira tela visível
- [ ] **Warm start** (reabertura do app): abaixo de 1 segundo
- [ ] Animações do Intro.tsx (aurora + estrelas + palavras): fluidas sem jank
- [ ] Navegação entre telas do dashboard: sem delay perceptível ao tocar
- [ ] Memória: navegar por 5 telas diferentes e voltar ao dashboard sem crash
- [ ] Scroll do quiz (pre-compra.html) não tem lag no touch

---

## Como ler os logs durante os testes

### Android Studio (mais fácil)
1. Com app rodando → aba **Logcat** na parte inferior
2. Campo de busca: `com.rebootapp.app` para filtrar pelo package
3. Para ver console.log do JS: filtrar por `Capacitor/Console`

### Via terminal (adb)

```bash
# Logs do app em tempo real
adb logcat --pid=$(adb shell pidof com.rebootapp.app)

# Só console.log/warn/error do JavaScript
adb logcat -s Capacitor/Console

# Logs do RevenueCat
adb logcat | grep -i "revenuecat"

# Erros do WebView (JS errors, exceções)
adb logcat | grep -E "chromium|error|exception" -i

# Crash nativo
adb logcat | grep "FATAL EXCEPTION"

# Salvar tudo em arquivo
adb logcat > reboot_logs.txt
```

### Tabela de prefixos

| O que você escreveu | Como aparece no Logcat |
|---------------------|----------------------|
| `console.log(...)` | `Capacitor/Console` |
| `console.warn(...)` | `Capacitor/Console` nível W |
| `console.error(...)` | `Capacitor/Console` nível E |
| `[RevenueCat] ...` | `Capacitor/Console` (buscar pelo texto) |
| Crash Java/Kotlin | `AndroidRuntime` + `FATAL EXCEPTION` |

---

## Problemas comuns e soluções rápidas

| Sintoma | Causa provável | Solução |
|---------|---------------|---------|
| Tela branca ao abrir | Build desatualizado | `npm run build && npx cap sync android` |
| Teclado sobrepõe input | `windowSoftInputMode` ausente | Já corrigido no AndroidManifest.xml |
| `Gradle sync failed` | Cache corrompido | File → Invalidate Caches no Android Studio |
| `ANDROID_HOME not set` | Variável não configurada | Adicionar nas variáveis de ambiente do sistema |
| `ERR_CLEARTEXT_NOT_PERMITTED` | URL HTTP no código | Verificar se alguma chamada usa `http://` |
| RevenueCat não inicializa | API key ausente | Preencher `.env` e fazer rebuild |
| Emulador muito lento | Virtualização desabilitada | Habilitar VT-x/AMD-V no BIOS |
