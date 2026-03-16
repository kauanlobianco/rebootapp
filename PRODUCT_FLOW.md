# PRODUCT FLOW

## 1. High-Level Flow

The app is implemented as a hybrid flow:

- React/Vite is the technical entry point: `src/main.tsx` mounts `src/App.tsx`.
- The practical product flow is split between:
  - React pages for boot bridging, auth, onboarding, sync/backup, blocker config, blocked screen, and logout.
  - Legacy HTML apps in `public/pre-compra.html` and `public/pos-compra.html` for the pre-purchase funnel and the main post-purchase app.

Real user journey implemented today:

1. App opens at `/` -> `src/pages/Intro.tsx`.
2. If setup is incomplete, the user is redirected to `public/pre-compra.html`.
3. In `pre-compra.html`, the user goes through:
   - landing
   - 13-question quiz
   - loading screen
   - identity capture
   - symptoms selection
   - diagnosis
   - pain carousel
   - solution carousel
   - social proof
   - personalized plan preview
   - custom plan
   - paywall / plan selection
4. Purchase CTA always ends by sending the user to `/onboarding` in the current implementation.
5. Onboarding saves local data and optionally writes profile/triggers to Supabase if logged in, then redirects to `public/pos-compra.html`.
6. `pos-compra.html` is the actual daily-use app:
   - dashboard
   - daily check-in
   - panic/emergency flow
   - relapse flow
   - analytics
   - journal/history
   - library and games
   - blocker
   - settings/account/backup

## 2. First Launch Experience

Entry behavior is handled in `src/pages/Intro.tsx`.

First-open logic:

- `Intro` loads `reboot_state` via `loadRuntimeState()` from `src/lib/runtimeState.ts`.
- If `setupComplete` is false, it tries a compatibility fallback from Capacitor `Preferences` via `loadLocalData()` from `src/lib/localStore.ts`.
- If the app still looks unset up:
  - on native, it best-effort initializes anonymous RevenueCat via `initPurchasesAnonymous()`
  - then redirects to `/pre-compra.html`

Returning-user logic:

- If setup is already complete, `Intro` plays the splash animation.
- In the background, if the user is logged in on native, it initializes RevenueCat with `initPurchases(user.id)`.
- After the intro animation it redirects to `/pos-compra.html`.

Local data involved:

- `localStorage.reboot_state`
- Capacitor `Preferences` keys:
  - `reboot_onboarding_done`
  - `reboot_name`
  - `reboot_goal_days`
  - `reboot_motivations`
  - `reboot_triggers`

## 3. Pre-Purchase Funnel

The full funnel lives in `public/pre-compra.html`.

State stored during funnel:

- Session-only state in `sessionStorage` via `saveState()` / `loadState()`
- Structure:
  - `screen`
  - `quiz.respostas`
  - `quiz.currentQ`
  - `quiz.score`
  - `user.nome`
  - `user.idade`
  - `user.genero`
  - `sintomas`

Implemented flow:

1. `landing`
   - CTA: `navigate('quiz')`
   - Also exposes `Entrar em conta` -> `/auth?mode=login&loginOnly=1`

2. `quiz`
   - 13 questions in `quizData`
   - Answers accumulate points
   - Final step calls `finishQuiz()` -> `navigate('loading')`

3. `loading`
   - Simulated diagnostic loading
   - `startLoadingAnimation()` ends at `navigate('identity')`

4. `identity`
   - Captures name and age
   - `submitIdentity()` saves to session state -> `navigate('symptoms')`

5. `symptoms`
   - User selects symptoms from predefined lists
   - CTA: `navigate('diagnostico')`

6. `diagnostico`
   - Uses quiz score to render risk language
   - CTA: `navigate('carousel-pain')`

7. `carousel-pain`
   - Swipeable pain/problem slides
   - `initSlider('pain', 4, 'carousel-solution')`

8. `carousel-solution`
   - Swipeable solution slides
   - `initSlider('sol', 4, 'social-proof')`

9. `social-proof`
   - Media logos and testimonials/social proof
   - CTA: `navigate('plan-preview')`

10. `plan-preview`
   - Personalized future date preview
   - CTA: `navigate('custom-plan')`

11. `custom-plan`
   - Personalized plan summary and roadmap
   - CTA: `navigate('choose-plan')`

12. `choose-plan`
   - Actual paywall screen
   - User picks `annual` or `lifetime`
   - CTA: `iniciarCompra(this)`

Important implementation note:

- The pre-purchase funnel is real and implemented.
- It is not tied to a hard entitlement gate before onboarding. The current code always routes to onboarding after the purchase CTA path, even on purchase failure or non-native environments.

## 4. Purchase Logic

Purchase code exists in two places:

- `public/pre-compra.html` for the funnel CTA
- `src/lib/purchases.ts` for shared RevenueCat helpers

How purchase is determined:

- Native only: RevenueCat Capacitor plugin is used.
- `iniciarCompra()` in `pre-compra.html` fetches current offerings and chooses:
  - annual package when selected plan is `annual`
  - lifetime package when selected plan is `lifetime`
- It checks whether entitlement `pro` is active after purchase.

What happens after purchase CTA:

- If offerings are missing: store `reboot_precompra_nome` in `sessionStorage` -> redirect to `/onboarding`
- If purchase succeeds and `pro` entitlement exists: store name -> `/onboarding`
- If purchase succeeds without entitlement: still store name -> `/onboarding`
- If purchase throws an error other than explicit cancellation: still store name -> `/onboarding`
- If running on web / non-native: store name -> `/onboarding`
- Only explicit cancellation keeps the user on the paywall and shows an inline error

Shared purchase helpers in `src/lib/purchases.ts`:

- `initPurchasesAnonymous()`
- `initPurchases(userId)`
- `checkProStatus()`
- `purchasePro(packageId)`
- `restorePurchases()`

Remote effects:

- `purchasePro()` updates `profiles.plan = 'pro'` for the logged-in user
- `restorePurchases()` updates `profiles.plan` to `pro` or `free`
- Supabase Edge Function exists at `supabase/functions/revenuecat-webhook/index.ts`, indicating intended server-side RevenueCat sync support

Real product behavior today:

- Purchase exists, but onboarding is not strictly gated behind confirmed purchase.
- The app behaves more like "paywall + purchase attempt + continue to onboarding" than a hard entitlement wall.

## 5. Onboarding Flow

Primary onboarding route: `src/pages/Onboarding.tsx`.

Steps implemented:

1. Welcome / name
   - Prefills from `sessionStorage.reboot_precompra_nome` if present

2. Motivations
   - User selects at least one predefined motivation
   - Optional custom motivation

3. Triggers
   - User selects suggested triggers and/or adds custom ones

4. Goal days
   - 5, 10, 15, or 30 days

5. Summary
   - User confirms and saves

What `handleFinish()` stores locally:

- Capacitor `Preferences` via `saveOnboardingData()`:
  - name
  - goalDays
  - motivations
  - triggers
  - onboarding flag
- `localStorage.reboot_state` via `saveRuntimeState()`:
  - `setupComplete = true`
  - `screen = 'dashboard'`
  - `user.nome`
  - `user.motivos`
  - `user.diasObjetivo`
  - `user.dataInicio` if absent, set to current timestamp

What it stores remotely if logged in:

- Supabase `profiles` upsert:
  - `id`
  - `motivations`
  - `onboarding_done = true`
  - `goal_days`
- Supabase `triggers` insert:
  - `user_id`
  - `label`
  - `emoji`

Next transition:

- Redirects to `/pos-compra.html`

Important note:

- `src/components/ProtectedRoute.tsx` exists and checks `profiles.onboarding_done`, but it is not used in `src/App.tsx`. Onboarding enforcement is currently done by redirects in `Intro`, `Dashboard`, and `pos-compra.html`, not by route protection.

## 6. Core Dashboard Experience

The real dashboard lives in `public/pos-compra.html`.

Boot logic:

- `initApp()` loads `localStorage.reboot_state`
- If `sessionStorage.reboot_user_data` exists, it merges profile data into `appState`
- If `setupComplete` is false, it redirects to `/onboarding`
- If saved screen is invalid or still `setup`, it falls back to `dashboard`

Main persisted app state (`DEFAULT_STATE`):

- `screen`
- `user`
  - `nome`
  - `avatar`
  - `diasObjetivo`
  - `motivos`
  - `dataInicio`
  - `streak`
- `checkins`
- `journal`
- `recaidas`
- `licoes`
- `licoesStreak`
- `setupComplete`
- `debugDayOffset`

### Streak

Implemented in:

- `calcularStreak()`
- `updateDashboard()`

Logic:

- Streak is derived from `user.dataInicio`
- It is not based on consecutive check-ins
- Formula is day difference between `dataInicio` and current day
- `updateDashboard()` recalculates it on dashboard load and writes it back to state

### Daily check-in

Implemented in:

- `renderCheckinCTA()`
- `hasCheckinToday()`
- `initCheckin()`
- `handleGerarEstrategia()`
- `closeStrategyModalAndSave()`
- `goToPanicFromStrategy()`

Rules:

- Only one check-in per calendar day
- `hasCheckinToday()` checks the last check-in date

Check-in fields saved:

- `data`
- `fissura`
- `estadoMental`
- `gatilhos`
- `notas`

Flow:

1. Dashboard CTA opens `checkin`
2. User sets craving level, mental state, triggers, notes
3. CTA generates a recommended strategy
4. User either:
   - closes modal and saves check-in -> returns to dashboard
   - goes to panic mode, which also saves the check-in first

### Panic / emergency flow

Implemented in:

- `initPanic()`
- `stopPanic()`

Features:

- Rotating flashcards using saved motivations
- Guided breathing cycle
- 5-minute timer
- This is reachable from the main app and from high-craving check-in recommendations

### Relapse logging

Implemented in:

- `initRelapseStep1()`
- `initRelapseStep2()`
- relapse confirmation logic around lines 5791+
- `saveRelapseJournal()`
- `dismissRelapseCard()`
- `openLatestRelapseJournal()`

Flow:

1. User opens relapse step 1
2. Step 2 shows summary using current streak and current goal
3. User chooses a new goal and can enter a cause
4. On confirm:
   - append a new item to `appState.recaidas`
   - reset `user.dataInicio` to now
   - reset `user.streak = 0`
   - replace `user.diasObjetivo` with the new goal
   - save state
   - prefill a relapse journal entry
   - navigate to `relapse-step3`
5. If the relapse journal is saved:
   - add a journal entry with `tipo = 'recaida'`
   - return to dashboard
   - show a top toast that streak was restarted

Dashboard relapse surfacing:

- Recent relapse card can be dismissed
- Dismiss marks the latest relapse as `visualizado = true`

## 7. Analytics Section

Analytics is implemented in `public/pos-compra.html` via `renderAnalytics()`.

Access conditions:

- Analytics exists as a screen in the main app
- Graphs are soft-gated until the user has at least 3 unique check-in days

Data sources:

- `appState.checkins`
- `appState.recaidas`

Metrics rendered:

- recovery score gauge
- trend/insight text
- check-in count in selected period
- relapse count in selected period
- craving trend / heatmap views
- dominant trigger and behavioral patterns

Real logic details:

- Recovery score is derived from recent check-ins, not from streak directly.
- Relapse count is period-filtered from `recaidas`.
- Heatmap days are colored from check-in intensity and marked with `✕` when a relapse happened that day.

## 8. Library Section

Library is implemented in `public/pos-compra.html`.

Main library screen:

- `renderLibrary()`
- `drawLessonPath()`
- `switchLibraryTab(tab)`

Tabs implemented:

- `Lições`
- `Games`

Lessons:

- Backed by `licoesData`
- Current lessons implemented:
  1. "O que está acontecendo com você" (`leitura`)
  2. "Teste seus conhecimentos" (`quiz`)
  3. "Seu plano de ação" (`leitura`)

Lesson progression logic:

- Lesson 1 is available immediately
- Later lessons unlock only when previous lesson is complete
- Completing a lesson:
  - sets `appState.licoes[id].concluida = true`
  - sets `dataConclusao`
  - increments `appState.licoesStreak`
  - persists state

Constraint:

- `isLessonDoneToday()` prevents more than one lesson completion per day from counting toward the lesson streak flow

Games:

- Games exist and are started from screen hooks in navigation
- Included game screens referenced in navigation:
  - `game-memory`
  - `game-find-play`
  - `game-scramble`
  - `game-breathe`
  - `game-stroop-play`
  - `game-math-play`
  - `game-eco-play`
  - `game-rastros-play`

## 9. Session and Device Lock Logic

This logic is implemented across:

- `src/pages/Auth.tsx`
- `src/pages/SyncBackup.tsx`
- `src/pages/Logout.tsx`
- `src/lib/deviceAccess.ts`
- `public/pos-compra.html`

### Login and signup

Auth page:

- `Auth.tsx` supports:
  - signup
  - login
  - password reset

On successful login/signup:

1. Supabase auth succeeds
2. `claimDeviceAccess(userId, { source })` runs
3. If denied:
   - user is signed out locally
   - error is shown
4. If allowed:
   - user is redirected to `/sync-backup`

### Device restriction model

Device lock implementation in `src/lib/deviceAccess.ts`:

- Each install gets a local `reboot_install_id`
- Each install also stores a device label
- Device lock is stored remotely in Supabase `triggers` table using special rows:
  - `label = "__device_lock__::<installId>::<expiresAt>"`
  - `emoji = device label`

Rules:

- Only one active device lock per account is allowed at a time
- Lease duration is 90 seconds
- If another device has an unexpired lock, access is denied with:
  - "Esta conta ja esta vinculada a outro dispositivo..."

### Session heartbeat / ownership

Post-login session maintenance is driven from `public/pos-compra.html`:

- `ensureSessionLeaseHeartbeat()` starts a 30-second heartbeat
- Heartbeat loads `/sync-backup?background=1&mode=lease-only` in a hidden iframe
- Additional lease refresh happens on:
  - window focus
  - tab visible
  - network reconnect

If heartbeat fails with:

- `device-conflict`
- `missing-session`

Then `clearStoredAccountAccess()` removes local account linkage and shows a toast.

### Logout

Logout flow:

1. HTML app calls `beginLogout()`
2. Sets `localStorage.reboot_logout_in_progress = '1'`
3. Redirects to `/logout`
4. `src/pages/Logout.tsx`:
   - finds user id
   - retries `releaseDeviceAccess()`
   - signs out global + local from Supabase
   - clears Supabase auth storage
   - clears `localStorage`
   - clears `sessionStorage`
   - clears Capacitor `Preferences`
   - preserves and restores install identity so device identity survives logout
   - clears `reboot_account`
   - redirects to `/`

## 10. Data Persistence

### Local

Stored in `localStorage`:

- `reboot_state`
  - source of truth for main app runtime state
- `blockerActive`
  - legacy blocker flag
- `reboot_account`
  - `{ email, userId, lastBackupAt }`
- `reboot_install_id`
- `reboot_install_label`
- `reboot_logout_in_progress`
- Supabase auth keys (`sb-...`) while logged in

Stored in `sessionStorage`:

- Pre-purchase funnel state in `pre-compra.html`
- `reboot_precompra_nome`
- `reboot_user_data` bridge payload
- `reboot_autosync_done`

Stored in Capacitor `Preferences`:

- onboarding done flag
- name
- goal days
- motivations
- triggers

### Remote

Supabase auth:

- session and user identity

Supabase `profiles`:

- `id`
- `goal_days`
- `motivations`
- `onboarding_done`
- `backup_state`
- `last_backup_at`
- `plan` in purchase flows

Supabase `triggers`:

- normal onboarding trigger rows
- device-lock pseudo-trigger rows

### Synced

Backup/sync is handled by `src/lib/syncService.ts` and `src/pages/SyncBackup.tsx`.

Upload behavior:

- Uploads the whole app snapshot into `profiles.backup_state`
- Includes:
  - runtime state
  - onboarding snapshot
  - check-ins
  - journal
  - relapses
  - lessons
  - blocker settings
  - blocked attempts

Download/merge behavior:

- If local app is effectively empty, remote state restores fully
- If local app already has data:
  - arrays are merged by identity/date
  - the user profile with the stronger streak wins
  - onboarding data and triggers are merged

Background sync behavior:

- `saveState()` in `pos-compra.html` queues a background upload iframe when a logged-in account exists
- Settings screen also supports manual backup via `/sync-backup`
- Startup schedules auto-sync behavior when backup is stale

## 11. State Diagram (Textual)

Main states actually implemented:

- `first_open`
  - no `setupComplete` in `reboot_state`
  - `/` redirects to `/pre-compra.html`

- `pre_purchase`
  - `landing`
  - `quiz`
  - `loading`
  - `identity`
  - `symptoms`
  - `diagnostico`
  - `carousel-pain`
  - `carousel-solution`
  - `social-proof`
  - `plan-preview`
  - `custom-plan`
  - `choose-plan`

- `purchase_attempted`
  - triggered by `iniciarCompra()`
  - native purchase is attempted if possible
  - in practice most branches continue to onboarding

- `purchased_not_onboarded`
  - not enforced as a durable separate state in storage
  - represented by redirect into `/onboarding`

- `onboarding_in_progress`
  - `src/pages/Onboarding.tsx` steps 1-5

- `onboarded_active_user`
  - `setupComplete = true`
  - `public/pos-compra.html`
  - usually lands on `dashboard`

- `daily_checkin_pending`
  - dashboard with no check-in today

- `daily_checkin_complete`
  - dashboard with check-in already saved for current day

- `panic_mode`
  - `panic` screen

- `relapse_registered`
  - a new item exists in `recaidas`
  - `dataInicio` reset
  - optional relapse journal entry added

- `analytics_view`
  - `analytics` screen

- `library_view`
  - `library` screen

- `blocker_view`
  - blocker screen in `pos-compra.html`
  - or `src/pages/BlockerConfig.tsx` for custom domain config

- `blocked_screen`
  - `src/pages/BlockScreen.tsx`

- `logged_in_with_backup`
  - `reboot_account` exists
  - background sync and device lease heartbeat active

- `session_conflict`
  - device lock denied in auth/sync/heartbeat
  - local account linkage cleared

- `logged_out`
  - after `/logout` finishes

Primary transitions:

- `first_open` -> `pre_purchase`
- `pre_purchase` -> `purchase_attempted`
- `purchase_attempted` -> `onboarding_in_progress`
- `onboarding_in_progress` -> `onboarded_active_user`
- `onboarded_active_user` -> `daily_checkin_pending`
- `daily_checkin_pending` -> `daily_checkin_complete`
- `daily_checkin_complete` -> `analytics_view`
- `daily_checkin_complete` -> `library_view`
- `onboarded_active_user` -> `panic_mode`
- `onboarded_active_user` -> `relapse_registered`
- `logged_in_with_backup` -> `session_conflict` if device lease is lost
- `logged_in_with_backup` -> `logged_out` via `/logout`

## File Map

Core flow files:

- `src/main.tsx`
- `src/App.tsx`
- `src/pages/Intro.tsx`
- `public/pre-compra.html`
- `src/pages/Onboarding.tsx`
- `public/pos-compra.html`

Auth/session/sync:

- `src/pages/Auth.tsx`
- `src/pages/SyncBackup.tsx`
- `src/pages/Logout.tsx`
- `src/lib/deviceAccess.ts`
- `src/lib/syncService.ts`
- `src/lib/supabase.ts`

Persistence/helpers:

- `src/lib/runtimeState.ts`
- `src/lib/localStore.ts`
- `src/lib/purchases.ts`
- `src/lib/safeBrowser.ts`

Support screens:

- `src/pages/BlockScreen.tsx`
- `src/pages/BlockerConfig.tsx`
