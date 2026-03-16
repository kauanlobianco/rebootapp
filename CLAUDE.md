# Reboot — Documentação do Projeto

## O que é esse projeto

App mobile de recuperação de dependências digitais (pornografia, redes sociais, etc).
Nome: **Reboot**. Público-alvo: homens 18–35 anos.
O app funciona **sem conta obrigatória** — todo o estado é salvo localmente no dispositivo.
Conta Supabase é opcional e serve apenas para backup/sincronização na nuvem.

---

## Fluxo completo do usuário (estado atual real)

### Usuário novo (sem setup)
```
App abre → / (Intro.tsx)
  → setupComplete = false
  → redireciona imediatamente para /pre-compra.html (landing + paywall embutido)
  → usuário converte → /auth (login ou criação de conta)
  → /onboarding (5 passos: nome, motivos, gatilhos, meta de dias, resumo)
  → salva em @capacitor/preferences + Supabase (se autenticado)
  → /pos-compra.html (dashboard principal)
```

### Usuário retornando (setup completo)
```
App abre → / (Intro.tsx)
  → setupComplete = true
  → exibe animação cinematic (~9.4s): "Sua mente merece [palavra]" → "Reboot."
  → inicia RevenueCat em background (se nativo)
  → redireciona para /pos-compra.html
```

### Rotas auxiliares
- `/auth` → usado após compra (novo usuário) ou como backup na nuvem (usuário existente)
- `/dashboard` → intermediário pós-login (Auth.tsx navega aqui após autenticar)
- `/blocker-config` → acessado via botão no dashboard do pos-compra.html
- `/blocked` → abre quando usuário tenta acessar site bloqueado (via safeBrowser.ts)

---

## Stack técnica

### Frontend
| Tecnologia | Versão | Uso |
|---|---|---|
| React + Vite + TypeScript | 18.3 / 5.4 / 5.8 | Base do projeto |
| Tailwind CSS | 3.4 | Utilitários (pouco usado — maioria inline styles) |
| shadcn/ui | — | Componentes UI (accordion, dialog, toast, etc.) |
| Framer Motion | instalado | Animações na tela Intro |
| React Router DOM | 6.30 | Navegação entre rotas React |
| React Query | 5.83 | Presente mas pouco usado |

### Backend / Serviços
| Tecnologia | Uso |
|---|---|
| Supabase Auth | Login opcional (email + password) |
| Supabase PostgreSQL | Perfil e triggers do usuário (opcional) |
| Supabase Edge Functions | Webhook RevenueCat (`supabase/functions/revenuecat-webhook/`) |
| RevenueCat | Pagamentos in-app (iOS + Android) — só funciona em plataforma nativa |
| @capacitor/preferences | Persistência local nativa (onboarding data) |

### Mobile
| Tecnologia | Status |
|---|---|
| Capacitor.js 8 | Configurado. Pastas `android/` e `ios/` existem na raiz |
| appId | `com.rebootapp.app` |
| webDir | `dist` |
| androidScheme + iosScheme | `https` |

---

## Estrutura de arquivos

### Raiz
```
capacitor.config.ts     — config do Capacitor (appId, webDir, schemes)
index.html              — entry point do Vite
.env                    — variáveis de ambiente (não commitar)
.env.example            — modelo das variáveis necessárias
android/                — projeto Android nativo (gerado pelo Capacitor)
ios/                    — projeto iOS nativo (gerado pelo Capacitor)
dist/                   — build compilado (gerado por npm run build)
supabase/functions/
  revenuecat-webhook/   — Edge Function que recebe eventos do RevenueCat
```

### src/pages/
```
Intro.tsx           — splash screen animado (entry point do React, rota "/")
                      verifica setupComplete; se false → pre-compra.html imediatamente
                      se true → animação ~9.4s → pos-compra.html
Dashboard.tsx       — intermediário pós-login: verifica setup → redireciona
                      sem setup → pre-compra.html | com setup → pos-compra.html
Auth.tsx            — login / cadastro / reset senha com Supabase Auth
                      após autenticar → navega para /dashboard
Onboarding.tsx      — 5 passos pós-compra: nome, motivos, gatilhos, meta, resumo
                      salva em @capacitor/preferences + Supabase (silencioso)
                      ao concluir → window.location.href = '/pos-compra.html'
BlockScreen.tsx     — tela de bloqueio ao tentar acessar site proibido
                      mostra streak, modal de respiração box, modal de motivos
BlockerConfig.tsx   — gerenciar lista de sites bloqueados (toggle + adicionar/remover)
Paywall.tsx         — página de compra (EXISTE mas não tem rota ativa no App.tsx)
NotFound.tsx        — página 404
Index.tsx           — arquivo legado (não tem rota ativa)
```

### src/components/
```
AppShell.tsx            — container visual compartilhado para páginas React
                          aurora animada (lerp RGB) + 300 estrelas canvas
                          browser: 390×844px, border-radius 40px, border #1a1a2e
                          nativo: full-screen sem borda (via CSS vars + .capacitor-native)
                          prop centered: centraliza verticalmente (Auth, BlockScreen)
AnimatedTextCycle.tsx   — cicla palavras com fade+blur (usado no Intro)
ProtectedRoute.tsx      — HOC Supabase auth (EXISTE mas não está em uso no App.tsx)
NavLink.tsx             — componente de link de navegação
ui/                     — 40+ componentes shadcn/ui
```

### src/lib/
```
runtimeState.ts   — estado principal do app em localStorage ("reboot_state")
                    interface RuntimeState: screen, user{nome, avatar, diasObjetivo,
                    motivos, dataInicio, streak}, checkins[], journal[], recaídas[],
                    licoes{}, licoesStreak, setupComplete, blockedSites[], blockerActive
                    funções: loadRuntimeState(), saveRuntimeState(), patchUserRuntimeState()
                    getCurrentStreakFromStartDate()

localStore.ts     — wrapper para @capacitor/preferences
                    saveOnboardingData() / loadLocalData()
                    chaves: reboot_name, reboot_goal_days, reboot_motivations,
                            reboot_triggers, reboot_onboarding_done

purchases.ts      — integração RevenueCat
                    initPurchasesAnonymous() — antes do login
                    initPurchases(userId)    — após login
                    checkProStatus()         — verifica entitlement 'pro'
                    purchasePro('annual'|'lifetime') — executa compra
                    restorePurchases()       — restaura compras anteriores
                    SEMPRE verificar Capacitor.isNativePlatform() antes de chamar

supabase.ts       — createClient com VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY

safeBrowser.ts    — abre URLs verificando lista de bloqueio
                    DEFAULT_BLOCKED_SITES: 11 domínios (porn + OnlyFans)
                    openSafe(url): bloqueia e registra em blockedAttempts, ou abre via Browser.open()
```

### public/
```
pre-compra.html   — landing page + quiz + paywall (~1600 linhas, HTML estático)
                    usa GSAP para animações
                    CTA (browser/demo) → /onboarding direto
                    CTA (nativo) → fluxo RevenueCat → /onboarding (ou /onboarding em fallback)
                    iniciarCompra(): erro não-cancelamento no nativo → console.warn + /onboarding
                    NÃO depende do React

pos-compra.html   — dashboard principal do app (~6600 linhas, HTML+JS standalone)
                    funcionalidades: streak, check-in diário, journal, lições,
                    registro de recaída, avatar, bloqueador (visual), configurações
                    estado em localStorage key "reboot_state"
                    lê bridge sessionStorage "reboot_user_data" no initApp() e apaga
                    boot blindado: createIconsSafe(), normalização de screen inválido,
                    fallback pós-boot para dashboard
                    reset dev: long press 3s no logo → limpa localStorage + sessionStorage
                    + @capacitor/preferences → redireciona para /
                    NÃO depende do React — vanilla JS puro
```

---

## Rotas existentes (App.tsx)

| Rota | Componente | Descrição |
|---|---|---|
| `/` | `Intro` | Splash screen — entry point do app |
| `/dashboard` | `Dashboard` | Intermediário pós-login |
| `/auth` | `Auth` | Login / cadastro / reset senha |
| `/onboarding` | `Onboarding` | Setup pós-compra (5 passos) |
| `/blocked` | `BlockScreen` | Tela de bloqueio de site |
| `/blocker-config` | `BlockerConfig` | Gerenciador de sites bloqueados |
| `*` | `NotFound` | 404 |

---

## Onde os dados são salvos

### localStorage — `reboot_state`
Estado completo do app. Gerenciado por `runtimeState.ts`.
Contém: nome, streak, dataInicio, checkins[], journal[], recaídas[], lições{},
motivos[], diasObjetivo, setupComplete, blockedSites[], blockerActive.
Lido diretamente pelo pos-compra.html via `loadState()` / `saveState()`.

### @capacitor/preferences (nativo iOS/Android)
Dados do onboarding. Gerenciado por `localStore.ts`.
- `reboot_onboarding_done` → boolean
- `reboot_name` → string
- `reboot_goal_days` → number
- `reboot_motivations` → JSON string[]
- `reboot_triggers` → JSON {label, emoji}[]

### sessionStorage — `reboot_user_data` (bridge temporário)
Passagem única de dados do React (Onboarding/Dashboard) para pos-compra.html.
Lido no `initApp()` do pos-compra.html e removido imediatamente via `sessionStorage.removeItem()`.

### Supabase (opcional)
Tabela `profiles`: id, nome, plan, onboarding_done, goal_days, motivations[].
Tabela `triggers`: user_id, label, emoji.
Sync ocorre no Onboarding.tsx se houver sessão ativa. Nunca obrigatório.

---

## Design System

### Cores
```
Fundo principal:  #020617
Fundo secundário: #06091A / #0C1230
Cards:            #0F1838 / #151F45
Azul:             #3D8BFF
Ciano:            #00D4FF
Roxo:             #8A2BE2 / #8B5CF6
Ouro:             #FBBF24
Texto muted:      #7A8BB5
```

### Tipografia
```
Títulos: Syne 800 (Google Fonts)
Corpo:   DM Sans 400/500/700 (Google Fonts)
Logo:    "Reboot" branco + "." em #00D4FF, Syne 800, letter-spacing -0.5px
```

### Container mobile (AppShell + Intro)
```
Browser:        maxWidth 390px | maxHeight 844px | borderRadius 40px | border 8px solid #1a1a2e
Android nativo: width 100% | height 100% | borderRadius 0 | border none | boxShadow none
background: #020617
```

#### Como o layout nativo funciona
`src/main.tsx` detecta `Capacitor.isNativePlatform()` **antes** do React montar e adiciona
as classes `.capacitor-native` (e `.capacitor-android` / `.capacitor-ios`) ao `<html>`.
`AppShell.tsx`, `Intro.tsx` e `Onboarding.tsx` leem essas classes via CSS custom properties
(`var(--reboot-shell-max-width)`, `var(--reboot-shell-radius)`, etc.) para alternar entre
o container 390px (browser) e full-screen (nativo).
`pre-compra.html` e `pos-compra.html` têm o mesmo script de detecção inline no `<body>` e
a regra CSS `html.is-native .app-container { max-width: 100%; border-radius: 0; ... }`.

---

## Variáveis de ambiente necessárias (.env)

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_REVENUECAT_KEY_IOS=
VITE_REVENUECAT_KEY_ANDROID=
```

---

## Regras obrigatórias

- **Conta é opcional** — app deve funcionar 100% offline, sem Supabase
- **Estado local via runtimeState.ts** — não criar novas chaves avulsas no localStorage
- **RevenueCat sempre dentro de `Capacitor.isNativePlatform()`** — SDK não funciona no browser
- **Novos componentes** → `src/components/` | **Novas páginas** → `src/pages/`
- **Seguir o visual do AppShell.tsx** — aurora + estrelas + container 390px
- **Logo sempre** `Reboot.` com ponto em #00D4FF, Syne 800, letter-spacing -0.5px
- **pos-compra.html e pre-compra.html são standalone** — comunicação com React só via sessionStorage (unidirecional, bridge temporário)
- **Pedir aprovação** antes de modificar arquivos existentes que não foram explicitamente pedidos

---

## Pendências para lançamento

### Build e distribuição
```bash
npm run build
npx cap sync
npx cap open android   # abre Android Studio para gerar .aab
npx cap open ios       # abre Xcode para gerar .ipa (só macOS)
```

### RevenueCat (configurar antes de publicar)
1. Criar projeto em app.revenuecat.com → bundle ID `com.rebootapp.app`
2. Criar entitlement `pro`, produtos anual + lifetime nas lojas
3. Vincular ao Offering default (packages: Annual, Lifetime)
4. Pegar API Keys → `.env` (VITE_REVENUECAT_KEY_IOS e _ANDROID)
5. Configurar webhook: URL da Edge Function revenuecat-webhook no dashboard do RevenueCat

### Supabase Edge Function
```bash
npx supabase login
npx supabase link --project-ref pkiwagbjwhxxatwiwogf
npx supabase functions deploy revenuecat-webhook
# Adicionar secrets: REVENUECAT_WEBHOOK_SECRET + SUPABASE_SERVICE_ROLE_KEY
```

### Assets e store listing
- Ícone do app (iOS 1024×1024, Android adaptive icon)
- Screenshots para App Store e Google Play
- Política de privacidade e termos de uso (obrigatório pelas lojas)
- Certificados: iOS provisioning profile, Android keystore

### Testes automatizados
```bash
npm run test          # 30 testes passando (vitest + jsdom)
```
Arquivo principal: `src/test/fluxo.test.ts` — cobre runtimeState, streak,
check-in, recaída e persistência.

---

## Histórico de correções recentes

| Data | Arquivo | Correção |
|------|---------|----------|
| 2026-03 | `Intro.tsx` | Splash mínimo `Reboot.` substitui `return null` — elimina tela preta no cold start |
| 2026-03 | `purchases.ts` | Guard de API key vazia — SDK não inicializa sem chave configurada |
| 2026-03 | `Intro.tsx` | `Promise.race` com timeout 3s/5s no RevenueCat — SDK travado não bloqueia fluxo |
| 2026-03 | `pre-compra.html` | `iniciarCompra()`: sem produtos no RevenueCat → redireciona para /onboarding em vez de mostrar erro |
| 2026-03 | `pre-compra.html` | `iniciarCompra()`: qualquer erro não-cancelamento no nativo → console.warn + /onboarding |
| 2026-03 | `AppShell.tsx` + `Intro.tsx` | Container full-screen no Android nativo via classe `.capacitor-native` + CSS vars |
| 2026-03 | `pre-compra.html` + `pos-compra.html` | Script de detecção nativa + `html.is-native .app-container` sem borda |
| 2026-03 | `pos-compra.html` | Boot blindado: `createIconsSafe()`, normalização de `screen` inválido, fallback para dashboard |
| 2026-03 | `pos-compra.html` | Reset dev: long press 3s no logo → limpa todo o storage e reinicia |
| 2026-03 | `AndroidManifest.xml` | `windowSoftInputMode="adjustResize"` — teclado não sobrepõe inputs |
| 2026-03 | `pre-compra.html` + `pos-compra.html` | `-webkit-tap-highlight-color: transparent` + `user-select: none` — elimina highlight azulado no Android |

---

## Problemas conhecidos

- **Paywall.tsx** existe mas não tem rota no App.tsx. O paywall real está no pre-compra.html.
- **ProtectedRoute.tsx** existe mas não está em uso — nenhuma rota em App.tsx é protegida.
- **Index.tsx** existe em pages mas não tem rota.
- **Toggle "Proteção Ativa"** no pos-compra.html é puramente visual — não bloqueia nada. O bloqueio real ocorre via `safeBrowser.ts` quando links são abertos pelo app nativo. (Intencional — fase futura.)
- **Streak** é calculado por `dataInicio` no localStorage — limpar dados do browser zera o progresso.
- **Sem sync automático** entre localStorage (pos-compra.html) e Supabase — sync ocorre apenas no Onboarding ou manualmente.
- **pre-compra.html usa GSAP** enquanto o restante usa Framer Motion — duas libs de animação no projeto.
- **Fonte Syne** carregada via Google Fonts em múltiplos lugares (AppShell, Intro, pos-compra.html, pre-compra.html) — considerar self-host para performance nativa.

---

## currentDate
Today's date is 2026-03-14.
