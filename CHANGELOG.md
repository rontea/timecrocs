# Changelog

All notable changes to **timecrocs** are documented in this file.

## [1.0.0-beta] - 2026-12-23

### Added
- **Spark Cloud Mode (Static Firebase Hosting Support)**:
  - `src/App.tsx`: Detects non-JSON `/api/*` responses on static Hosting (`staticHostRef`) and falls back to Firestore allowlist verification (`checkUserEmailAllowedCloud`) and Super Admin verification (`getSuperAdminConfigCloud`) for main-app (`/`) access checks.
  - `src/components/AdminPortal.tsx`: Auto-detects static Hosting (`sparkMode`), authenticates Super Admins via Firebase Google Sign-In (`signInWithPopup`), verifies access against `systemConfig/superAdmin`, supports First-Run Setup (`saveSuperAdminConfigCloud`), password rotation, and installation reset (`resetSuperAdminConfigCloud`), and displays backend-required notices on Express-only tabs (`Mobile App Connect`, `Admin & Storage Tasks`, `Maintenance Mode`).
  - `src/components/SuperAdminPanel.tsx`: Added `cloudAdmin` mode powered by real-time Firestore `onSnapshot` subscriptions (`subscribeAllowedUsersCloud`) and CRUD (`addAllowedUserCloud`, `toggleAllowedUserCloud`, `removeAllowedUserCloud`).
  - `src/firebase/crypto.ts`: Added browser-side `hashPasswordPbkdf2` (PBKDF2-SHA256, 100,000 iterations, 16-byte random salt) for Spark Cloud Admin setup and password updates.
- **Template-Driven Firebase & Admin Config**:
  - Added `.firebaserc.example`, `firebase.example.json`, `firebase-applet-config.example.json`, and `admin-config.example.json` so personal project IDs and bootstrap admin emails stay out of version control.
  - Added `scripts/build-firestore-rules.mjs` and `npm run rules:build` to populate a single top-level `bootstrapAdminEmail()` function in gitignored `firestore.local.rules` from `admin-config.json` (used by both `isBootstrapOwner()` and `/allowedUsers` `allow list` in `firestore.rules`).

### Changed
- **Spark Cloud Admin Diagnostics (`src/components/AdminPortal.tsx`)**:
  - Updated `verifySparkAdmin` error handling to parse Firestore error details and surface targeted diagnostics with `FIREBASE_PROJECT_ID` and `FIRESTORE_DATABASE_ID` (distinguishing connection/offline database errors from `firestore.rules` permission denials).
- **Repo Hygiene & Secret Removal**:
  - Removed tracked `.firebaserc`, `firebase.json`, `firebase-applet-config.json`, and `public/assets/aistudio/*` from git and added `.firebaserc`, `firebase.json`, `firebase-applet-config.json`, `admin-config.json`, `firestore.local.rules`, and `public/assets/` to `.gitignore`.
  - Cleared hardcoded bootstrap owner email defaults from `firestore.rules`, `src/server/verifyFirebaseToken.ts` (`OWNER_RUNTIME_EMAIL = ''`), `src/firebase/firestoreService.ts` (`buildAllowedUsersQuery`, `syncAllowlistFromFirestoreToServer`), and `.env.example`.
- **Express Backend (`server.ts`)**:
  - Switched to `import 'dotenv/config'` at module entry so environment variables are loaded before downstream imports evaluate.
  - Added error logging in `/api/admin-auth/bootstrap`.
  - Added `app.all('/api/*', ...)` fallback returning JSON `404` instead of SPA HTML for unknown API routes.
- **Admin Gate Guardrails (`src/components/SuperAdminGateScreen.tsx`)**:
  - Added `Content-Type` JSON validation on `/api/admin-auth/login-default`, `/api/admin-auth/set-initial-password`, and `/api/admin-auth/bootstrap` to surface clear diagnostics when `/api/**` is not wired to the Express backend.
- **Dependencies & Metadata**:
  - Updated `esbuild` in `package.json` to `^0.28.0` for `vite` 8 compatibility and added `package-lock.json`.
  - Updated `src/constants/appInfo.ts` (`githubUrl` to `https://github.com/rontea/timecrocs`, `@google/genai` `3.9.0`, `esbuild` `0.28.0`), standardized `timecrocs` naming across `src/server/aiScheduler.ts`, `doc/security_spec.md`, and `doc/walkthrough.md`, and clarified P2P sync as basic XOR obfuscation in `src/constants/appInfo.ts`, `src/components/SettingsView.tsx`, and `src/components/SyncModal.tsx`.

### Documentation
- Rewrote `README.md`, `doc/README.md`, and `doc/FIREBASE.md` with template-based local config setup, `admin-config.json` + `bootstrapAdminEmail()` + `npm run rules:build` instructions, `git rm -r --cached` cleanup guidance, Spark vs. Blaze deployment paths, quick deployment tips, and expanded troubleshooting steps.
