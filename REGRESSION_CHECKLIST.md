# REGRESSION CHECKLIST

## 1. Overview

This checklist is for manual regression testing of the app as it exists today:

- React bridge screens
- `public/pre-compra.html`
- `public/pos-compra.html`
- local state in `localStorage`
- onboarding snapshot in Capacitor `Preferences`
- Supabase auth/backup
- RevenueCat purchase flow
- device/session lock
- blocker/native integrations

It is intentionally product-specific and based on the current code, state map, and architecture. It prioritizes the flows most likely to break launchability or wipe user progress.

## 2. Critical Smoke Tests

### Test 1: First Open Boots into Funnel

- Goal: confirm a brand-new install can still start
- Platform: web + native
- Preconditions:
  - clear `localStorage`
  - clear `sessionStorage`
  - clear Capacitor `Preferences` if native
- Steps:
  1. Open `/`
  2. Wait for boot logic to resolve
- Expected result:
  - app redirects to `/pre-compra.html`
  - user is shown the funnel landing, not a blank screen
- Risk if broken:
  - fresh installs are dead-on-arrival
- Related:
  - `src/pages/Intro.tsx`
  - `src/lib/runtimeState.ts`
  - `src/lib/localStore.ts`

### Test 2: Returning User Boots into Main App

- Goal: confirm an onboarded user can still open the app
- Platform: web + native
- Preconditions:
  - `reboot_state.setupComplete = true`
  - valid `user.dataInicio` and `screen = 'dashboard'`
- Steps:
  1. Open `/`
  2. Wait for intro animation
- Expected result:
  - intro plays
  - app redirects to `/pos-compra.html`
  - dashboard loads
- Risk if broken:
  - returning users get stuck in boot or sent back to funnel
- Related:
  - `src/pages/Intro.tsx`
  - `public/pos-compra.html`

### Test 3: Funnel to Onboarding to App

- Goal: validate the main acquisition path remains connected
- Platform: web + native
- Preconditions:
  - fresh state
- Steps:
  1. Start at `/`
  2. Move through funnel screens until paywall
  3. Trigger purchase CTA
  4. Complete onboarding
- Expected result:
  - funnel progresses without dead ends
  - user reaches `/onboarding`
  - saving onboarding enters `/pos-compra.html`
- Risk if broken:
  - end-to-end new user flow fails
- Related:
  - `public/pre-compra.html`
  - `src/pages/Onboarding.tsx`
  - `public/pos-compra.html`

### Test 4: Login -> Sync -> Main App

- Goal: confirm account login still lands in the app
- Platform: web + native
- Preconditions:
  - valid Supabase test account
  - no active device conflict
- Steps:
  1. Open `/auth?mode=login&loginOnly=1`
  2. Log in
  3. Wait for `/sync-backup`
  4. Continue to app
- Expected result:
  - login succeeds
  - sync runs
  - `reboot_account` is populated
  - app opens in `/pos-compra.html`
- Risk if broken:
  - existing users cannot access saved progress
- Related:
  - `src/pages/Auth.tsx`
  - `src/pages/SyncBackup.tsx`
  - `src/lib/deviceAccess.ts`

### Test 5: Logout Fully Clears Session but Preserves Device Identity

- Goal: confirm logout is clean and future logins still work
- Platform: web + native
- Preconditions:
  - user logged in with `reboot_account` present
- Steps:
  1. Trigger logout from settings
  2. Wait for `/logout` to complete
  3. Return to `/`
- Expected result:
  - auth session is gone
  - `reboot_account` is cleared
  - main app state is cleared
  - app returns to entry flow
  - device identity remains reusable for future login
- Risk if broken:
  - ghost sessions, unreleased device lock, corrupted local state
- Related:
  - `public/pos-compra.html`
  - `src/pages/Logout.tsx`
  - `src/lib/deviceAccess.ts`

## 3. Core Flow Regressions

### Test 6: Preferences Fallback Rebuilds Missing Runtime State

- Goal: verify recovery when onboarding exists in `Preferences` but `reboot_state` is empty
- Platform: native preferred, web if Preferences-backed environment available
- Preconditions:
  - clear `localStorage.reboot_state`
  - keep onboarding values in `Preferences`
- Steps:
  1. Open `/`
- Expected result:
  - app reconstructs enough runtime state to treat user as onboarded
  - intro/main app opens instead of funnel
- Risk if broken:
  - onboarded users can be treated as first-time users
- Related:
  - `src/pages/Intro.tsx`
  - `src/pages/Dashboard.tsx`
  - `src/lib/localStore.ts`

### Test 7: Pre-Purchase Funnel Screen Progression

- Goal: catch broken internal funnel navigation
- Platform: web + native
- Preconditions:
  - fresh state
- Steps:
  1. Open `/pre-compra.html`
  2. Progress through:
     - landing
     - quiz
     - loading
     - identity
     - symptoms
     - diagnostico
     - carousel-pain
     - carousel-solution
     - social-proof
     - plan-preview
     - custom-plan
     - choose-plan
- Expected result:
  - each screen renders
  - forward navigation works
  - no stuck screen or missing CTA
- Risk if broken:
  - acquisition funnel silently drops users
- Related:
  - `public/pre-compra.html`

### Test 8: Onboarding Validation and Save

- Goal: ensure onboarding still enforces required choices and persists correctly
- Platform: web + native
- Preconditions:
  - user at `/onboarding`
- Steps:
  1. Try to continue without selecting any motivation
  2. Select motivations, triggers, goal
  3. Finish onboarding
- Expected result:
  - motivation step blocks empty submission
  - save succeeds
  - `setupComplete = true` in local state
  - app enters `/pos-compra.html`
- Risk if broken:
  - broken setup leaves users in partial state
- Related:
  - `src/pages/Onboarding.tsx`
  - `src/lib/localStore.ts`
  - `src/lib/runtimeState.ts`

### Test 9: Post-Purchase Boot with Invalid Saved Screen

- Goal: verify corrupted screen state falls back safely
- Platform: web + native
- Preconditions:
  - `reboot_state.setupComplete = true`
  - `reboot_state.screen = 'invalid-screen-id'`
- Steps:
  1. Open `/pos-compra.html`
- Expected result:
  - app falls back to dashboard
  - no blank app shell
- Risk if broken:
  - users can get trapped in a broken persisted screen
- Related:
  - `public/pos-compra.html`

### Test 10: Dashboard Basic Rendering

- Goal: ensure core dashboard still loads from saved state
- Platform: web + native
- Preconditions:
  - onboarded runtime state present
- Steps:
  1. Open `/pos-compra.html`
  2. Verify streak card, check-in CTA/card, and main navigation render
- Expected result:
  - dashboard renders
  - streak is calculated from `dataInicio`
  - no forced redirect back to onboarding
- Risk if broken:
  - main product loop unusable
- Related:
  - `public/pos-compra.html`
  - `src/lib/runtimeState.ts`

## 4. Auth / Session Regressions

### Test 11: Signup Success Path

- Goal: confirm new account creation still links into sync flow
- Platform: web + native
- Preconditions:
  - unique email available
- Steps:
  1. Open `/auth?mode=signup`
  2. Sign up
- Expected result:
  - either:
    - immediate session -> device claim -> `/sync-backup`
    - or confirmation-required message if Supabase is configured that way
- Risk if broken:
  - backup adoption blocked for new users
- Related:
  - `src/pages/Auth.tsx`

### Test 12: Login Rejected on Wrong Credentials

- Goal: ensure auth failures remain visible and safe
- Platform: web + native
- Preconditions:
  - existing test account
- Steps:
  1. Open login
  2. enter wrong password
- Expected result:
  - login fails with visible error
  - user is not partially signed in
- Risk if broken:
  - confusing auth behavior or partial session state
- Related:
  - `src/pages/Auth.tsx`

### Test 13: Device Conflict on Login

- Goal: verify active device lock blocks a second device/session
- Platform: web + native
- Preconditions:
  - account logged in on another device/session with active lease
- Steps:
  1. Try to log in with same account on current device
- Expected result:
  - login blocked
  - local sign-out happens
  - visible device conflict error shown
- Risk if broken:
  - single-device session policy fails
- Related:
  - `src/lib/deviceAccess.ts`
  - `src/pages/Auth.tsx`

### Test 14: Stale Device Lock Can Be Reclaimed

- Goal: verify expired lease does not permanently lock the account
- Platform: web + native
- Preconditions:
  - remote device lock exists but is expired
- Steps:
  1. Log in on current device
- Expected result:
  - login allowed
  - lock updated to current install id
- Risk if broken:
  - accounts get stranded after stale sessions
- Related:
  - `src/lib/deviceAccess.ts`
  - `src/test/deviceAccess.test.ts`

### Test 15: Logout Then Re-Login on Another Session

- Goal: ensure releasing the lock on logout actually unblocks another session
- Platform: web + native
- Preconditions:
  - session A logged in
  - session B ready to test
- Steps:
  1. Log out from session A
  2. Log in from session B
- Expected result:
  - session B can claim device access
- Risk if broken:
  - released sessions still block users
- Related:
  - `src/pages/Logout.tsx`
  - `src/lib/deviceAccess.ts`

## 5. Sync / Backup Regressions

### Test 16: Account Linking Writes `reboot_account`

- Goal: confirm successful sync still creates local account linkage
- Platform: web + native
- Preconditions:
  - valid login
- Steps:
  1. Log in
  2. Complete `/sync-backup`
  3. Inspect storage
- Expected result:
  - `reboot_account` exists with `email`, `userId`, `lastBackupAt` or null
- Risk if broken:
  - background backup and lease heartbeat never start
- Related:
  - `src/pages/SyncBackup.tsx`
  - `src/lib/syncService.ts`

### Test 17: Empty Local State Restores from Remote Backup

- Goal: verify remote restore path still works
- Platform: web + native
- Preconditions:
  - remote backup exists in Supabase
  - local state cleared
- Steps:
  1. Log in
  2. Complete `/sync-backup`
- Expected result:
  - remote progress restored into `reboot_state`
  - onboarding snapshot restored into `Preferences`
  - restored state visible in app
- Risk if broken:
  - reinstall/device migration loses progress
- Related:
  - `src/lib/syncService.ts`
  - `src/test/syncService.test.ts`

### Test 18: Sync Upload Includes Latest Local State

- Goal: ensure local progress still gets uploaded after sync
- Platform: web + native
- Preconditions:
  - logged-in account
  - make a new local check-in, journal entry, or blocker change
- Steps:
  1. Trigger manual backup from settings or wait for background sync
  2. Verify remote state if accessible, or re-restore on another session
- Expected result:
  - latest local changes are present remotely
- Risk if broken:
  - silent progress loss
- Related:
  - `src/lib/syncService.ts`
  - `public/pos-compra.html`

### Test 19: Missing Session During Foreground Sync Falls Back to App

- Goal: verify sync route does not dead-end when auth session is missing
- Platform: web + native
- Preconditions:
  - open `/sync-backup` without a valid Supabase session
- Steps:
  1. Load `/sync-backup`
- Expected result:
  - foreground flow redirects to `/pos-compra.html`
- Risk if broken:
  - users stranded on sync page
- Related:
  - `src/pages/SyncBackup.tsx`

### Test 20: Missing Session During Background Lease Clears Account Access

- Goal: verify heartbeat failure recovery still works
- Platform: web + native
- Preconditions:
  - logged-in app with `reboot_account`
  - invalidate Supabase session while app remains open
- Steps:
  1. Wait for lease heartbeat or trigger focus/visibility/online event
- Expected result:
  - background iframe reports missing session
  - local account linkage is cleared
  - user sees disconnected-state behavior in settings
- Risk if broken:
  - stale broken session appears healthy
- Related:
  - `public/pos-compra.html`
  - `src/pages/SyncBackup.tsx`

### Test 21: Heartbeat Conflict Clears Stored Account Access

- Goal: verify active conflict during heartbeat is handled
- Platform: web + native
- Preconditions:
  - app logged in on device A
  - device B takes over account
- Steps:
  1. Return focus to device A or wait for heartbeat
- Expected result:
  - device A loses local account linkage
  - user sees account disconnected behavior
- Risk if broken:
  - ghost-signed-in state persists after lock loss
- Related:
  - `public/pos-compra.html`
  - `src/lib/deviceAccess.ts`

## 6. Purchase / Paywall Regressions

### Test 22: Plan Selection UI Works

- Goal: ensure annual/lifetime selection still changes chosen plan
- Platform: web + native
- Preconditions:
  - reach `choose-plan`
- Steps:
  1. Toggle annual and lifetime plan cards
  2. Trigger purchase CTA
- Expected result:
  - selected plan visibly changes
  - CTA uses selected package path
- Risk if broken:
  - wrong SKU can be purchased
- Related:
  - `public/pre-compra.html`

### Test 23: Purchase Success Path

- Goal: validate native happy path still reaches onboarding
- Platform: native only
- Preconditions:
  - RevenueCat configured
  - test account/device can purchase sandbox product
- Steps:
  1. Reach paywall
  2. complete purchase
- Expected result:
  - purchase completes
  - entitlement path succeeds
  - name handoff survives
  - user reaches `/onboarding`
- Risk if broken:
  - monetized flow fails
- Related:
  - `public/pre-compra.html`
  - `src/lib/purchases.ts`

### Test 24: Purchase Cancel Path

- Goal: ensure cancellation does not silently continue
- Platform: native only
- Preconditions:
  - paywall reached
- Steps:
  1. Start purchase
  2. cancel in native purchase sheet
- Expected result:
  - user stays on paywall
  - inline cancellation error shown
- Risk if broken:
  - false-positive conversion flow
- Related:
  - `public/pre-compra.html`

### Test 25: Degraded Purchase Path Still Allows Onboarding

- Goal: verify current soft-gate behavior has not accidentally changed
- Platform: web + native
- Preconditions:
  - either web environment or native environment with missing offerings/failing purchase
- Steps:
  1. Trigger paywall CTA in degraded condition
- Expected result:
  - app still stores `reboot_precompra_nome`
  - redirects to `/onboarding`
- Risk if broken:
  - unexpected funnel dead-end relative to current product behavior
- Related:
  - `public/pre-compra.html`
  - `src/lib/purchases.ts`

### Test 26: “Already Purchased” Login Entry Still Works

- Goal: confirm the landing login shortcut still routes correctly
- Platform: web + native
- Preconditions:
  - existing account
- Steps:
  1. On funnel landing, tap “Já assinou pelo site? Entrar em conta”
- Expected result:
  - route opens login-only auth flow
- Risk if broken:
  - returning paid users cannot re-enter easily
- Related:
  - `public/pre-compra.html`
  - `src/pages/Auth.tsx`

## 7. Habit Loop Regressions

### Test 27: Streak Is Derived from `dataInicio`

- Goal: ensure streak calculation still matches current implementation
- Platform: web + native
- Preconditions:
  - `user.dataInicio` set to known prior date
- Steps:
  1. Open dashboard
- Expected result:
  - displayed streak matches day difference from `dataInicio`
- Risk if broken:
  - progress messaging becomes unreliable
- Related:
  - `src/lib/runtimeState.ts`
  - `public/pos-compra.html`

### Test 28: First Same-Day Check-In Saves

- Goal: verify daily check-in still works
- Platform: web + native
- Preconditions:
  - no check-in today
- Steps:
  1. Open check-in
  2. choose mental state, fissure, optional triggers/notes
  3. generate strategy
  4. save
- Expected result:
  - check-in added to state
  - dashboard now shows completed check-in card
- Risk if broken:
  - core habit loop broken
- Related:
  - `public/pos-compra.html`

### Test 29: Second Same-Day Check-In Is Blocked

- Goal: confirm duplicate daily check-ins are still prevented
- Platform: web + native
- Preconditions:
  - one check-in already saved today
- Steps:
  1. try to enter `checkin` again
- Expected result:
  - user is blocked
  - redirected or returned to dashboard with warning
- Risk if broken:
  - analytics and daily loop become inconsistent
- Related:
  - `public/pos-compra.html`

### Test 30: Panic Flow from High-Craving Strategy

- Goal: ensure emergency path remains connected
- Platform: web + native
- Preconditions:
  - check-in in progress
- Steps:
  1. create high-craving check-in
  2. open strategy modal
  3. choose emergency path
- Expected result:
  - check-in is saved first
  - app enters panic screen
  - panic tools animate/render
- Risk if broken:
  - high-risk recovery path is unavailable
- Related:
  - `public/pos-compra.html`

### Test 31: Relapse Resets Streak and Updates Goal

- Goal: verify relapse core side effects
- Platform: web + native
- Preconditions:
  - active streak and existing goal
- Steps:
  1. enter relapse flow
  2. choose new goal
  3. confirm relapse
- Expected result:
  - new relapse appended
  - `user.dataInicio` reset to now
  - `user.streak = 0`
  - `user.diasObjetivo` updated to new goal
- Risk if broken:
  - relapse handling corrupts progress model
- Related:
  - `public/pos-compra.html`

### Test 32: Relapse Reflection Journal Saves as `recaida`

- Goal: ensure relapse follow-up note still reaches journal
- Platform: web + native
- Preconditions:
  - after relapse confirm, on step 3
- Steps:
  1. enter reflection content
  2. save
- Expected result:
  - journal entry created with relapse type
  - user returned to dashboard
  - recent relapse card/journal link behaves correctly
- Risk if broken:
  - relapse context lost after reset
- Related:
  - `public/pos-compra.html`

### Test 33: Analytics Empty State vs Data State

- Goal: verify soft gating of analytics still works
- Platform: web + native
- Preconditions:
  - scenario A: fewer than 3 unique check-in days
  - scenario B: at least 3 unique check-in days
- Steps:
  1. open analytics in both scenarios
- Expected result:
  - scenario A shows empty-state guidance
  - scenario B shows graphs/metrics
- Risk if broken:
  - either blank analytics or misleading data visualization
- Related:
  - `public/pos-compra.html`

### Test 34: Library Lessons Unlock Sequentially

- Goal: confirm lesson progression has not broken
- Platform: web + native
- Preconditions:
  - fresh lesson state
- Steps:
  1. open library
  2. verify only first lesson is available
  3. complete first lesson
  4. verify second unlocks
- Expected result:
  - sequential unlock behavior works
  - lesson completion saves state
- Risk if broken:
  - educational flow progression breaks
- Related:
  - `public/pos-compra.html`

## 8. Blocker / Native Regressions

### Test 35: Blocker Inactive Allows Safe Open

- Goal: verify blocker does not over-block when off
- Platform: web + native
- Preconditions:
  - blocker inactive
- Steps:
  1. attempt to open a blocked-domain URL via the app path that uses `openSafe()`
- Expected result:
  - URL opens
  - no blocked attempt recorded
- Risk if broken:
  - false blocking harms core app behavior
- Related:
  - `src/lib/safeBrowser.ts`

### Test 36: Blocker Active Records Blocked Attempt

- Goal: confirm active blocker still intercepts blocked domains
- Platform: web + native
- Preconditions:
  - blocker active
  - blocked domain configured
- Steps:
  1. attempt to open blocked domain
- Expected result:
  - open is blocked
  - blocked attempt appended to runtime state
  - blocked screen path is reachable when applicable
- Risk if broken:
  - core blocker promise fails
- Related:
  - `src/lib/safeBrowser.ts`
  - `src/pages/BlockScreen.tsx`

### Test 37: Blocker Config Persists Custom Domains

- Goal: ensure custom blocked domains still save
- Platform: web + native
- Preconditions:
  - open `/blocker-config`
- Steps:
  1. add a custom domain
  2. save
  3. reopen config
- Expected result:
  - custom domain persists in `reboot_state`
- Risk if broken:
  - blocker settings appear to save but do not
- Related:
  - `src/pages/BlockerConfig.tsx`

### Test 38: Native VPN Permission / Activation

- Goal: verify native blocker activation path still works
- Platform: native only
- Preconditions:
  - blocker currently inactive
- Steps:
  1. activate blocker in the app
  2. grant permission if prompted
  3. deactivate blocker
- Expected result:
  - VPN permission prompt appears when needed
  - start/stop path completes without breaking UI state
- Risk if broken:
  - blocker UI and native protection drift apart
- Related:
  - `public/pos-compra.html`
  - `src/lib/vpnPermission.ts`
  - `src/lib/vpnControl.ts`

## 9. Recovery / Edge-State Regressions

### Test 39: Corrupted `reboot_state` Falls Back Safely

- Goal: verify broken local JSON does not brick the app
- Platform: web + native
- Preconditions:
  - write invalid JSON to `localStorage.reboot_state`
- Steps:
  1. open `/`
- Expected result:
  - app falls back to default state behavior
  - first-open path or safe fallback occurs
- Risk if broken:
  - app hard-crashes on corrupted storage
- Related:
  - `src/lib/runtimeState.ts`
  - `src/test/fluxo.test.ts`

### Test 40: `setupComplete` Missing in Saved State

- Goal: ensure incomplete runtime state recovers predictably
- Platform: web + native
- Preconditions:
  - `reboot_state` exists but `setupComplete = false`
- Steps:
  1. open `/pos-compra.html`
- Expected result:
  - redirect to `/onboarding`
- Risk if broken:
  - users land inside main app with invalid state
- Related:
  - `public/pos-compra.html`

### Test 41: Empty Local State + Remote Backup

- Goal: verify reinstall/migration path
- Platform: web + native
- Preconditions:
  - remote backup present
  - local runtime and `Preferences` cleared
- Steps:
  1. log in
  2. complete sync
- Expected result:
  - remote state restored
- Risk if broken:
  - backup promise broken
- Related:
  - `src/lib/syncService.ts`

### Test 42: Logout-In-Progress Suppresses Background Sync

- Goal: verify cleanup path does not race with hidden sync iframes
- Platform: web + native
- Preconditions:
  - logged-in app
- Steps:
  1. initiate logout
  2. while logout runs, observe that background sync/lease work does not continue incorrectly
- Expected result:
  - background sync reports cancelled or stops
  - logout completes cleanly
- Risk if broken:
  - storage can be re-written during logout cleanup
- Related:
  - `public/pos-compra.html`
  - `src/pages/SyncBackup.tsx`
  - `src/pages/Logout.tsx`

### Test 43: Browser Fallback for Native-Only Features

- Goal: ensure web remains usable without native plugins
- Platform: web only
- Preconditions:
  - run in normal browser
- Steps:
  1. boot app
  2. use funnel
  3. use onboarding
  4. open blocker config
- Expected result:
  - app does not crash for missing native plugins
  - browser fallback paths are used
- Risk if broken:
  - web preview/dev environment becomes unusable
- Related:
  - `src/lib/purchases.ts`
  - `src/lib/vpnControl.ts`
  - `src/lib/vpnPermission.ts`
  - `src/lib/nativeInfo.ts`

## 10. Minimum Launch Regression Suite

The shortest must-pass suite before a beta or release candidate:

1. First open from fully cleared state goes to `/pre-compra.html`
2. Funnel can reach paywall and continue to `/onboarding`
3. Onboarding save enters `/pos-compra.html`
4. Returning onboarded user boots from `/` into main app
5. Dashboard renders and streak displays
6. First daily check-in saves successfully
7. Second same-day check-in is blocked
8. Relapse resets streak and updates goal
9. Login succeeds and `/sync-backup` completes
10. Empty local state restores from remote backup
11. Device conflict blocks second login
12. Logout clears account/session and app reboots cleanly
13. Purchase cancel path stays on paywall with error
14. Degraded purchase path still reaches onboarding, matching current behavior
15. Blocker active path records blocked attempt; blocker inactive path allows open

