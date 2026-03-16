# CLEANUP PLAN

## 1. Overview

This plan is for safe cleanup and stabilization of the current MVP-stage codebase without breaking the app’s launchable flow.

Constraints for this plan:

- preserve current behavior by default
- prefer low-risk cleanup first
- do not rewrite the hybrid architecture right now
- do not migrate the HTML apps to React right now
- only label something as safe to remove when the repository strongly supports that conclusion

The app is currently functional but structurally hybrid:

- React/Vite bridge screens
- `public/pre-compra.html` acquisition app
- `public/pos-compra.html` main product app
- Supabase auth/backup/session lock
- RevenueCat purchase logic
- local runtime state plus Capacitor `Preferences`
- native blocker integrations

That means cleanup should focus on clarity, dead residue, duplication control, and safer subsystem boundaries, not wholesale redesign.

## 2. Audit Summary

High-level cleanup opportunity categories found in the current repo:

- confirmed unreferenced React files/components exist
- some routes/components are present but not mounted into the live route flow
- there is clear duplication across storage layers:
  - onboarding in `Preferences`
  - onboarding/runtime profile in `reboot_state`
  - onboarding mirror in Supabase
- there is clear duplication across logic layers:
  - streak logic in both TS helpers and `pos-compra.html`
  - blocker state in both `reboot_state` and legacy `blockerActive`
- there is bridge/migration residue:
  - `reboot_user_data` bridge still exists in `pos-compra.html`
  - comments indicate older bridge behavior
- there are extremely large files with many responsibilities:
  - `public/pos-compra.html` ~6923 lines
  - `public/pre-compra.html` ~1817 lines
  - `src/pages/Onboarding.tsx` ~736 lines
  - `src/lib/syncService.ts` ~558 lines
- some subsystem boundaries are weak:
  - device lock stored in `triggers`
  - hidden iframe sync/lease orchestration in HTML app
  - boot logic duplicated across bridge pages
- there are likely cleanup wins in naming/comments/encoding quality, but some are cosmetic and should not be prioritized over stability

## 3. Confirmed Safe Cleanup Candidates

These items look safe to remove or simplify now based on current repository references.

### Item
`src/pages/Paywall.tsx`

Why it appears safe:

- It is not routed in `src/App.tsx`
- No imports or references were found elsewhere in `src/` or `public/`
- The actual paywall used by the product is in `public/pre-compra.html`

Confidence level:

- High

Affected files:

- `src/pages/Paywall.tsx`

Regression risk:

- Low, if removed carefully and after smoke-checking funnel/paywall behavior in `pre-compra.html`

### Item
`src/pages/NativeTest.tsx`

Why it appears safe:

- It is not routed in `src/App.tsx`
- No imports or references were found elsewhere
- It looks like an internal/debug screen for native plugin verification

Confidence level:

- High

Affected files:

- `src/pages/NativeTest.tsx`

Regression risk:

- Low for production flow
- Moderate for internal native debugging workflow, so removal should only happen if you do not rely on it manually

### Item
`src/pages/Index.tsx`

Why it appears safe:

- It is not routed in `src/App.tsx`
- The actual root route uses `src/pages/Intro.tsx`
- No other references were found

Confidence level:

- High

Affected files:

- `src/pages/Index.tsx`

Regression risk:

- Low

### Item
`src/components/AnimatedTextCycle.tsx`

Why it appears safe:

- No imports or component usage were found
- `Intro.tsx` implements its own word-cycling logic directly instead

Confidence level:

- High

Affected files:

- `src/components/AnimatedTextCycle.tsx`

Regression risk:

- Low

### Item
`src/components/NavLink.tsx`

Why it appears safe:

- No imports or usage were found
- It is a compatibility wrapper, but the active app does not appear to use it

Confidence level:

- High

Affected files:

- `src/components/NavLink.tsx`

Regression risk:

- Low

### Item
`src/components/ProtectedRoute.tsx`

Why it appears safe:

- No imports or usage were found
- `src/App.tsx` does not wrap any routes with it
- The current app relies on redirect logic in `Intro`, `Dashboard`, and `pos-compra.html` instead

Confidence level:

- High

Affected files:

- `src/components/ProtectedRoute.tsx`

Regression risk:

- Low to moderate
- Low from current behavior standpoint
- Moderate only if a teammate assumes it is planned for imminent use

## 4. Cleanup Candidates Requiring Manual Verification

These areas look removable or simplifiable, but confidence is not high enough for automatic deletion.

### Item
`src/pages/Dashboard.tsx`

Why it looks removable:

- It is not the real dashboard UI
- It mostly acts as a bridge into `/pos-compra.html`

Why confidence is not high enough:

- It is actively routed at `/dashboard`
- External links, bookmarks, or native flows may still depend on it

How to verify safely:

- Search outside the repo for any links/docs pointing to `/dashboard`
- Run the minimum launch regression suite after temporarily rerouting or removing it

### Item
`sessionStorage.reboot_user_data` bridge logic

Why it looks removable:

- `pos-compra.html` comments suggest bridge usage is legacy residue
- much of the app now relies on `reboot_state`

Why confidence is not high enough:

- `pos-compra.html` still reads it in `initApp()`
- tests in `src/test/fluxo.test.ts` still mention the bridge shape
- removing it carelessly could break hidden handoff assumptions

How to verify safely:

- instrument where `reboot_user_data` is actually written at runtime
- run onboarding, restore, and boot regression cases with logging enabled

### Item
Legacy `localStorage.blockerActive`

Why it looks removable:

- blocker activation already exists in `reboot_state.blockerActive`

Why confidence is not high enough:

- `runtimeState.ts` still backfills from `blockerActive`
- `pos-compra.html` uses it directly
- blocker startup on native still reads it

How to verify safely:

- first centralize reads/writes
- then test blocker off/on, app restart, and native VPN restart behavior

### Item
Device lock storage in `triggers`

Why it looks removable or separable:

- it is conceptually the wrong table for session ownership

Why confidence is not high enough:

- it is actively load-bearing for login, sync, heartbeat, and logout
- changing it is not cleanup-only; it is a real data model change

How to verify safely:

- only revisit after shipping MVP or after creating a parallel lock table and migration path

### Item
`src/pages/BlockerConfig.tsx` versus blocker management in `public/pos-compra.html`

Why it looks overlapping:

- both manage blocker-related state

Why confidence is not high enough:

- React config page handles custom domain editing
- HTML app handles blocker activation and status
- both are part of current behavior

How to verify safely:

- map exactly which entry points expose each UI
- only consolidate after blocker regressions are fully covered

### Item
`src/lib/vpnControl.ts` and `src/lib/vpnPermission.ts`

Why they look partly optional:

- only clearly referenced by `NativeTest.tsx`
- `pos-compra.html` talks directly to `window.Capacitor.Plugins.*` instead of these wrappers

Why confidence is not high enough:

- they may still be intended as the future wrapper path
- deleting them now would reduce native testability and create inconsistency with other wrappers

How to verify safely:

- decide whether the project wants wrapper-first native integrations
- if yes, keep and eventually migrate HTML usage to the wrappers

## 5. Structural Cleanup Opportunities

These are not “delete now” tasks. They are organization improvements that can preserve behavior while making future work safer.

### Opportunity
Extract shared boot recovery logic

Why:

- `Intro.tsx` and `Dashboard.tsx` both reconstruct runtime state from `Preferences`

Targets:

- `src/pages/Intro.tsx`
- `src/pages/Dashboard.tsx`
- possibly new helper in `src/lib/`

Benefit:

- one recovery path instead of duplicated setup reconstruction logic

### Opportunity
Centralize streak calculation ownership

Why:

- streak is derived in `src/lib/runtimeState.ts`
- streak is also derived in `public/pos-compra.html`

Targets:

- `src/lib/runtimeState.ts`
- `public/pos-compra.html`

Benefit:

- fewer chances for drift in progress-related behavior

### Opportunity
Clarify blocker state ownership

Why:

- blocker state lives in both `reboot_state.blockerActive` and `localStorage.blockerActive`

Targets:

- `src/lib/runtimeState.ts`
- `src/lib/safeBrowser.ts`
- `public/pos-compra.html`
- `src/pages/BlockerConfig.tsx`

Benefit:

- less ambiguity about which value should be trusted

### Opportunity
Split `syncService.ts` by responsibility

Why:

- `src/lib/syncService.ts` handles:
  - account info
  - upload
  - download
  - merge logic
  - onboarding merge
  - trigger merge
  - schema-specific error formatting

Targets:

- `src/lib/syncService.ts`

Benefit:

- easier debugging and safer future changes to backup logic

### Opportunity
Split `Onboarding.tsx` into step components or local modules

Why:

- it is a long component with mixed rendering, validation, and persistence logic

Targets:

- `src/pages/Onboarding.tsx`

Benefit:

- easier to change onboarding copy or steps without touching save logic

### Opportunity
Document and isolate iframe-driven background sync

Why:

- hidden iframe orchestration is easy to miss and easy to break

Targets:

- `public/pos-compra.html`
- `src/pages/SyncBackup.tsx`

Benefit:

- lower risk for auth/sync/session-related changes

### Opportunity
Reduce direct plugin access from `pos-compra.html`

Why:

- HTML app directly calls `window.Capacitor.Plugins.VpnControl` and `VpnPermission`
- TS wrappers already exist for some native APIs

Targets:

- `public/pos-compra.html`
- `src/lib/vpnControl.ts`
- `src/lib/vpnPermission.ts`

Benefit:

- fewer integration points and easier browser/native fallback handling

### Opportunity
Clean up naming and comments around bridge residue

Why:

- some comments describe behavior that has partially changed
- bridge-related names like `reboot_user_data` and “legacy” comments increase confusion

Targets:

- `public/pos-compra.html`
- `src/test/fluxo.test.ts`
- relevant bridge logic in `src/pages/*`

Benefit:

- faster onboarding for future maintenance

## 6. Do Not Touch Yet

These areas are messy, but they are high-risk relative to cleanup benefit right now.

### Do not broadly refactor `public/pos-compra.html`

Why:

- it is the real daily-use product app
- it owns dashboard, analytics, journal, relapse, library, blocker, settings, games, sync hooks, and logout entry
- broad edits create high regression risk

Recommended approach:

- only do narrow, isolated extractions with strong regression coverage

### Do not broadly refactor `public/pre-compra.html`

Why:

- it is the real acquisition funnel and paywall
- even though it is old-style and inline-heavy, it is load-bearing

Recommended approach:

- restrict cleanup to obvious dead helpers or comment/naming clarity unless you are actively improving funnel behavior

### Do not change purchase/onboarding coupling yet

Why:

- purchase is currently a soft gate by implementation
- tightening it is a behavior change, not a cleanup

Recommended approach:

- only revisit once business/product intent is explicit

### Do not move device lock off `triggers` yet

Why:

- this is architecture debt, but it is critical auth/session infrastructure
- changing it requires a migration plan, not a cleanup pass

### Do not remove legacy blocker key yet

Why:

- both TS helpers and `pos-compra.html` still depend on it

### Do not replace iframe background sync yet

Why:

- it is fragile, but it currently coordinates backup and session lease behavior
- replacing it is subsystem redesign, not cleanup

## 7. Staged Cleanup Plan

### Stage 1: Dead Code and Obvious Residue

Goals:

- remove high-confidence unreferenced files
- reduce noise for future maintainers

Files/subsystems:

- `src/pages/Paywall.tsx`
- `src/pages/NativeTest.tsx` if internal debug screen is no longer needed
- `src/pages/Index.tsx`
- `src/components/AnimatedTextCycle.tsx`
- `src/components/NavLink.tsx`
- `src/components/ProtectedRoute.tsx`

Risk:

- Low

Expected outcome:

- smaller surface area
- less confusion about what is actually active

Behavior change allowed:

- No

Regression tests to run:

- Minimum Launch Regression Suite
- especially:
  - first open
  - returning user boot
  - login -> sync -> app
  - funnel to onboarding to app

### Stage 2: Naming, Comments, and Traceability Cleanup

Goals:

- improve maintainability without changing logic
- remove obsolete or misleading comments
- add short clarifying comments around tricky flows

Files/subsystems:

- `src/pages/Intro.tsx`
- `src/pages/Dashboard.tsx`
- `src/pages/SyncBackup.tsx`
- `src/pages/Logout.tsx`
- `public/pre-compra.html`
- `public/pos-compra.html`
- `src/test/fluxo.test.ts`

Risk:

- Low

Expected outcome:

- clearer ownership of bridge pages and hybrid flow
- less confusion about legacy/session bridge behavior

Behavior change allowed:

- No

Regression tests to run:

- Critical Smoke Tests
- Auth / Session Regressions
- Sync / Backup Regressions

### Stage 3: Low-Risk Structural Hardening

Goals:

- reduce duplication in boot/runtime logic
- isolate side effects behind clearer helpers

Files/subsystems:

- shared boot/setup recovery logic
- streak calculation ownership
- blocker state access helpers
- logout helper extraction

Likely targets:

- `src/pages/Intro.tsx`
- `src/pages/Dashboard.tsx`
- `src/lib/runtimeState.ts`
- `src/pages/Logout.tsx`
- `public/pos-compra.html`

Risk:

- Moderate

Expected outcome:

- fewer duplicate logic paths
- safer future edits in boot, streak, blocker, and logout

Behavior change allowed:

- No

Regression tests to run:

- Critical Smoke Tests
- Core Flow Regressions
- Habit Loop Regressions
- Blocker / Native Regressions
- Recovery / Edge-State Regressions

### Stage 4: Sync/Auth Boundary Cleanup

Goals:

- make the highest-risk cross-system flows easier to understand
- reduce accidental breakage in account-linked flows

Files/subsystems:

- `src/lib/syncService.ts`
- `src/pages/SyncBackup.tsx`
- `src/lib/deviceAccess.ts`
- related iframe hooks in `public/pos-compra.html`

Risk:

- Moderate to high

Expected outcome:

- clearer sync responsibilities
- better separation between:
  - account linkage
  - restore/upload
  - session lease handling

Behavior change allowed:

- No, unless explicitly planned and tested as product work

Regression tests to run:

- all Auth / Session Regressions
- all Sync / Backup Regressions
- Recovery / Edge-State Regressions

### Stage 5: Post-MVP Structural Cleanup

Goals:

- improve long-term maintainability of giant files and hybrid boundaries

Files/subsystems:

- `public/pos-compra.html`
- `public/pre-compra.html`
- `src/pages/Onboarding.tsx`

Risk:

- High

Expected outcome:

- better modularity, but only if done gradually and with strong regression discipline

Behavior change allowed:

- Prefer no, but this stage is the first place where scoped behavior cleanups may realistically be bundled with refactor work

Regression tests to run:

- full `REGRESSION_CHECKLIST.md`

## 8. Recommended Cleanup Order

Safest practical order for a solo builder:

1. Remove or archive only the highest-confidence unreferenced files:
   - `Index.tsx`
   - `AnimatedTextCycle.tsx`
   - `NavLink.tsx`
   - `ProtectedRoute.tsx`
   - `Paywall.tsx`
   - `NativeTest.tsx` only if you do not use it manually
2. Clean comments/naming around bridge behavior and subsystem ownership
3. Extract shared boot/setup-recovery logic
4. Centralize repeated small helpers:
   - streak derivation
   - blocker state reads/writes
   - logout cleanup helpers
5. Refactor `syncService.ts` internally without changing public behavior
6. Only after the above, consider deeper cleanup inside the HTML apps

## 9. Regression Protection

Use `REGRESSION_CHECKLIST.md` selectively by stage.

### After Stage 1

Run:

- Critical Smoke Tests
- Test 7: Pre-Purchase Funnel Screen Progression
- Test 10: Dashboard Basic Rendering
- Test 11 or 12: one auth route sanity check

### After Stage 2

Run:

- Critical Smoke Tests
- Test 8: Onboarding Validation and Save
- Test 19: Missing Session During Foreground Sync
- Test 35 and 36: blocker inactive/active behavior

### After Stage 3

Run:

- all Critical Smoke Tests
- Test 6: Preferences fallback rebuild
- Test 27: Streak derived from `dataInicio`
- Test 31: Relapse resets streak and updates goal
- Test 39 and 40: corrupted/missing local state recovery

### After Stage 4

Run:

- all Auth / Session Regressions
- all Sync / Backup Regressions
- Test 42: logout-in-progress suppresses background sync

### After Stage 5

Run:

- the full checklist

## 10. Optional Future Refactors

These are not immediate cleanup tasks. They may help later if the product survives MVP and starts accruing more changes.

### Optional future refactor
Create a shared “hybrid app bridge” module

- Small scope:
  - centralize redirects between React and HTML apps
  - document handoff payloads and keys

### Optional future refactor
Create a dedicated backup/session module boundary

- Small scope:
  - keep current iframe mechanism
  - but isolate message formats, frame ids, and mode names in one place

### Optional future refactor
Split `pos-compra.html` by extracted script modules before any UI migration

- Small scope:
  - extract pure logic first, not markup
  - candidates:
    - analytics engine
    - relapse engine
    - journal engine
    - sync/session hooks

### Optional future refactor
Introduce a single authoritative local onboarding adapter

- Small scope:
  - one module responsible for reading/writing:
    - `Preferences`
    - `reboot_state`
    - optional bridge payload

