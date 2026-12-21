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
  "firestoreDatabaseId": "ai-studio-chronosplancalen-ef41467e-c223-4b8f-817a-56c7c2f5a929",
  "storageBucket": "<your-firebase-project-id>.firebasestorage.app",
  "messagingSenderId": "<sender-id>",
  "measurementId": "",
  "oAuthClientId": "<google-oauth-client-id>",
  "recaptchaSiteKey": ""
}
```

> **Important:** This app targets a **named Firestore database** (`firestoreDatabaseId`) rather than `(default)`. Any CLI deployment (`firebase.json`), REST call, or SDK initialization must reference that exact `firestoreDatabaseId`.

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
2. **Enable Google Authentication**:
   - Go to **Authentication → Sign-in method → Google → Enable**.
   - Go to **Authentication → Settings → Authorized domains** and add:
     - `localhost` (local dev)
     - `<your-project-id>.web.app` and `<your-project-id>.firebaseapp.com` (Firebase Hosting)
     - Your Cloud Run URL (`*.run.app`) and any custom domain.
3. **Create a Cloud Firestore Database**:
   - Go to **Firestore Database → Create database**.
   - Choose either `(default)` or a named database (e.g., `chronosplan-db`), and pick your preferred region.
4. **Update `/firebase-applet-config.json`**:
   - Register a **Web App** in **Project Settings → General → Your apps** and copy `projectId`, `appId`, `apiKey`, `authDomain`, `storageBucket`, and `messagingSenderId` into `/firebase-applet-config.json`.
   - Set `firestoreDatabaseId` to your exact database ID (`"(default)"` or your named database ID).
   - Set `oAuthClientId` to the Web Client ID from your Google provider / Google Cloud OAuth credentials if used.
5. **Update Bootstrap Owner Email**:
   - In `/firestore.rules`, update `isBootstrapOwner()` (lines 29–33) and the `allowedUsers` list rule (line 655) from the default bootstrap email to your own Google email address.
   - In `/src/server/verifyFirebaseToken.ts`, either set the `SUPER_ADMIN_EMAIL` environment variable at runtime or update `OWNER_RUNTIME_EMAIL`.
6. **Lint Security Rules Locally**:
   ```bash
   npx eslint firestore.rules
   ```
   Ensure zero errors are reported before deploying rules.

---

## Deploying Firestore Security Rules

Install and authenticate the [Firebase CLI](https://firebase.google.com/docs/cli):

```bash
npm install -g firebase-tools
firebase login
```

`.firebaserc` and `firebase.json` are already included in the project root pointing to your Firebase project and named Firestore database:

```json
{
  "projects": {
    "default": "gen-lang-client-0438888486"
  }
}
```

```json
{
  "firestore": {
    "database": "ai-studio-chronosplancalen-ef41467e-c223-4b8f-817a-56c7c2f5a929",
    "rules": "firestore.rules"
  }
}
```

*(If you created the default Firestore database instead, use `"database": "(default)"` or omit `"database"`.)*

Deploy only the Firestore rules:

```bash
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
Both files are already present in the project root (configured for Node 22 LTS, `npm install` without requiring `package-lock.json`, `tsx` in runtime `dependencies`, and `SQLITE_DB_PATH=/app/data/chronos_app.sqlite`):
```dockerfile
FROM node:22-slim

# Required to compile better-sqlite3 native bindings if prebuilt binaries are unavailable
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
# Uses npm install because this repo tracks bun.lock instead of package-lock.json.
# If you commit a package-lock.json, you can switch this to `npm ci`.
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
Run `gcloud run deploy` in your Firebase project (replace region and secrets as needed; `asia-southeast1` matches `firebase.json`):

```bash
gcloud config set project gen-lang-client-0438888486

gcloud run deploy chronosplan \
  --source . \
  --platform managed \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --port 3000 \
  --set-env-vars "NODE_ENV=production,APP_URL=https://gen-lang-client-0438888486.web.app,SUPER_ADMIN_USERNAME=superadmin" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest,SUPER_ADMIN_DEFAULT_PASSWORD=SUPER_ADMIN_DEFAULT_PASSWORD:latest,ADMIN_SESSION_SECRET=ADMIN_SESSION_SECRET:latest"
```

> **Note on SQLite in Cloud Run:** Cloud Run container filesystems are ephemeral across instance restarts/scale-to-zero. User workspace data synced to Cloud Firestore persists across restarts; for persistent `/admin` SQLite state (`SQLITE_DB_PATH`, defaulting to `/app/data/chronos_app.sqlite` in Docker), mount a persistent volume at `/app/data` (or migrate remaining SQLite-only config into Firestore).

#### Step 4: Verify `firebase.json` for Hosting + Cloud Run + Firestore Rules
Already configured in `/firebase.json` for `asia-southeast1`:
```json
{
  "firestore": {
    "database": "ai-studio-chronosplancalen-ef41467e-c223-4b8f-817a-56c7c2f5a929",
    "rules": "firestore.rules"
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
          "serviceId": "chronosplan",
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
npx eslint firestore.rules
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
2. Configure `firebase.json` without the `/api/**` Cloud Run rewrite:
   ```json
   {
     "firestore": {
       "database": "ai-studio-chronosplancalen-ef41467e-c223-4b8f-817a-56c7c2f5a929",
       "rules": "firestore.rules"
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
3. Deploy:
   ```bash
   firebase deploy --only hosting,firestore:rules
   ```

> **Limitations of Static-Only Hosting:** Because `server.ts` is not running, `/api/*` endpoints will return `404`—meaning Prompt Studio (`POST /api/prompt/test`), password-based `/admin` (`/api/admin-auth/*`), SQLite allowlist caching, and Outlook OAuth callbacks (`/api/outlook/*`) will not function unless you deploy `server.ts` (Option 1 or Option 2).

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

- **`Missing or insufficient permissions` on every Firestore call**:
  - Verify `firestoreDatabaseId` in `firebase-applet-config.json` matches the database you deployed `firestore.rules` to.
  - Ensure you deployed rules with `"database": "<firestoreDatabaseId>"` in `firebase.json` (by default `firebase deploy --only firestore:rules` only deploys to `(default)` if `"database"` is omitted).
  - Verify the signed-in Google email is in `/allowedUsers/{email}` (or matches `isBootstrapOwner()` in `firestore.rules`).
- **`FirebaseError: Failed to get document because the client is offline`**:
  - Check that Cloud Firestore is enabled in the target project and `projectId` / `firestoreDatabaseId` in `firebase-applet-config.json` exist.
- **`auth/unauthorized-domain` during Google Sign-In**:
  - Add the exact hostname (`your-site.web.app`, custom domain, or `*.run.app`) to **Firebase Console → Authentication → Settings → Authorized domains**.
- **`401` / `403` on `/api/*` after deployment**:
  - Confirm `firebase-applet-config.json` is included in the backend container so `src/server/verifyFirebaseToken.ts` validates `aud`/`iss` against the same `projectId` and queries the right `firestoreDatabaseId`.
  - Confirm the caller's lowercase email has an `enabled: true` document at `/allowedUsers/{email}` in Firestore (or is registered in `/admin`).
