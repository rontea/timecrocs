# Firebase Setup & Deployment Guide

This guide documents **how Firebase is configured and wired** inside timecrocs and **how to deploy it to Firebase** (Firestore Security Rules, Firebase Hosting + Cloud Run, or Firebase App Hosting).

---

## Table of Contents

1. [How Firebase Is Set Up in This Project](#how-firebase-is-set-up-in-this-project)
   - [Project & Named Database Configuration (`firebase-applet-config.json`)](#1-project--named-database-configuration-firebase-applet-configjson)
   - [Client SDK Initialization (`src/firebase/config.ts`)](#2-client-sdk-initialization-srcfirebaseconfigts)
   - [Data Schema & Security Rules (`firebase-blueprint.json` & `firestore.rules`)](#3-data-schema--security-rules-firebase-blueprintjson--firestorerules)
   - [Server-Side Token Verification (`src/server/verifyFirebaseToken.ts`)](#4-server-side-token-verification-srcserververifyfirebasetokents)
   - [Client-to-Server Auth Fetch (`src/firebase/authFetch.ts`)](#5-client-to-server-auth-fetch-srcfirebaseauthfetchts)
2. [Configuring Your Own Firebase Project](#configuring-your-own-firebase-project)
3. [Deploying Firestore Security Rules](#deploying-firestore-security-rules)
4. [Deploying the Application to Firebase](#deploying-the-application-to-firebase)
   - [Option 1 (Recommended): Firebase Hosting + Cloud Run (Full-Stack)](#option-1-recommended-firebase-hosting--cloud-run-full-stack)
   - [Option 2: Firebase App Hosting (`apphosting.yaml`)](#option-2-firebase-app-hosting-apphostingyaml)
   - [Option 3: Firebase Hosting Static SPA Only (Frontend Only)](#option-3-firebase-hosting-static-spa-only-frontend-only)
5. [Post-Deployment Verification Checklist](#post-deployment-verification-checklist)
6. [Firebase-Specific Troubleshooting](#firebase-specific-troubleshooting)

---

## How Firebase Is Set Up in This Project

timecrocs uses **Firebase Authentication (Google Sign-In)** and **Cloud Firestore** on the client, paired with stateless **RS256 Firebase ID Token verification** on the Express (`server.ts`) backend.

### 1. Project & Named Database Configuration (`firebase-applet-config.json`)

All Firebase project identifiers live in `/firebase-applet-config.json` at the repository root:

```json
{
  "projectId": "<your-firebase-project-id>",
  "appId": "1:<sender-id>:web:<app-hash>",
  "apiKey": "<firebase-web-api-key>",
  "authDomain": "<your-firebase-project-id>.firebaseapp.com",
  "firestoreDatabaseId": "(default)",
  "storageBucket": "<your-firebase-project-id>.firebasestorage.app",
  "messagingSenderId": "<sender-id>",
  "measurementId": "",
  "oAuthClientId": "<google-oauth-client-id>",
  "recaptchaSiteKey": ""
}
```

> **Important:** `firebase-applet-config.json` is gitignored (copy from `firebase-applet-config.example.json`). Use `"(default)"` on the free Spark plan, or your exact named database ID if using a custom Firestore database on Blaze. Any CLI deployment (`firebase.json`), REST call, or SDK initialization must reference that exact `firestoreDatabaseId`.

### 2. Client SDK Initialization (`src/firebase/config.ts`)

`src/firebase/config.ts` imports `firebase-applet-config.json` directly and configures:

- **Firebase App**: `initializeApp(firebaseConfig)`
- **Firebase Auth**: `getAuth(app)` with `GoogleAuthProvider` (`prompt: 'select_account'`)
- **Named Firestore Instance**:
  ```ts
  export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  ```
  Passing `firebaseConfig.firestoreDatabaseId` as the second argument to `getFirestore(...)` is mandatory when using a named database; omitting it routes queries to `(default)` and causes missing-document or permission errors.
- **Boot Connectivity Probe (`testConnection()`)**: Runs `getDocFromServer(doc(db, 'test', 'connection'))` on startup (permitted by `match /test/connection` in `firestore.rules`) to detect offline/misconfigured Firestore connections early.

### 3. Data Schema & Security Rules (`firebase-blueprint.json` & `firestore.rules`)

- **`/firebase-blueprint.json`**: Declares the JSON Schema entity definitions and Firestore collection paths:
  - `/users/{userId}` — Private user profile
  - `/users/{userId}/tags/{tagId}` — Custom tags & audio alert settings
  - `/users/{userId}/events/{eventId}` — Calendar events & appointments
  - `/users/{userId}/prompts/{promptId}` — Prompt Studio templates
  - `/users/{userId}/tasks/{taskId}` — Kanban & quick tasks
  - `/users/{userId}/todos/{todoId}` — Quick & long-form todos with subtasks
  - `/users/{userId}/notes/{noteId}` — Sticky notes & rich-text documents
  - `/users/{userId}/birthdays/{birthdayId}` — Birthday reminders
  - `/users/{userId}/contacts/{contactId}` — Private contacts directory
  - `/users/{userId}/subscriptions/{subscriptionId}` — Subscription & billing monitors
  - `/users/{userId}/projects/{projectId}` — Projects & deadlines
  - `/users/{userId}/workChunks/{chunkId}` — Ordered project work chunks (validated against parent project existence)
  - `/users/{userId}/projectTasks/{taskId}` — Project tasks & subtasks (validated against parent project existence)
  - `/users/{userId}/monthlyGoals/{goalId}` — 12-month goals & ratings
  - `/users/{userId}/ratingScales/{scaleId}` — Custom rating scales
  - `/users/{userId}/goalDefinitions/{goalDefId}` — Standalone goal library items
  - `/users/{userId}/archive/{archiveId}` — Soft-deleted items staging archive
  - `/users/{userId}/timers/{timerId}` — Cloud-synced countdown timers
  - `/users/{userId}/outlookSettings/{settingId}` & `/users/{userId}/outlookMessages/{messageId}` — Outlook monitor config & alerts
  - `/systemConfig/superAdmin` — Hashed Super Admin metadata (Super Admin only; `list` denied)
  - `/allowedUsers/{emailId}` — Google Sign-In allowlist managed by Super Admin
- **`/firestore.rules`**:
  - Default-deny root rule (`match /{document=**} { allow read, write: if false; }`).
  - Requires Google Sign-In with verified email (`isVerified()`: `request.auth.token.email_verified == true && request.auth.token.firebase.sign_in_provider == 'google.com'`).
  - Enforces strict per-UID owner isolation, immutable `id`/`ownerId`/`createdAt`, server timestamps (`request.time`), bounded field sizes/enums matching `firebase-blueprint.json`, and `exists()` parent checks for `workChunks` and `projectTasks`.
- **Security Rules Linting & Spec**:
  - `/eslint.config.mjs` enables `@firebase/eslint-plugin-security-rules` (`flat/recommended`).
  - `/doc/security_spec.md` and `/firestore.rules.test.ts` document the adversarial test cases ("Dirty Dozen") enforced by `firestore.rules`.

### 4. Server-Side Token Verification (`src/server/verifyFirebaseToken.ts`)

timecrocs does **not** require `firebase-admin` service account keys (which can be restricted on Starter/Google-hosted projects). Instead, `requireGoogleFirebaseAuth` in `src/server/verifyFirebaseToken.ts`:

1. Extracts the `Authorization: Bearer <idToken>` header on `/api/*` requests (excluding `/api/maintenance`, `/api/admin-auth/*`, `/api/super-admin/*`, `/api/admin/*`, `/api/mobile/v1/*`, `/api/outlook/auth/callback`, and mobile-key requests to `/api/ai/schedule-chat` or `/api/prompt/test`).
   - *Note*: `/api/maintenance` and `/api/admin/maintenance` manage the app-wide Maintenance Mode toggle; `/api/mobile/v1/*` uses pairing keys (`X-Mobile-Client-Key` or `Authorization: Bearer tc_mob_...`) managed via QR code in `/admin` (**Mobile App Connect**) — see **[MOBILE.md](./MOBILE.md)**.
2. Fetches Google's public X.509 certificates (`https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com`) with `Cache-Control` caching.
3. Verifies the `RS256` signature via Node's `crypto.createVerify('RSA-SHA256')`.
4. Validates `aud` (`projectId`), `iss` (`https://securetoken.google.com/<projectId>`), `exp`, `iat`, `auth_time`, `email_verified === true`, and `firebase.sign_in_provider === 'google.com'`.
5. Enforces the `/admin` allowlist (`checkEmailAllowedForMainApp`):
   - Checks the local SQLite `allowed_users` table when populated.
   - If SQLite has no synced allowlist yet (e.g., fresh deploy or container restart), performs a fail-closed Firestore REST API lookup on `/projects/{projectId}/databases/{firestoreDatabaseId}/documents/allowedUsers/{email}` using the caller's own verified Google ID token.

### 5. Client-to-Server Auth Fetch (`src/firebase/authFetch.ts`)

All authenticated frontend requests to `/api/*` use `authFetch(...)`, which calls `user.getIdToken()` on the active Firebase Auth user and attaches `Authorization: Bearer <idToken>`.

---

## Configuring Your Own Firebase Project

If you are setting up timecrocs against a brand-new or self-hosted Firebase project:

1. **Create / Select a Firebase Project** in the [Firebase Console](https://console.firebase.google.com/).
2. **Register a Web App**:
   - Click **`+ Add app`** → **`</>` (Web)** → **Register app**.
   - On **Add Firebase SDK**, pick **`Use npm`**. Skip `npm install firebase` (already installed) and click **Continue to console** — you do not paste the config back into Firebase Console.
3. **Enable Google Authentication**:
   - Use **Search for products** (or expand **Security**) → **Authentication → Get started → Sign-in method → Google → Enable → Save**.
   - Go to **Authentication → Settings → Authorized domains** and add:
     - `localhost` (local dev)
     - `<your-project-id>.web.app` and `<your-project-id>.firebaseapp.com` (Firebase Hosting)
     - Your Cloud Run URL (`*.run.app`) and any custom domain.
4. **Create a Cloud Firestore Database**:
   - Expand **Databases & Storage → Firestore Database → Create database**.
   - Choose **Start in production mode** and keep **`(default)`** *(recommended on Spark — creating named/extra databases requires Blaze billing)*.
5. **Create Your Local Config Files from the `.example` Templates** *(gitignored so your project IDs stay out of public repos)*:
   - Copy **`firebase-applet-config.example.json`** → **`/firebase-applet-config.json`**, paste the plain **JSON** values (`projectId`, `appId`, `apiKey`, `authDomain`, `storageBucket`, `messagingSenderId`, `measurementId`) with **no** `const firebaseConfig =` and **no** trailing `]`, and set `firestoreDatabaseId` to `"(default)"` (or your named database ID).
   - Copy **`.firebaserc.example`** → **`/.firebaserc`** and run `firebase use <your-project-id>` (or edit `"default"`).
   - Copy **`firebase.example.json`** → **`/firebase.json`** (`"database": "(default)"`). If deploying the Express backend on **Blaze**, add the `/api/**` Cloud Run rewrite block.
   - *(Note: Firebase Web config is public and safe in browser bundles; keep `.env`, `*.sqlite*`, and any service account JSONs private, and optionally restrict the Web API key to your own domain(s) in Google Cloud Console.)*
6. **Set Your Bootstrap Owner Email via `admin-config.json` (No Manual Rules Editing)**:
   - `/firestore.rules` defines a single blank `bootstrapAdminEmail()` function at the top (`return '';`), referenced by both `isBootstrapOwner()` and `/allowedUsers` `allow list`, so there is only one place to update and both checks stay in sync. `OWNER_RUNTIME_EMAIL` in `/src/server/verifyFirebaseToken.ts` is also blank (`''`) and fails closed until configured.
   - **Never** put real secrets (API keys, passwords, or tokens) in `firestore.rules`.
   - Copy **`admin-config.example.json`** → **`admin-config.json`** (gitignored), set `"bootstrapAdminEmail"` to your lowercase Google email, and run:
     ```bash
     npm run rules:build
     ```
     This populates `bootstrapAdminEmail()` in gitignored **`firestore.local.rules`** (referenced by `firebase.example.json`), keeping your email completely out of git. *(Firestore Security Rules run on Google's servers and cannot directly import a JSON/JS config file at runtime; the browser app does not load `admin-config.json` either.)*
   - For full-stack backend mode (Blaze), set `SUPER_ADMIN_EMAIL` via environment variable or Google Cloud Secret Manager.
   - On the free **Spark plan**, `/admin` automatically uses verified Google Sign-In + Firestore security rules with zero hardcoded passwords and no server secrets required; once signed in as your bootstrap owner, you can configure your username, delegated `adminEmail`, and PBKDF2-SHA256 password hash inside the `/admin` UI.
7. **Lint Security Rules Locally**:
   ```bash
   npm run rules:build
   npx eslint firestore.local.rules
   ```
   Ensure zero errors are reported before deploying rules.

---

## Deploying Firestore Security Rules

Install and authenticate the [Firebase CLI](https://firebase.google.com/docs/cli):

```bash
npm install -g firebase-tools
firebase login
```

Create `.firebaserc` (from `.firebaserc.example`) and `firebase.json` (from `firebase.example.json`), then generate `firestore.local.rules` from `admin-config.json`:

```json
{
  "projects": {
    "default": "YOUR_PROJECT_ID"
  }
}
```

```json
{
  "firestore": {
    "database": "(default)",
    "rules": "firestore.local.rules"
  }
}
```

*(If you created a named Firestore database on Blaze instead of `(default)`, set `"database"` to that named database ID.)*

Generate and deploy the Firestore rules:

```bash
npm run rules:build
npx eslint firestore.local.rules
firebase deploy --only firestore:rules
```

---

## Deploying the Application to Firebase

Because timecrocs is a **full-stack Express (`server.ts`) + React SPA (`dist/`)** application (the backend handles `/api/prompt/test` for Gemini, `/api/admin-auth/*` and `/api/super-admin/*` for `/admin`, `/api/outlook/*`, and local SQLite persistence), **static Firebase Hosting alone will not run `/api/*` routes**. Choose one of the Firebase deployment topologies below:

### Option 1 (Recommended): Firebase Hosting + Cloud Run (Full-Stack)

In this setup, **Firebase Hosting** serves the compiled Vite frontend (`dist/`) over a global CDN and rewrites all `/api/**` traffic on the **same origin** to **Cloud Run** running `server.ts`.

#### Step 1: Enable Required Google Cloud / Firebase Services
- Ensure your Firebase project is on the **Blaze (Pay-as-you-go)** plan (required for Cloud Run + Hosting Cloud Run rewrites).
- Enable the **Cloud Run API** and **Cloud Build API** in Google Cloud Console.

#### Step 2: Review the Included `Dockerfile` & `.dockerignore`
Both files are already present in the project root (configured for Node 22 LTS, `npm install`, `tsx` in runtime `dependencies`, and `SQLITE_DB_PATH=/app/data/chronos_app.sqlite`):
```dockerfile
FROM node:22-slim

# Required to compile better-sqlite3 native bindings if prebuilt binaries are unavailable
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build && mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=3000
ENV SQLITE_DB_PATH=/app/data/chronos_app.sqlite
EXPOSE 3000

CMD ["npm", "start"]
```

#### Step 3: Deploy the Backend Container to Cloud Run
Run `gcloud run deploy` in your Firebase project (replace region and secrets as needed; `asia-southeast1` matches the Cloud Run example below):

```bash
gcloud config set project YOUR_PROJECT_ID

gcloud run deploy timecrocs \
  --source . \
  --platform managed \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --port 3000 \
  --set-env-vars "NODE_ENV=production,APP_URL=https://YOUR_PROJECT_ID.web.app,SUPER_ADMIN_USERNAME=superadmin" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest,SUPER_ADMIN_DEFAULT_PASSWORD=SUPER_ADMIN_DEFAULT_PASSWORD:latest,ADMIN_SESSION_SECRET=ADMIN_SESSION_SECRET:latest"
```

> **Note on SQLite in Cloud Run:** Cloud Run container filesystems are ephemeral across instance restarts/scale-to-zero. User workspace data synced to Cloud Firestore persists across restarts; for persistent `/admin` SQLite state (`SQLITE_DB_PATH`, defaulting to `/app/data/chronos_app.sqlite` in Docker), mount a persistent volume at `/app/data` (or migrate remaining SQLite-only config into Firestore).

#### Step 4: Verify `firebase.json` for Hosting + Cloud Run + Firestore Rules
In your local gitignored `/firebase.json` (copied from `firebase.example.json`), add the `/api/**` rewrite above `"**"`:
```json
{
  "firestore": {
    "database": "(default)",
    "rules": "firestore.local.rules"
  },
  "hosting": {
    "public": "dist",
    "ignore": [
      "firebase.json",
      "**/.*",
      "**/node_modules/**"
    ],
    "rewrites": [
      {
        "source": "/api/**",
        "run": {
          "serviceId": "timecrocs",
          "region": "asia-southeast1"
        }
      },
      {
        "source": "**",
        "destination": "/index.html"
      }
    ]
  }
}
```

#### Step 5: Build & Deploy to Firebase
```bash
npm run lint
npm run rules:build
npx eslint firestore.local.rules
npm run build
firebase deploy --only hosting,firestore:rules
```

Your app will be live at `https://<your-firebase-project-id>.web.app` (and `https://<your-firebase-project-id>.firebaseapp.com`), with `/`, `/admin`, and `/api/*` all working under the same HTTPS origin.

---

### Option 2: Firebase App Hosting (`apphosting.yaml`)

[Firebase App Hosting](https://firebase.google.com/docs/app-hosting) builds and runs Node.js full-stack apps directly from a GitHub repository.

1. Create `apphosting.yaml` in the project root:
   ```yaml
   runConfig:
     cpu: 1
     memoryMiB: 512
     minInstances: 0
     maxInstances: 3

   env:
     - variable: NODE_ENV
       value: production
     - variable: APP_URL
       value: https://<your-app-hosting-domain>
     - variable: SUPER_ADMIN_USERNAME
       value: superadmin
     - variable: GEMINI_API_KEY
       secret: GEMINI_API_KEY
     - variable: SUPER_ADMIN_DEFAULT_PASSWORD
       secret: SUPER_ADMIN_DEFAULT_PASSWORD
     - variable: ADMIN_SESSION_SECRET
       secret: ADMIN_SESSION_SECRET
   ```
2. Store secrets in Cloud Secret Manager and grant access via Firebase CLI:
   ```bash
   firebase apphosting:secrets:set GEMINI_API_KEY
   firebase apphosting:secrets:set SUPER_ADMIN_DEFAULT_PASSWORD
   firebase apphosting:secrets:set ADMIN_SESSION_SECRET
   ```
3. In the **Firebase Console → App Hosting**, connect your GitHub repository and branch. App Hosting runs `npm run build` and starts `npm start` (`tsx server.ts`) automatically on `PORT`.
4. Deploy Firestore rules separately via `firebase deploy --only firestore:rules`.

---

### Option 3: Firebase Hosting Static SPA Only (Frontend Only)

If you only want to serve the compiled frontend bundle (`dist/`) on Firebase Hosting (without the Express `server.ts` backend):

1. Build the Vite bundle:
   ```bash
   npm run build
   ```
2. Configure `firebase.json` (from `firebase.example.json`) without the `/api/**` Cloud Run rewrite:
   ```json
   {
     "firestore": {
       "database": "(default)",
       "rules": "firestore.local.rules"
     },
     "hosting": {
       "public": "dist",
       "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
       "rewrites": [
         { "source": "**", "destination": "/index.html" }
       ]
     }
   }
   ```
3. Build rules and deploy:
   ```bash
   npm run rules:build
   npx eslint firestore.local.rules
   firebase deploy --only hosting,firestore:rules
   ```

> **Limitations of Static-Only Hosting (Spark Plan):** Both `/` and `/admin` work in Spark Cloud mode (Google Sign-In + Firestore allowlist & `systemConfig/superAdmin`, no server secrets needed). However, because `server.ts` is not running, `/api/*` endpoints will return HTML — meaning Prompt Studio (`POST /api/prompt/test`), SQLite storage tasks, server-enforced Maintenance Mode, Outlook OAuth callbacks (`/api/outlook/*`), and Mobile Connect (`/api/mobile/v1/*`) require deploying `server.ts` (Option 1 or Option 2).

---

## Post-Deployment Verification Checklist

1. **Authorized Domains**: Add your deployed `*.web.app`, `*.firebaseapp.com`, and custom domains to **Firebase Console → Authentication → Settings → Authorized domains**.
2. **Outlook Redirect URI (if using Outlook OAuth)**: Add `https://<your-deployed-domain>/api/outlook/auth/callback` to your Microsoft Entra / Azure App Registration and set `APP_URL=https://<your-deployed-domain>`.
3. **Verify Firestore Connectivity**: Open the deployed site, open browser DevTools Network/Console, and confirm there are no `client is offline` or `PERMISSION_DENIED` errors on `test/connection`.
4. **Bootstrap `/admin` & Allowlist**:
   - Visit `https://<your-deployed-domain>/admin`.
   - Complete First-Run Setup (or sign in with `SUPER_ADMIN_USERNAME` + `SUPER_ADMIN_DEFAULT_PASSWORD` and rotate your password).
   - Add permitted Google emails under **User Management** so users can sign in on `/`.

---

## Firebase-Specific Troubleshooting

- **`'vite' is not recognized` on `npm run build`**:
  - Run `npm install` inside your local repo folder first.
- **`npm error code ERESOLVE ... esbuild` on `npm install`**:
  - Update `"esbuild"` in `package.json` to `"^0.28.0"` to match `vite` 8 (already fixed in this repo), then re-run `npm install`.
- **`Failed to get Firebase project ...` during deploy**:
  - `.firebaserc` still has `YOUR_PROJECT_ID` or another project ID. Run `firebase use <your-project-id>` before running `firebase deploy`.
- **`HTTP Error: 403 ... requires billing to be enabled` when deploying Firestore rules**:
  - `firebase.json` specifies a custom named database instead of `"(default)"`, which requires Blaze. Set `"database": "(default)"` in `firebase.json` and `"firestoreDatabaseId": "(default)"` in `firebase-applet-config.json` to use the free default database.
- **Missing or insufficient permissions on every Firestore call**:
  - Verify `firestoreDatabaseId` in `firebase-applet-config.json` matches the database you deployed `firestore.rules` to (and rebuild with `npm run build` after editing it).
  - Verify the signed-in Google email is in `/allowedUsers/{email}` (or matches `isBootstrapOwner()` in `firestore.rules`).
- **`FirebaseError: Failed to get document because the client is offline`**:
  - Check that Cloud Firestore is enabled in the target project and `projectId` / `firestoreDatabaseId` in `firebase-applet-config.json` exist.
- **`auth/api-key-not-valid` during Google Sign-In**:
  - `firebase-applet-config.json` still has `YOUR_API_KEY`, a typo, or a key from another project (or wasn't rebuilt). Copy the real `apiKey`, `appId`, and `messagingSenderId` from **Project settings → Your apps → Web app** (`oAuthClientId`, `recaptchaSiteKey`, and `measurementId` can stay `""`), then run `npm run build && firebase deploy --only hosting`.
- **`auth/configuration-not-found` during Google Sign-In**:
  - Firebase Authentication has not been initialized yet. Open **Firebase Console → Authentication → Get started → Sign-in method → Google → Enable → Save**.
- **`auth/unauthorized-domain` during Google Sign-In**:
  - Add the exact hostname (`your-site.web.app`, custom domain, or `*.run.app`) to **Firebase Console → Authentication → Settings → Authorized domains**.
- **`Admin Portal Unavailable ... non-JSON content (text/html)` on `/admin`**:
  - The deployed site is serving an older build from before Spark Cloud mode was added. Sync the latest code, run `npm run clean && npm run build && firebase deploy --only hosting`, and hard-refresh `/admin` (`Ctrl+Shift+R` / incognito).
- **`<email> is not authorized as a Super Admin in Firestore security rules` / `Missing or insufficient permissions.` on `systemConfig/superAdmin`**:
  - Check Browser DevTools **Console** for the `Firestore Error:` line to confirm the exact error (`Missing or insufficient permissions.` vs `client is offline`).
  - Open **Firebase Console → Firestore Database → Rules** (on your `(default)` database) and verify `bootstrapAdminEmail()` at the top returns your lowercase Google email (not `''`). If it still shows `''`, confirm `firebase.json` points `"rules"` to `"firestore.local.rules"` and `"database"` to `"(default)"`, set `"bootstrapAdminEmail"` in `admin-config.json`, then run `npm run rules:build && firebase deploy --only firestore:rules`. Also confirm `.firebaserc` matches `firebase-applet-config.json`'s `projectId`.
- **`Cross-Origin-Opener-Policy policy would block the window.closed call` / `message channel closed`**:
  - Harmless browser popup/extension warnings; they do not affect Google Sign-In or Firestore security rules.
- **`401` / `403` on `/api/*` after deployment**:
  - Confirm `firebase-applet-config.json` is included in the backend container so `src/server/verifyFirebaseToken.ts` validates `aud`/`iss` against the same `projectId` and queries the right `firestoreDatabaseId`.
  - Confirm the caller's lowercase email has an `enabled: true` document at `/allowedUsers/{email}` in Firestore (or is registered in `/admin`).
