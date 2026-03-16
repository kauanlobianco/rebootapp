# ARCHITECTURE

## 1. Overview

The app is implemented as a hybrid client architecture, not as a single coherent SPA.

Today it is composed of:

- a React/Vite app that owns boot, bridge routes, auth, onboarding, sync, logout, and some support screens
- a pre-purchase HTML app in `public/pre-compra.html`
- a post-purchase HTML app in `public/pos-compra.html`
- local persistence split between `localStorage` and Capacitor `Preferences`
- remote persistence and identity via Supabase
- native purchase handling via RevenueCat on Capacitor platforms
- native blocker/session integrations through Capacitor plugins

The real architecture is pragmatic and transitional:

- React is not the sole runtime UI layer
- routing is split between React Router and full-page redirects into HTML apps
- app state is duplicated across multiple stores
- some newer TypeScript modules coexist with older inline HTML app logic

## 2. Architectural Layers

### Layer 1: Entry and Route Shell

Purpose:

- Mount the app and expose React routes

Files:

- `src/main.tsx`
- `src/App.tsx`

Notes:

- `main.tsx` mounts the React app and adds native CSS classes when running under Capacitor.
- `App.tsx` defines React Router routes, but those routes are only part of the total product flow.

### Layer 2: React Bridge Screens

Purpose:

- Handle system-like screens around the main product

Files:

- `src/pages/Intro.tsx`
- `src/pages/Auth.tsx`
- `src/pages/Onboarding.tsx`
- `src/pages/Dashboard.tsx`
- `src/pages/SyncBackup.tsx`
- `src/pages/Logout.tsx`
- `src/pages/BlockScreen.tsx`
- `src/pages/BlockerConfig.tsx`

Notes:

- These screens mostly decide where to redirect next or perform cross-cutting side effects.
- `Dashboard.tsx` is a bridge page, not the real dashboard UI.

### Layer 3: Pre-Purchase HTML App

Purpose:

- Own the acquisition funnel and paywall

Files:

- `public/pre-compra.html`

Notes:

- This file contains its own screen state machine, renderer, local session storage, and purchase CTA logic.
- It behaves like a standalone mini-app embedded in the same deployment.

### Layer 4: Post-Purchase HTML App

Purpose:

- Own the main day-to-day product experience

Files:

- `public/pos-compra.html`

Notes:

- This file contains the actual dashboard, check-in, panic, relapse, analytics, journal, library, settings, blocker, and game flows.
- It also manages background sync and session heartbeat through hidden iframes.

### Layer 5: Shared Client Libraries

Purpose:

- Provide typed persistence, sync, purchase, auth-support, and native integration helpers

Files:

- `src/lib/runtimeState.ts`
- `src/lib/localStore.ts`
- `src/lib/syncService.ts`
- `src/lib/deviceAccess.ts`
- `src/lib/purchases.ts`
- `src/lib/safeBrowser.ts`
- `src/lib/supabase.ts`
- `src/lib/nativeInfo.ts`
- `src/lib/vpnControl.ts`
- `src/lib/vpnPermission.ts`

### Layer 6: Native / Capacitor Integration

Purpose:

- Add mobile-native features not available in the browser

Files:

- `capacitor.config.ts`
- `src/lib/nativeInfo.ts`
- `src/lib/vpnControl.ts`
- `src/lib/vpnPermission.ts`

Notes:

- Native integrations are wrapped with browser fallbacks so the app can still run on the web.

### Layer 7: Remote Backend and Webhooks

Purpose:

- Authentication, backup, and remote purchase/account state

Files:

- `src/lib/supabase.ts`
- `supabase/functions/revenuecat-webhook/index.ts`

Notes:

- Supabase is used directly from the client.
- One edge function exists for RevenueCat webhook handling and plan updates.

## 3. Core Subsystems

### App Boot / Entry

Purpose:

- Decide whether the app should go to first-time funnel, onboarding, or post-purchase app

Files:

- `src/main.tsx`
- `src/App.tsx`
- `src/pages/Intro.tsx`
- `src/pages/Dashboard.tsx`

Dependencies:

- React
- React Router
- `runtimeState`
- `localStore`
- optional Supabase auth
- optional RevenueCat init

Source of truth:

- Primary local runtime signal: `localStorage.reboot_state.setupComplete`
- Fallback onboarding signal: Capacitor `Preferences`

Side effects:

- Adds native platform CSS classes
- Backfills runtime state from `Preferences`
- Redirects to `/pre-compra.html` or `/pos-compra.html`
- Initializes RevenueCat best-effort

Risks:

- Boot logic is duplicated in both `Intro.tsx` and `Dashboard.tsx`
- Setup truth is split between `reboot_state` and `Preferences`

### Routing / Navigation

Purpose:

- Navigate across React bridge pages and HTML apps

Files:

- `src/App.tsx`
- `public/pre-compra.html`
- `public/pos-compra.html`

Dependencies:

- React Router
- manual `window.location.href`
- HTML app internal `screen` state

Source of truth:

- React Router for React pages
- `appState.screen` inside each HTML app

Side effects:

- Frequent full-page transitions between React and HTML surfaces

Risks:

- Hybrid routing makes navigation implicit and harder to debug
- `src/components/ProtectedRoute.tsx` exists but is not used in `App.tsx`

### Pre-Purchase Funnel

Purpose:

- Collect quiz/identity data, frame the problem, present value proposition, and trigger purchase

Files:

- `public/pre-compra.html`

Dependencies:

- sessionStorage
- optional RevenueCat native plugin

Source of truth:

- `sessionStorage` state inside the HTML app

Local storage used:

- session-scoped funnel state
- `reboot_precompra_nome`

Remote services used:

- RevenueCat on native

Side effects:

- Saves quiz answers, score, identity, symptoms
- Stores name for onboarding handoff
- Redirects to `/onboarding`

Risks:

- Purchase does not hard-gate onboarding
- Funnel state is isolated from the rest of the runtime model

### Onboarding

Purpose:

- Build initial user profile and baseline recovery data

Files:

- `src/pages/Onboarding.tsx`
- `src/lib/localStore.ts`
- `src/lib/runtimeState.ts`

Dependencies:

- Capacitor `Preferences`
- localStorage runtime state
- optional Supabase auth/session

Source of truth:

- Dual:
  - `Preferences` for onboarding snapshot
  - `reboot_state` for active runtime state

Local storage used:

- `Preferences`
- `localStorage.reboot_state`
- `sessionStorage.reboot_precompra_nome`

Remote services used:

- Supabase `profiles`
- Supabase `triggers`

Side effects:

- Writes onboarding data locally
- Best-effort remote upsert/insert if logged in
- Redirects to `/pos-compra.html`

Risks:

- Dual-write architecture can drift
- Remote writes are fire-and-forget and not awaited for success

### Post-Purchase App Shell

Purpose:

- Provide the real daily-use product experience

Files:

- `public/pos-compra.html`

Dependencies:

- localStorage runtime state
- sessionStorage bridge residue
- optional account info
- hidden iframe sync flow

Source of truth:

- `localStorage.reboot_state`

Local storage used:

- `reboot_state`
- `reboot_account`
- `blockerActive`
- `reboot_logout_in_progress`

Remote services used:

- indirectly Supabase through `/sync-backup`

Side effects:

- Updates and persists all main user interaction data
- queues background uploads
- renews session lease

Risks:

- Monolithic HTML file owning many unrelated concerns
- background sync/session control hidden inside the HTML app

### Runtime State Management

Purpose:

- Normalize and persist the main local runtime state

Files:

- `src/lib/runtimeState.ts`

Dependencies:

- browser `localStorage`

Source of truth:

- `localStorage.reboot_state`

Managed data:

- `screen`
- `user`
- `checkins`
- `journal`
- `recaidas`
- `licoes`
- `licoesStreak`
- `setupComplete`
- `blockedSites`
- `blockerActive`
- `blockedAttempts`

Side effects:

- Recalculates streak from `dataInicio` on load and save
- mirrors `blockerActive` to legacy standalone key

Risks:

- State schema is local-only and inferred by many consumers
- some fields also exist elsewhere, especially onboarding and blocker state

### Onboarding Persistence

Purpose:

- Persist profile basics independently of the main runtime blob

Files:

- `src/lib/localStore.ts`

Dependencies:

- Capacitor `Preferences`

Source of truth:

- `Preferences` keys for onboarding data

Side effects:

- Can reconstruct empty runtime state during boot

Risks:

- Duplicates runtime profile fields already in `reboot_state`

### Auth

Purpose:

- Sign up, login, password reset, and entry into sync/account mode

Files:

- `src/pages/Auth.tsx`
- `src/lib/supabase.ts`

Dependencies:

- Supabase auth
- device access claim

Source of truth:

- Supabase session/user

Side effects:

- Sign in / sign up / reset password
- device claim before allowing sync
- redirect to `/sync-backup`

Risks:

- account access logic is mixed with login UI flow

### Session / Device Ownership

Purpose:

- Restrict account usage to one active device lease at a time

Files:

- `src/lib/deviceAccess.ts`
- `src/pages/Auth.tsx`
- `src/pages/SyncBackup.tsx`
- `src/pages/Logout.tsx`
- `public/pos-compra.html`

Dependencies:

- localStorage install id/label
- Supabase `triggers`
- native device info

Source of truth:

- Remote lock row stored in Supabase `triggers`

Local storage used:

- `reboot_install_id`
- `reboot_install_label`

Remote services used:

- Supabase `triggers`

Side effects:

- creates/refreshes device lease
- denies auth/sync when another device has an active lease
- clears remote lease on logout

Risks:

- `triggers` table is reused for both product trigger data and session lock metadata
- lease refresh depends on hidden iframe round-trips

### Backup / Sync

Purpose:

- Restore remote state, merge local and remote state, upload current backup, and maintain account linkage

Files:

- `src/pages/SyncBackup.tsx`
- `src/lib/syncService.ts`
- `public/pos-compra.html`

Dependencies:

- Supabase auth
- Supabase `profiles`
- Supabase `triggers`
- `runtimeState`
- `localStore`
- device access

Source of truth:

- Remote canonical backup: `profiles.backup_state`
- Local active runtime: `reboot_state` + `Preferences`

Local storage used:

- `reboot_account`
- `reboot_state`
- onboarding `Preferences`

Remote services used:

- Supabase `profiles`
- Supabase `triggers`

Side effects:

- saves account linkage locally
- downloads remote backup
- merges local and remote runtime data
- uploads local snapshot
- posts iframe status messages to the HTML app

Risks:

- background sync is iframe-driven
- restore/merge logic is complex and distributed
- account/session UX degrades silently in some failure modes

### Purchases / Paywall

Purpose:

- Initialize RevenueCat, check entitlements, purchase plan, restore purchases

Files:

- `src/lib/purchases.ts`
- `public/pre-compra.html`
- `supabase/functions/revenuecat-webhook/index.ts`

Dependencies:

- Capacitor RevenueCat plugin
- Supabase `profiles`

Source of truth:

- Real entitlement source: RevenueCat entitlement `pro`
- Remote mirror: `profiles.plan`

Local storage used:

- none as the main purchase truth

Remote services used:

- RevenueCat
- Supabase `profiles`
- Supabase webhook function

Side effects:

- configures RevenueCat anonymously or with user id
- attempts native purchase and restore
- updates `profiles.plan`

Risks:

- paywall is not a strict architecture boundary; onboarding usually continues even without successful purchase

### Blocker / Safe Browsing

Purpose:

- Block selected domains and integrate with native VPN-based protection

Files:

- `src/lib/safeBrowser.ts`
- `src/lib/vpnControl.ts`
- `src/lib/vpnPermission.ts`
- `src/pages/BlockerConfig.tsx`
- `src/pages/BlockScreen.tsx`
- blocker logic inside `public/pos-compra.html`

Dependencies:

- local runtime state
- Capacitor Browser
- native VPN control and permission plugins

Source of truth:

- `reboot_state.blockedSites`
- `reboot_state.blockerActive`
- legacy `localStorage.blockerActive`

Side effects:

- starts/stops VPN on native
- records blocked attempts
- opens safe URLs externally when not blocked

Risks:

- blocker state is represented both inside `reboot_state` and as a legacy standalone key
- logic exists both in shared TS helpers and in inline HTML script

### Analytics / History

Purpose:

- Derive progress views from check-ins, relapses, and journal entries

Files:

- `public/pos-compra.html`

Dependencies:

- local runtime arrays only

Source of truth:

- `reboot_state.checkins`
- `reboot_state.recaidas`
- `reboot_state.journal`

Side effects:

- local-only rendering and derived metrics

Risks:

- all logic is inline and coupled to the main HTML app

### Relapse / Streak

Purpose:

- Track abstinence baseline and relapse resets

Files:

- `src/lib/runtimeState.ts`
- `public/pos-compra.html`
- tests in `src/test/fluxo.test.ts`

Dependencies:

- local runtime state

Source of truth:

- streak baseline comes from `user.dataInicio`
- current streak is derived, not independently authoritative

Side effects:

- relapse flow resets `dataInicio`
- streak recalculated on load/save

Risks:

- streak is day-difference based, not check-in consistency based
- logic exists in both TS helper and HTML app helper

### Logout / Cleanup

Purpose:

- Release device lease, clear auth and local state, and reboot the app cleanly

Files:

- `public/pos-compra.html`
- `src/pages/Logout.tsx`

Dependencies:

- Supabase auth
- device access release
- local and session storage
- Capacitor `Preferences`

Source of truth:

- Current auth user if available
- fallback `reboot_account.userId`

Side effects:

- release device lock
- clear Supabase auth storage
- clear local/session storage
- clear `Preferences`
- preserve install identity

Risks:

- cleanup depends on ordering
- logout is orchestrated across HTML and React

## 4. Runtime Boundaries

### React

Runs in:

- `src/main.tsx`
- `src/App.tsx`
- `src/pages/*`
- shared TS libs in `src/lib/*`

Owns:

- route shell
- intro boot redirect logic
- auth UI
- onboarding UI
- sync/restore UI and background endpoint behavior
- logout cleanup page
- blocker config and blocked screen support pages

Does not own:

- full pre-purchase funnel
- actual dashboard and daily-use app UI

### HTML Apps

Runs in:

- `public/pre-compra.html`
- `public/pos-compra.html`

Owns:

- pre-purchase funnel and paywall
- main dashboard app and most product interactions

Depends on:

- browser storage
- redirects into React routes
- hidden iframe calls back into `/sync-backup`

### Browser Storage

Used for:

- runtime state
- account linkage
- session lock identity
- funnel state
- logout flag
- legacy blocker state

Primary keys:

- `reboot_state`
- `reboot_account`
- `reboot_install_id`
- `reboot_install_label`
- `reboot_logout_in_progress`
- `blockerActive`

### Capacitor / Native Layer

Used for:

- platform detection
- Preferences persistence
- RevenueCat purchases
- Browser open
- VPN permission and control
- device info

Boundary behavior:

- Most native wrappers provide browser fallbacks rather than failing hard

### Supabase

Used for:

- auth/session
- profile fields
- remote backup snapshot
- onboarding mirror
- device lock rows

Tables and functions referenced:

- `profiles`
- `triggers`
- `revenuecat-webhook` edge function

### RevenueCat

Used for:

- anonymous pre-login purchase init
- logged-in purchase init
- entitlement check
- purchase
- restore

Boundary behavior:

- Web environment usually bypasses the SDK and continues product flow

## 5. Sources of Truth

### Runtime UI state

- Primary: `localStorage.reboot_state`

### Onboarding profile

- Local authoritative snapshot: Capacitor `Preferences`
- Local runtime copy: `reboot_state.user` and `setupComplete`
- Remote mirror: `profiles` + `triggers`

### Authentication

- Supabase auth session

### Paid entitlement

- RevenueCat entitlement `pro`
- Secondary mirror: `profiles.plan`

### Backup state

- Remote canonical backup: `profiles.backup_state`
- Local working state: `reboot_state` + `Preferences`

### Session ownership

- Remote canonical lock: special `triggers` row with `__device_lock__::...`

### Blocker activation

- Mixed:
  - `reboot_state.blockerActive`
  - legacy `localStorage.blockerActive`

### Streak baseline

- `user.dataInicio`

## 6. Data Flow

### Intro -> local state -> redirect

1. `Intro.tsx` loads `reboot_state`
2. If incomplete, it tries `Preferences`
3. If still incomplete, redirect to `/pre-compra.html`
4. If complete, play intro and redirect to `/pos-compra.html`

### pre-compra -> sessionStorage -> onboarding

1. `pre-compra.html` stores funnel state in `sessionStorage`
2. On paywall CTA, it stores `reboot_precompra_nome`
3. It redirects to `/onboarding`

### onboarding -> local persistence -> pos-compra

1. `Onboarding.tsx` collects motivations, triggers, and goal
2. Saves onboarding snapshot to `Preferences`
3. Saves runtime copy to `reboot_state`
4. Optionally mirrors profile/triggers to Supabase
5. Redirects to `/pos-compra.html`

### pos-compra -> saveState -> background sync

1. Main app mutates `appState`
2. `saveState()` writes `localStorage.reboot_state`
3. If `reboot_account` exists, `queueBackgroundBackup()` schedules hidden iframe upload

### auth -> claimDeviceAccess -> sync-backup -> reboot_account

1. `Auth.tsx` signs in or signs up with Supabase
2. `claimDeviceAccess()` checks or creates remote device lease
3. If allowed, navigate to `/sync-backup`
4. `SyncBackup.tsx` restores remote backup and uploads local state
5. `reboot_account` is written locally with email, userId, and backup timestamp

### pos-compra -> lease heartbeat -> sync-backup iframe

1. `pos-compra.html` starts `ensureSessionLeaseHeartbeat()`
2. Hidden iframe hits `/sync-backup?background=1&mode=lease-only`
3. React sync page reclaims device lease
4. Result returns by `postMessage`
5. If conflict or missing session occurs, account access is cleared locally

### logout -> releaseDeviceAccess -> clear storage -> reboot

1. HTML app sets `reboot_logout_in_progress`
2. Redirect to `/logout`
3. `Logout.tsx` releases device lease, signs out Supabase, clears local state, preserves install id
4. Redirect to `/`

## 7. External Services and Integrations

### Supabase

Role:

- authentication
- profile storage
- backup storage
- trigger storage
- session/device lock storage

Client entry:

- `src/lib/supabase.ts`

Remote data actually used:

- `profiles.onboarding_done`
- `profiles.goal_days`
- `profiles.motivations`
- `profiles.backup_state`
- `profiles.last_backup_at`
- `profiles.plan`
- `triggers.label`
- `triggers.emoji`

### RevenueCat

Role:

- native purchase SDK and entitlement checks

Files:

- `src/lib/purchases.ts`
- `public/pre-compra.html`
- `supabase/functions/revenuecat-webhook/index.ts`

Real implementation notes:

- Web does not have a full purchase path
- native pre-purchase and logged-in init are both supported
- webhook updates `profiles.plan`

### Capacitor Preferences

Role:

- durable local onboarding snapshot independent of `reboot_state`

Files:

- `src/lib/localStore.ts`
- `src/pages/Onboarding.tsx`
- `src/pages/Intro.tsx`
- `src/pages/Dashboard.tsx`
- `src/pages/Logout.tsx`

### Blocker / Native APIs

Role:

- open external browser safely
- native VPN-based domain blocking
- VPN permission request
- basic native device info

Files:

- `src/lib/safeBrowser.ts`
- `src/lib/vpnControl.ts`
- `src/lib/vpnPermission.ts`
- `src/lib/nativeInfo.ts`

### Edge Functions Actually Present

- `supabase/functions/revenuecat-webhook/index.ts`

Role:

- accepts RevenueCat webhook events
- updates `profiles.plan` to `pro` or `free`

## 8. Architectural Tensions / Technical Debt

- The app has two client apps plus React bridge routes, so product flow is distributed rather than centrally modeled.

- Routing is hybrid:
  - React Router for bridge screens
  - manual redirects between route surfaces
  - internal `screen` state inside both HTML apps

- State is duplicated:
  - onboarding in `Preferences`
  - onboarding again in `reboot_state`
  - onboarding again partially in Supabase `profiles`

- Purchase is a soft gate, not a strong architectural boundary. The code generally allows onboarding even if purchase is unavailable or fails.

- `ProtectedRoute.tsx` exists but is not connected to the actual route tree.

- Device lock metadata is stored in the same `triggers` table used for user recovery triggers.

- Background sync and session lease renewal are iframe-driven from `pos-compra.html`, which is practical but opaque and timing-sensitive.

- `pos-compra.html` still contains bridge and migration residue, including `reboot_user_data` handling and comments about older bridge behavior.

- Blocker logic is split across:
  - shared TS helper
  - React config screen
  - inline HTML app logic
  - native VPN plugins

- Streak logic exists in both `runtimeState.ts` and `pos-compra.html`, increasing the chance of drift.

## 9. Normalization Priorities

- Centralize navigation and product-state ownership before changing feature behavior. This is the highest leverage cleanup because many other inconsistencies come from split state machines.

- Make onboarding persistence more explicit:
  - choose one local authoritative representation
  - derive the others from it

- Isolate session/device ownership from recovery trigger data in Supabase so account control and user content are no longer coupled.

- Replace hidden iframe orchestration with a more explicit sync/session service when the team is ready; until then, keeping the current mechanism may still be acceptable for MVP speed.

- Make purchase state explicit if the business model needs strict gating; until then, documenting the current soft-gate behavior is important.

- Keep the native wrappers and browser fallbacks as-is for MVP speed. They are pragmatic and already shield the rest of the app from hard platform branching.

- Decompose `public/pos-compra.html` gradually by subsystem rather than rewriting it wholesale. The highest value split points are:
  - runtime persistence hooks
  - sync/session integration
  - blocker logic
  - analytics derivation

## 10. File Map

### Entry / Routing

- `src/main.tsx`
- `src/App.tsx`
- `src/components/ProtectedRoute.tsx`

### React Bridge Screens

- `src/pages/Intro.tsx`
- `src/pages/Auth.tsx`
- `src/pages/Onboarding.tsx`
- `src/pages/Dashboard.tsx`
- `src/pages/SyncBackup.tsx`
- `src/pages/Logout.tsx`
- `src/pages/BlockScreen.tsx`
- `src/pages/BlockerConfig.tsx`

### HTML Apps

- `public/pre-compra.html`
- `public/pos-compra.html`

### Local State / Persistence

- `src/lib/runtimeState.ts`
- `src/lib/localStore.ts`

### Auth / Remote Client

- `src/lib/supabase.ts`
- `src/pages/Auth.tsx`
- `src/pages/Logout.tsx`

### Sync / Backup / Account Linkage

- `src/lib/syncService.ts`
- `src/pages/SyncBackup.tsx`
- `public/pos-compra.html`

### Session / Device Lock

- `src/lib/deviceAccess.ts`
- `src/pages/Auth.tsx`
- `src/pages/SyncBackup.tsx`
- `src/pages/Logout.tsx`
- `public/pos-compra.html`

### Purchases

- `src/lib/purchases.ts`
- `public/pre-compra.html`
- `supabase/functions/revenuecat-webhook/index.ts`

### Blocker / Native Integration

- `src/lib/safeBrowser.ts`
- `src/lib/nativeInfo.ts`
- `src/lib/vpnControl.ts`
- `src/lib/vpnPermission.ts`
- `src/pages/BlockerConfig.tsx`
- `src/pages/BlockScreen.tsx`
- `public/pos-compra.html`

### Tests

- `src/test/fluxo.test.ts`
- `src/test/deviceAccess.test.ts`
- `src/test/syncService.test.ts`
