# STATE MAP

## 1. Overview

This app behaves like a distributed state machine with three runtime layers:

- React/Vite routes in `src/`
- a pre-purchase HTML app in `public/pre-compra.html`
- a post-purchase HTML app in `public/pos-compra.html`

The same product state is often represented in multiple stores:

- `localStorage.reboot_state` for main runtime flow
- Capacitor `Preferences` for onboarding snapshot
- Supabase auth/session for account identity
- Supabase `profiles.backup_state` for remote backup
- Supabase `triggers` for both user triggers and device-session lock

Because of that hybrid architecture, the real application state machine is not centralized. It is spread across redirects, HTML screen ids, local persistence, and remote side effects.

## 2. Top-Level States

- `app_boot`
  - React app mounted, route resolved, initial state being inspected

- `first_open`
  - No usable local setup found, app not onboarded yet

- `intro_playing`
  - Returning user splash/intro animation before entering the main app

- `pre_purchase`
  - Session-scoped funnel in `public/pre-compra.html`

- `purchase_attempt`
  - RevenueCat purchase or pseudo-purchase branch from the paywall CTA

- `onboarding_in_progress`
  - 5-step onboarding in `src/pages/Onboarding.tsx`

- `active_user`
  - Onboarded user inside `public/pos-compra.html`

- `checkin_in_progress`
  - Daily check-in being filled before save

- `panic_mode`
  - Emergency support screen after check-in or direct navigation

- `relapse_in_progress`
  - Multi-step relapse flow before optional reflection save

- `relapse_saved`
  - Relapse registered, streak reset, optional relapse journal created

- `analytics_view`
  - Analytics screen using local check-ins and relapses

- `library_view`
  - Lessons and games screen

- `blocker_view`
  - Blocker management in HTML app or React config screen

- `backup_syncing`
  - Sync/restore/lease flow in `src/pages/SyncBackup.tsx`

- `session_conflict`
  - Device access denied or session lease lost

- `logout_in_progress`
  - Logout bridge state between HTML app and React logout page

- `logged_out`
  - Auth/session cleared and user returned to `/`

## 3. Detailed State Definitions

### Name
`app_boot`

Description:

- The app has mounted and is deciding whether to send the user into the pre-purchase funnel, onboarding, or the post-purchase app.

Entry conditions:

- Browser or native app loads `/`
- `src/main.tsx` mounts `src/App.tsx`

Data dependencies:

- Local:
  - `localStorage.reboot_state`
  - Capacitor `Preferences` onboarding keys
- Remote:
  - optional Supabase current user

Source files:

- `src/main.tsx`
- `src/App.tsx`
- `src/pages/Intro.tsx`

Exit transitions:

- `app_boot -> first_open`
- `app_boot -> intro_playing`

Side effects:

- Native CSS classes added to `html` and `body`
- `Intro` reads runtime state and may backfill from `Preferences`

---

### Name
`first_open`

Description:

- No usable onboarding/setup state is found.

Entry conditions:

- `loadRuntimeState().setupComplete === false`
- fallback from `loadLocalData()` does not reconstruct a complete state

Data dependencies:

- Local:
  - `reboot_state`
  - `reboot_onboarding_done`
  - `reboot_name`
  - `reboot_goal_days`
  - `reboot_motivations`
  - `reboot_triggers`
- Remote:
  - none required

Source files:

- `src/pages/Intro.tsx`
- `src/lib/runtimeState.ts`
- `src/lib/localStore.ts`
- `src/pages/Dashboard.tsx`

Exit transitions:

- `first_open -> pre_purchase`

Guards:

- If native, `initPurchasesAnonymous()` is attempted before redirect
- Failure to initialize purchases does not block the transition

Side effects:

- May reconstruct `reboot_state` from `Preferences`
- Redirects to `/pre-compra.html`

---

### Name
`intro_playing`

Description:

- Returning-user splash animation before entering the post-purchase app shell.

Entry conditions:

- `setupComplete === true` after local state resolution

Data dependencies:

- Local:
  - `reboot_state`
- Remote:
  - optional Supabase `auth.getUser()` for purchase init

Source files:

- `src/pages/Intro.tsx`

Exit transitions:

- `intro_playing -> active_user`

Guards:

- None beyond `setupComplete`

Side effects:

- On native, best-effort `initPurchases(user.id)` in background
- Timed redirect to `/pos-compra.html`

---

### Name
`pre_purchase`

Description:

- Session-based acquisition funnel in `public/pre-compra.html`.

Entry conditions:

- Redirect from `Intro` or `Dashboard`
- direct load of `/pre-compra.html`

Data dependencies:

- Local:
  - `sessionStorage` pre-purchase state
  - selected quiz answers
  - identity fields
  - selected symptoms
- Remote:
  - none required

Source files:

- `public/pre-compra.html`

Internal substates actually implemented:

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

Exit transitions:

- `pre_purchase -> purchase_attempt`
- `pre_purchase -> backup_syncing` via `/auth?mode=login&loginOnly=1`

Guards:

- Quiz progression guarded by question selection
- Identity form guarded by simple validation

Side effects:

- `saveState()` writes session-only funnel state
- named user data may later be bridged into onboarding via `reboot_precompra_nome`

---

### Name
`purchase_attempt`

Description:

- The paywall CTA has been triggered from `choose-plan`.

Entry conditions:

- User taps `Começar minha jornada hoje`
- `iniciarCompra()` called in `public/pre-compra.html`

Data dependencies:

- Local:
  - selected plan (`annual` or `lifetime`)
  - `appState.user.nome`
- Remote:
  - RevenueCat offerings and entitlement state on native
  - optional Supabase profile update through shared purchase helpers elsewhere

Source files:

- `public/pre-compra.html`
- `src/lib/purchases.ts`

Exit transitions:

- `purchase_attempt -> onboarding_in_progress`
- `purchase_attempt -> pre_purchase` on explicit cancellation

Guards:

- Native branch uses RevenueCat plugin if available
- If user cancels purchase, inline error is shown and no redirect happens

Side effects:

- Stores `sessionStorage.reboot_precompra_nome`
- On most branches redirects to `/onboarding`

Important real behavior:

- Purchase failure, missing offerings, non-native environment, and missing entitlement still allow onboarding.
- Current code implements a soft gate, not a hard purchased-only gate.

---

### Name
`onboarding_in_progress`

Description:

- React onboarding flow collecting motivations, triggers, and goal.

Entry conditions:

- Redirect from pre-purchase purchase attempt
- direct load of `/onboarding`
- redirect from `pos-compra.html` if `setupComplete` is missing

Data dependencies:

- Local:
  - `sessionStorage.reboot_precompra_nome`
  - `localStorage.reboot_state`
  - Capacitor `Preferences`
- Remote:
  - optional Supabase current user
  - optional `profiles` and `triggers` writes

Source files:

- `src/pages/Onboarding.tsx`
- `src/lib/localStore.ts`
- `src/lib/runtimeState.ts`

Internal substates:

- `step_1_name`
- `step_2_motivations`
- `step_3_triggers`
- `step_4_goal`
- `step_5_summary`

Exit transitions:

- `onboarding_in_progress -> active_user`
- `onboarding_in_progress -> onboarding_in_progress` on validation failures or save failure

Guards:

- Step 2 requires at least one selected motivation
- Save requires successful local write to `Preferences`

Side effects:

- Writes onboarding data to Capacitor `Preferences`
- Writes merged runtime state to `localStorage.reboot_state`
- Best-effort Supabase profile upsert and trigger insert if logged in
- Redirects to `/pos-compra.html`

---

### Name
`active_user`

Description:

- Main post-purchase app running inside `public/pos-compra.html`.

Entry conditions:

- Redirect from `Intro`
- redirect from onboarding
- direct load of `/pos-compra.html` with valid state

Data dependencies:

- Local:
  - `localStorage.reboot_state`
  - `localStorage.reboot_account`
  - `localStorage.blockerActive`
  - optional `sessionStorage.reboot_user_data`
- Remote:
  - optional active account/session for background sync and lease heartbeat

Source files:

- `public/pos-compra.html`

Substates reached via `appState.screen`:

- `dashboard`
- `checkin`
- `panic`
- `journal`
- `journal-new`
- `journal-view`
- `library`
- `analytics`
- `settings`
- `relapse-step1`
- `relapse-step2`
- `relapse-step3`
- `blocker`
- game screens

Exit transitions:

- `active_user -> checkin_in_progress`
- `active_user -> analytics_view`
- `active_user -> library_view`
- `active_user -> blocker_view`
- `active_user -> relapse_in_progress`
- `active_user -> logout_in_progress`
- `active_user -> session_conflict`

Guards:

- `initApp()` redirects to `/onboarding` if `setupComplete` is false
- invalid saved screen is rewritten to `dashboard`

Side effects:

- `saveState()` persists `reboot_state`
- background backup queued when account exists
- session lease heartbeat may start when account exists

---

### Name
`checkin_in_progress`

Description:

- User is completing the daily check-in form.

Entry conditions:

- Dashboard CTA to `checkin`
- navigation to `checkin` screen

Data dependencies:

- Local:
  - `appState.checkins`
  - in-memory `tempCheckinState`
- Remote:
  - none directly

Source files:

- `public/pos-compra.html`

Exit transitions:

- `checkin_in_progress -> active_user`
- `checkin_in_progress -> panic_mode`

Guards:

- `initCheckin()` blocks entry if `hasCheckinToday()` is true
- strategy generation requires `estadoMental`

Side effects:

- On save, appends a check-in object to `appState.checkins`
- Persists `reboot_state`
- May open emergency mode after saving the check-in first

---

### Name
`panic_mode`

Description:

- Emergency support screen for high-craving moments.

Entry conditions:

- direct navigation to `panic`
- transition from check-in strategy modal

Data dependencies:

- Local:
  - `appState.user.motivos`
  - panic in-memory timers and intervals
- Remote:
  - none

Source files:

- `public/pos-compra.html`

Exit transitions:

- `panic_mode -> active_user`

Guards:

- None; it is freely accessible after navigation

Side effects:

- Starts flashcard rotation
- Starts breathing loop
- Starts optional countdown timer
- `stopPanic()` clears timers on exit

---

### Name
`relapse_in_progress`

Description:

- Multi-step relapse flow before optional reflection save.

Entry conditions:

- User navigates to `relapse-step1`

Data dependencies:

- Local:
  - `appState.user.dataInicio`
  - `appState.user.diasObjetivo`
  - `appState.recaidas`
  - `appState.journal`
- Remote:
  - none directly

Source files:

- `public/pos-compra.html`

Internal substates:

- `relapse-step1`
- `relapse-step2`
- `relapse-step3`

Exit transitions:

- `relapse_in_progress -> relapse_saved`
- `relapse_in_progress -> active_user`

Guards:

- Step 2 derives current streak from `calcularStreak()`
- confirmation requires user selection of next goal but the flow defaults to 5 days

Side effects:

- Adds a relapse entry to `appState.recaidas`
- Resets `user.dataInicio`
- Resets `user.streak = 0`
- Replaces `user.diasObjetivo`
- Persists immediately before journal reflection step

---

### Name
`relapse_saved`

Description:

- A relapse has been persisted and the app has reset the active streak baseline.

Entry conditions:

- Relapse confirmation saved state changes

Data dependencies:

- Local:
  - `appState.recaidas`
  - `appState.user`
  - optional relapse journal entry in `appState.journal`
- Remote:
  - only later via backup

Source files:

- `public/pos-compra.html`

Exit transitions:

- `relapse_saved -> active_user`
- `relapse_saved -> journal view` when opening latest relapse journal

Guards:

- Reflection journal is optional; if content is empty the reset still already happened

Side effects:

- Saves relapse reflection as `tipo = 'recaida'` when content exists
- Shows top toast about streak reset

---

### Name
`analytics_view`

Description:

- Analytics screen over check-ins and relapses.

Entry conditions:

- navigation to `analytics`

Data dependencies:

- Local:
  - `appState.checkins`
  - `appState.recaidas`
  - selected analytics period
- Remote:
  - none directly

Source files:

- `public/pos-compra.html`

Exit transitions:

- `analytics_view -> active_user`

Guards:

- Full visual analytics are soft-gated until at least 3 unique check-in days exist

Side effects:

- Renders empty-state messaging instead of charts when data is insufficient

---

### Name
`library_view`

Description:

- Educational lessons and mini-games area.

Entry conditions:

- navigation to `library`

Data dependencies:

- Local:
  - `appState.licoes`
  - `appState.licoesStreak`
- Remote:
  - none directly

Source files:

- `public/pos-compra.html`

Exit transitions:

- `library_view -> active_user`
- `library_view -> game substate`

Guards:

- Lessons unlock sequentially
- lesson completion streak is limited by day through `isLessonDoneToday()`

Side effects:

- Completing a lesson marks it complete, timestamps it, increments `licoesStreak`, and saves state

---

### Name
`blocker_view`

Description:

- Site blocker state and configuration.

Entry conditions:

- navigation to HTML `blocker` screen
- route `/blocker-config`
- route `/blocked`

Data dependencies:

- Local:
  - `appState.blockedSites`
  - `blockerActive`
  - `blockedAttempts`
- Remote:
  - none directly

Source files:

- `public/pos-compra.html`
- `src/pages/BlockerConfig.tsx`
- `src/pages/BlockScreen.tsx`
- `src/lib/safeBrowser.ts`

Exit transitions:

- `blocker_view -> active_user`
- `blocker_view -> blocked_screen`

Guards:

- Native blocker activation requests VPN permission
- `openSafe()` only blocks when `blockerActive === true`

Side effects:

- Can start VPN with configured domains on native
- Can stop VPN on disable
- Blocked navigation appends to `blockedAttempts`

---

### Name
`backup_syncing`

Description:

- Account linking, restore, upload, or lease validation state in React sync screen.

Entry conditions:

- Redirect from login/signup to `/sync-backup`
- hidden iframe load from post-purchase app
- manual backup from settings

Data dependencies:

- Local:
  - `reboot_account`
  - `reboot_state`
  - onboarding `Preferences`
  - `reboot_logout_in_progress`
- Remote:
  - Supabase auth session
  - Supabase `profiles`
  - Supabase `triggers`

Source files:

- `src/pages/SyncBackup.tsx`
- `src/lib/syncService.ts`
- `src/lib/deviceAccess.ts`

Submodes:

- `full`
- `upload-only`
- `lease-only`
- `background`

Exit transitions:

- `backup_syncing -> active_user`
- `backup_syncing -> session_conflict`
- `backup_syncing -> active_user` with degraded behavior on error

Guards:

- If no authenticated user:
  - background mode reports `missing-session`
  - foreground mode redirects to `/pos-compra.html`
- Every sync mode calls `claimDeviceAccess()`

Side effects:

- Saves `reboot_account`
- May restore remote backup into local state
- May upload local state to remote backup
- Posts result to parent window in background iframe mode

---

### Name
`session_conflict`

Description:

- Account cannot be used on this device or session lease is lost.

Entry conditions:

- `claimDeviceAccess()` returns denied during auth
- sync or lease-only background iframe returns `device-conflict`
- background lease returns `missing-session`

Data dependencies:

- Local:
  - `reboot_install_id`
  - `reboot_account`
- Remote:
  - lock row in Supabase `triggers`

Source files:

- `src/lib/deviceAccess.ts`
- `src/pages/Auth.tsx`
- `src/pages/SyncBackup.tsx`
- `public/pos-compra.html`

Exit transitions:

- `session_conflict -> logged_out`
- `session_conflict -> backup_syncing` after user retries auth later

Guards:

- Conflict only blocks when remote lock is active and belongs to another install id
- expired remote lock is replaceable

Side effects:

- Auth path signs user out locally
- HTML app path clears stored account linkage and stops heartbeats

---

### Name
`logout_in_progress`

Description:

- Transitional state after user starts logout from the HTML app.

Entry conditions:

- User triggers logout in settings
- `beginLogout()` called

Data dependencies:

- Local:
  - `reboot_logout_in_progress`
  - `reboot_account`
  - preserved device identity
- Remote:
  - Supabase auth session
  - Supabase device lock row

Source files:

- `public/pos-compra.html`
- `src/pages/Logout.tsx`

Exit transitions:

- `logout_in_progress -> logged_out`

Guards:

- None once started

Side effects:

- Marks logout flag
- stops heartbeat and background sync iframes
- redirects to `/logout`
- releases device lock with retries
- signs out Supabase globally and locally
- clears local/session storage and `Preferences`
- preserves install identity across logout

---

### Name
`logged_out`

Description:

- All local auth/session/account state is cleared and the user is back at app entry.

Entry conditions:

- `Logout.tsx` finishes

Data dependencies:

- Local:
  - effectively empty state except preserved device identity
- Remote:
  - none required

Source files:

- `src/pages/Logout.tsx`

Exit transitions:

- `logged_out -> app_boot`

Side effects:

- `window.location.replace('/')`

## 4. Transition Map

`app_boot -> first_open`  
Condition: `setupComplete` missing after runtime + preferences fallback  
Side effects: maybe anonymous purchases init, redirect to `/pre-compra.html`

`app_boot -> intro_playing`  
Condition: `setupComplete === true`  
Side effects: optional `initPurchases(user.id)`, timed animation

`first_open -> pre_purchase`  
Condition: unresolved or empty onboarding/setup state  
Side effects: redirect to `/pre-compra.html`

`pre_purchase.landing -> pre_purchase.quiz`  
Condition: user taps quiz CTA  
Side effects: session funnel state saved

`pre_purchase.quiz -> pre_purchase.loading`  
Condition: last question answered  
Side effects: quiz score persisted

`pre_purchase.loading -> pre_purchase.identity`  
Condition: loading animation completes  
Side effects: none beyond screen change

`pre_purchase.identity -> pre_purchase.symptoms`  
Condition: valid name and age  
Side effects: identity persisted in session state

`pre_purchase.symptoms -> pre_purchase.diagnostico`  
Condition: user continues  
Side effects: symptom selections persisted

`pre_purchase.diagnostico -> pre_purchase.carousel-pain`  
Condition: CTA tapped  
Side effects: none beyond screen change

`pre_purchase.carousel-pain -> pre_purchase.carousel-solution`  
Condition: slider reaches end  
Side effects: none

`pre_purchase.carousel-solution -> pre_purchase.social-proof`  
Condition: slider reaches end  
Side effects: none

`pre_purchase.social-proof -> pre_purchase.plan-preview`  
Condition: CTA tapped  
Side effects: none

`pre_purchase.plan-preview -> pre_purchase.custom-plan`  
Condition: pass tapped  
Side effects: none

`pre_purchase.custom-plan -> pre_purchase.choose-plan`  
Condition: CTA tapped  
Side effects: none

`pre_purchase.choose-plan -> purchase_attempt`  
Condition: paywall CTA tapped  
Side effects: RevenueCat/native purchase path may start

`purchase_attempt -> onboarding_in_progress`  
Condition: almost every branch except explicit cancellation  
Side effects: `reboot_precompra_nome` stored, redirect to `/onboarding`

`purchase_attempt -> pre_purchase.choose-plan`  
Condition: explicit purchase cancellation  
Side effects: inline error rendered

`pre_purchase -> backup_syncing`  
Condition: user taps login link on landing  
Side effects: navigates to `/auth?mode=login&loginOnly=1`

`backup_syncing -> active_user`  
Condition: sync success, restore success, upload-only success, or foreground missing session fallback  
Side effects: `reboot_account` updated, optional restore, optional upload, redirect to `/pos-compra.html`

`backup_syncing -> session_conflict`  
Condition: `claimDeviceAccess()` denied or background lease reports device conflict  
Side effects: sign out local session, parent notified, account link may be cleared

`onboarding_in_progress -> active_user`  
Condition: local onboarding save succeeds  
Side effects: writes `Preferences`, writes `reboot_state`, optional Supabase writes, redirect to `/pos-compra.html`

`active_user -> checkin_in_progress`  
Condition: user opens check-in and `hasCheckinToday()` is false  
Side effects: temp check-in state reset

`checkin_in_progress -> active_user`  
Condition: user saves after strategy modal  
Side effects: new check-in pushed, state saved

`checkin_in_progress -> panic_mode`  
Condition: user selects emergency route from strategy modal  
Side effects: new check-in pushed, state saved, navigate to `panic`

`active_user -> relapse_in_progress`  
Condition: user navigates to relapse flow  
Side effects: relapse step timers/quote rotation may start

`relapse_in_progress -> relapse_saved`  
Condition: relapse confirmation executed  
Side effects: append `recaidas`, reset start date/streak/goal, save state

`relapse_saved -> active_user`  
Condition: relapse journal saved or skipped back to dashboard  
Side effects: optional journal entry, top toast

`active_user -> analytics_view`  
Condition: user navigates to analytics  
Side effects: analytics recalculated from local state

`active_user -> library_view`  
Condition: user navigates to library  
Side effects: lesson path rendered

`library_view -> library_view`  
Condition: lesson completed  
Side effects: lesson marked complete, lesson streak incremented, state saved

`active_user -> blocker_view`  
Condition: user opens blocker  
Side effects: blocker UI reflects local blocker state

`blocker_view -> blocked_screen`  
Condition: `openSafe()` called with blocked domain while blocker active  
Side effects: blocked attempt recorded

`active_user -> logout_in_progress`  
Condition: user starts logout  
Side effects: `reboot_logout_in_progress = 1`, heartbeats stop, redirect to `/logout`

`logout_in_progress -> logged_out`  
Condition: logout cleanup completes  
Side effects: remote device release, auth sign-out, storage clear, redirect to `/`

`logged_out -> app_boot`  
Condition: `/` loads again  
Side effects: entry logic starts over

## 5. Guards and Conditions

Important implemented guards:

- `Intro.tsx`
  - `setupComplete` decides whether the app is first-open or returning-user
  - if `reboot_state` is empty but `Preferences` says onboarding was done, state is reconstructed

- `pre-compra.html`
  - quiz next step requires selected answer
  - identity step requires valid name/age
  - paywall selection changes chosen package but does not hard-gate onboarding on successful purchase

- `Onboarding.tsx`
  - motivations step requires at least one selected motivation
  - local save failure blocks exit

- `pos-compra.html`
  - `initApp()` redirects to `/onboarding` if `setupComplete` is false
  - invalid saved screen falls back to `dashboard`
  - `hasCheckinToday()` blocks second same-day check-in
  - analytics graphs require at least 3 unique check-in days for full display
  - lesson unlocking is sequential

- `Auth.tsx`
  - login/signup only proceeds to sync when Supabase auth succeeds and `claimDeviceAccess()` allows the device

- `SyncBackup.tsx`
  - every sync mode requires authenticated user except the foreground fallback branch
  - every sync mode reclaims/refreshes device access

- `deviceAccess.ts`
  - active remote device lock from another install id blocks account use
  - expired lock can be replaced

- `Logout.tsx`
  - logout waits for user id or falls back to `reboot_account.userId`

## 6. Failure and Recovery States

### `missing_setup_complete`

- Seen when `reboot_state` is empty or corrupted
- Recovery:
  - `Intro.tsx` and `Dashboard.tsx` try to rebuild from `Preferences`
  - otherwise redirect to pre-purchase or onboarding depending on entry point

### `missing_onboarding_data`

- `setupComplete` may be false even if some profile data exists
- Recovery:
  - onboarding can be re-entered
  - `pos-compra.html` forces redirect to `/onboarding`

### `purchase_cancelled`

- Explicit cancellation in `pre-compra.html`
- Recovery:
  - stays on paywall with inline error

### `purchase_failed_but_onboarding_allowed`

- Native purchase failure, missing offerings, missing entitlement, or web environment
- Recovery:
  - still redirects to onboarding

### `sync_missing_session`

- In `SyncBackup.tsx`, `supabase.auth.getUser()` returns no user
- Recovery:
  - background mode posts `missing-session`
  - foreground mode redirects to `/pos-compra.html`

### `sync_device_conflict`

- Device lock denied during sync or session lease refresh
- Recovery:
  - local sign-out and/or account-link clear
  - user must log in again from the allowed device context

### `stale_device_lock`

- Remote device lock has expired
- Recovery:
  - current device can overwrite it during `claimDeviceAccess()`

### `invalid_saved_screen`

- `appState.screen` does not map to an existing post-purchase screen
- Recovery:
  - `pos-compra.html` rewrites it to `dashboard`

### `empty_local_state_with_remote_backup_available`

- Local app looks reset but Supabase `profiles.backup_state` exists
- Recovery:
  - `downloadFromSupabase()` restores remote state and onboarding data

### `logout_flag_present`

- `reboot_logout_in_progress` blocks background sync/lease continuation
- Recovery:
  - `Logout.tsx` removes the flag at the end

### `protected_route_unused`

- `src/components/ProtectedRoute.tsx` exists but is not mounted in `src/App.tsx`
- Recovery:
  - current app relies on redirect logic in individual screens instead

## 7. Sources of Truth

### Runtime flow source of truth

- Primary: `localStorage.reboot_state`
- Relevant code:
  - `src/lib/runtimeState.ts`
  - `public/pos-compra.html`

### Onboarding source of truth

- Dual source:
  - Capacitor `Preferences` for canonical onboarding snapshot
  - `reboot_state` for active runtime user data
- Remote mirror:
  - Supabase `profiles.goal_days`
  - Supabase `profiles.motivations`
  - Supabase `profiles.onboarding_done`
  - Supabase `triggers`

### Auth source of truth

- Supabase auth session
- Relevant code:
  - `src/lib/supabase.ts`
  - `src/pages/Auth.tsx`
  - `src/pages/Logout.tsx`

### Session lock source of truth

- Remote: device lock row in Supabase `triggers`
- Local assist:
  - `reboot_install_id`
  - `reboot_install_label`

### Backup source of truth

- Remote canonical backup: `profiles.backup_state`
- Local active state:
  - `reboot_state`
  - onboarding `Preferences`

### Purchase source of truth

- Native entitlement check via RevenueCat
- secondary remote mirror:
  - `profiles.plan`

Important inconsistency:

- Purchase is not the authoritative gate for app entry. Onboarding can proceed even when purchase fails.

## 8. Risky / Fragile Areas

- The app has two separate UI state machines in `pre-compra.html` and `pos-compra.html`, plus React bridge screens. State is shared by redirects rather than a single router/state store.

- Purchase and onboarding are loosely coupled. The current implementation allows onboarding after most purchase failure branches, so entitlement state is not a hard guard.

- `ProtectedRoute.tsx` exists but is not wired into the route tree, so route protection is partly conceptual and partly handled by manual redirects.

- Onboarding has dual local persistence in both `Preferences` and `reboot_state`, and those stores can drift until fallback logic reconciles them.

- Device lock uses the `triggers` table for two unrelated concerns: user triggers and session ownership. That creates coupling between recovery data and session control.

- Sync/lease/backup behavior is split between React and hidden iframes launched by `pos-compra.html`, which makes debugging timing issues and race conditions harder.

- Logout clears almost all storage, then restores only install identity. That works, but it is easy to regress because it depends on ordering.

- Background sync does not fully distinguish hard failure from degraded-success UX. In several branches the app continues even when sync or purchase assumptions failed.

- `pos-compra.html` still references a bridge payload `reboot_user_data`, while comments indicate the system moved away from the older session bridge. That suggests migration residue.

## 9. Suggested Future Normalization Targets

- Consolidate product navigation into one state owner instead of React routes plus two HTML screen machines.

- Make purchase state an explicit top-level state with a single authoritative guard if the business model requires it.

- Normalize onboarding persistence so one local source is canonical and the other is derived.

- Separate session/device lock storage from user trigger storage in Supabase.

- Replace hidden iframe sync/lease orchestration with a single explicit background sync/session service.

- Encode main post-purchase states as named states in a shared model instead of storing only `screen` strings and inferring side effects from navigation hooks.

- Formalize recovery/error states for:
  - missing session
  - sync conflict
  - purchase degraded path
  - corrupted local runtime state
