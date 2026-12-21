# timecrocs — Calendar, Kanban & Prompt Studio

timecrocs is a full-stack productivity workspace combining a multi-timezone calendar, custom audio-alert tags, Kanban task board, projects & countdown timers, notes/stickies, contacts & birthdays, subscription tracker, Outlook monitor, and a Gemini-powered Prompt Studio.

It runs an **Express + TypeScript (`tsx`)** server alongside a **React 19 + Vite + Tailwind CSS** frontend, backed by **Firebase Authentication & Firestore** and a local **SQLite (`better-sqlite3`)** store.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Prerequisites](#prerequisites)
3. [Pre-Open-Source Checklist (Before Pushing to GitHub)](#pre-open-source-checklist-before-pushing-to-github)
4. [Configuration & Setup](#configuration--setup)
   - [1. Clone & Install Dependencies](#1-clone--install-dependencies)
   - [2. Configure Firebase (Auth + Firestore)](#2-configure-firebase-auth--firestore)
   - [3. Configure Environment Variables](#3-configure-environment-variables)
   - [4. Optional: Configure Microsoft Outlook OAuth](#4-optional-configure-microsoft-outlook-oauth)
5. [Running Locally](#running-locally)
6. [Deploying to Firebase & Production](#deploying-to-firebase--production)
   - [Option A: Firebase (Hosting + Cloud Run + Firestore Rules)](#option-a-firebase-hosting--cloud-run--firestore-rules)
   - [Option B: Docker (Cloud Run, Fly.io, Railway, Render)](#option-b-docker-cloud-run-flyio-railway-render)
   - [Option C: Node.js / VPS with PM2 & Reverse Proxy](#option-c-nodejs--vps-with-pm2--reverse-proxy)
7. [First-Time Super Admin Bootstrap](#first-time-super-admin-bootstrap)
8. [Available Scripts](#available-scripts)
9. [Troubleshooting](#troubleshooting)

> For a deep dive into how Firebase is wired in this codebase and all Firebase deployment topologies (Firebase Hosting + Cloud Run, Firebase App Hosting, and named-database Firestore rules deployment), see **[FIREBASE.md](./FIREBASE.md)**. For connecting self-hosted Android & iOS apps via QR code and pairing keys, see **[MOBILE.md](./MOBILE.md)**.

---

## Architecture Overview

| Layer | Technology | Purpose |
| --- | --- | --- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, TypeScript | SPA UI served via Vite middleware in dev and `dist/` in production |
| **Backend** | Express (`server.ts` via `tsx`) | Authenticated `/api/*` REST routes, Gemini proxy, Outlook OAuth callback, static hosting |
| **Auth & Cloud DB** | Firebase Auth (Google Sign-In) + Cloud Firestore | Main-app (`/`) user authentication, allowlist gating, and per-user cloud sync (`users/{uid}`) |
| **Local Server DB** | SQLite (`better-sqlite3`, WAL mode) | Local persistence (`chronos_app.sqlite`), `/admin` Super Admin `scrypt` auth, and user allowlist (`allowed_users`) |
| **AI Studio / Prompt Lab** | `@google/genai` (`gemini-4-hydrogen`, fallback `gemini-3.5-flash-lite`) | Server-side prompt testing (`/api/prompt/test`) and AI scheduler (`/api/ai/schedule-chat`) |

---

## Prerequisites

- **Node.js** `20.x` or `22.x` LTS (and `npm`)
- **Build tools** for native `better-sqlite3` compilation if prebuilt binaries are unavailable for your OS/architecture (`python3`, `make`, `g++` on Linux)
- A **Firebase project** with **Authentication (Google provider)** and **Cloud Firestore** enabled
- *(Optional)* A **Google Gemini API key** for the Prompt Studio test runner
- *(Optional)* A **Microsoft Azure App Registration** for live Outlook OAuth

---

## Pre-Open-Source Checklist (Before Pushing to GitHub)

Before publishing this repository publicly, verify that no personal credentials or local database files are committed:

1. **Verify local SQLite files aren't tracked in Git** (`.gitignore` already excludes `*.sqlite*` and `.firebase/`):
   ```bash
   git rm --cached chronos_app.sqlite* 2>/dev/null || true
   ```
2. **Never commit `.env` or `.env.local`** — `.gitignore` already excludes `.env*` while keeping `.env.example`.
3. **Review `firebase-applet-config.json`** — Firebase Web API keys are public client identifiers, but if you are open-sourcing a template for others to self-host, document or replace your project-specific values with placeholders or instruct contributors to supply their own `firebase-applet-config.json`.
4. **Set Your Own Super Admin Secrets**:
   - Configure `SUPER_ADMIN_USERNAME` and `SUPER_ADMIN_DEFAULT_PASSWORD` in `.env` or your host's secret manager (never commit real passwords into `.env.example`, `README.md`, or source files).

---

## Configuration & Setup

### 1. Clone & Install Dependencies

```bash
git clone <your-repo-url>
cd <your-repo-directory>
npm install
```

### 2. Configure Firebase (Auth + Firestore)

For full architectural details (including `src/firebase/config.ts`, `firebase-blueprint.json`, and `src/server/verifyFirebaseToken.ts`), see **[FIREBASE.md](./FIREBASE.md)**.

1. Go to the [Firebase Console](https://console.firebase.google.com/) and create (or select) a project.
2. **Enable Google Authentication**:
   - Navigate to **Authentication → Sign-in method** and enable **Google**.
   - Under **Authentication → Settings → Authorized domains**, add every domain where the app will run (e.g., `localhost`, `<project-id>.web.app`, `<project-id>.firebaseapp.com`, `your-app.run.app`, `yourdomain.com`).
3. **Create a Firestore Database**:
   - Navigate to **Firestore Database → Create database**.
   - Note the exact database ID (`(default)` or a named database such as `ai-studio-chronosplancalen-ef41467e-c223-4b8f-817a-56c7c2f5a929`).
   - `src/firebase/config.ts` passes `firebaseConfig.firestoreDatabaseId` to `getFirestore(app, firebaseConfig.firestoreDatabaseId)` and runs a startup `testConnection()` check against `/test/connection`.
4. **Update `firebase-applet-config.json`**:
   Replace the values in `/firebase-applet-config.json` with your Firebase Web App config (the backend token verifier in `src/server/verifyFirebaseToken.ts` also reads `projectId` and `firestoreDatabaseId` from this file at runtime):
   ```json
   {
     "projectId": "your-firebase-project-id",
     "appId": "1:1234567890:web:abcdef123456",
     "apiKey": "YOUR_FIREBASE_WEB_API_KEY",
     "authDomain": "your-firebase-project-id.firebaseapp.com",
     "firestoreDatabaseId": "(default)",
     "storageBucket": "your-firebase-project-id.firebasestorage.app",
     "messagingSenderId": "1234567890",
     "measurementId": "",
     "oAuthClientId": "",
     "recaptchaSiteKey": ""
   }
   ```
5. **Update, Lint & Deploy Security Rules (`firestore.rules`)**:
   - Update `isBootstrapOwner()` (and the `allowedUsers` list check) in `firestore.rules` and `OWNER_RUNTIME_EMAIL` (or set `SUPER_ADMIN_EMAIL`) in `src/server/verifyFirebaseToken.ts` to your own Google email address.
   - Lint the rules with `@firebase/eslint-plugin-security-rules` (configured in `eslint.config.mjs`):
     ```bash
     npx eslint firestore.rules
     ```
   - Create `.firebaserc` and `firebase.json` (specifying `"database": "<your-firestoreDatabaseId>"` when using a named database) and deploy using the [Firebase CLI](https://firebase.google.com/docs/cli):
     ```bash
     npm install -g firebase-tools
     firebase login
     firebase use your-firebase-project-id
     firebase deploy --only firestore:rules
     ```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` and populate your values:

```bash
cp .env.example .env
```

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | Server port (defaults to `3000`) |
| `NODE_ENV` | Prod only | Set to `production` when running the built app (`npm start`) |
| `APP_URL` | Yes (Prod) | Public base URL of your deployment (e.g., `https://chronos.yourdomain.com`), used for Outlook OAuth callbacks (with `trust proxy` enabled as fallback) |
| `GEMINI_API_KEY` | Optional | Google Gemini API key for Prompt Studio (`POST /api/prompt/test`) and AI Scheduler (`POST /api/ai/schedule-chat`) |
| `SUPER_ADMIN_USERNAME` | Optional | Super Admin username for `/admin` setup & login (defaults to `superadmin`) |
| `SUPER_ADMIN_DEFAULT_PASSWORD` | Optional | Initial `/admin` installation password (or `SUPER_ADMIN_PASSWORD`). You will be prompted to replace it after logging in. If unset, `/admin` shows an inline First-Run Setup form to set your initial password directly. |
| `SUPER_ADMIN_EMAIL` | Optional | Overrides the bootstrap Google owner email used by `src/server/verifyFirebaseToken.ts` |
| `ADMIN_SESSION_SECRET` | Optional (Prod) | Secret used to sign `/admin` Bearer session tokens (set in Secret Manager in production so restarts don't invalidate sessions; auto-generated in memory if omitted) |
| `SQLITE_DB_PATH` | Optional | Custom path for the SQLite file (defaults to `./chronos_app.sqlite`; Docker sets `/app/data/chronos_app.sqlite`) |
| `OUTLOOK_CLIENT_ID` | Optional | Microsoft Azure App Registration Client ID for Outlook OAuth (`MICROSOFT_CLIENT_ID` is also accepted as a fallback) |
| `OUTLOOK_CLIENT_SECRET` | Optional | Microsoft Azure App Registration Client Secret |

### 4. Optional: Configure Microsoft Outlook OAuth

If you want real Microsoft Outlook OAuth instead of the built-in simulated inbox monitor:

1. Create an App Registration in the [Microsoft Entra / Azure Portal](https://portal.azure.com/).
2. Add a **Web** Redirect URI:
   - Local: `http://localhost:3000/api/outlook/auth/callback`
   - Production: `https://<your-domain>/api/outlook/auth/callback`
3. Grant Microsoft Graph delegated permissions: `offline_access`, `User.Read`, `Mail.Read`.
4. Set `OUTLOOK_CLIENT_ID` and `OUTLOOK_CLIENT_SECRET` in `.env`.

---

## Running Locally

Start the development server (Express API + Vite HMR middleware on port `3000`):

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

To typecheck before building:

```bash
npm run lint
```

---

## Deploying to Firebase & Production

timecrocs runs as a **single Node.js server (`server.ts`)** that serves both the `/api/*` endpoints and the compiled Vite SPA from `dist/` when `NODE_ENV=production`.

Build the frontend bundle first:

```bash
npm run build
```

Start the production server:

```bash
NODE_ENV=production npm start
```

> **Note on SQLite Persistence in Cloud Platforms:**
> `chronos_app.sqlite` defaults to `process.cwd()` and can be overridden with `SQLITE_DB_PATH`. On ephemeral container platforms (e.g., Cloud Run, Heroku, default Render/Fly containers), local disk changes are lost on container restart unless you mount a persistent volume at `/app/data` with `SQLITE_DB_PATH=/app/data/chronos_app.sqlite`. User data synced to Firestore remains persistent regardless of container restarts.

### Option A: Firebase (Hosting + Cloud Run + Firestore Rules)

Because `/api/*` (Gemini Prompt Studio, `/admin` auth, allowlist caching, and Outlook OAuth) runs inside `server.ts`, the recommended Firebase deployment pairs **Firebase Hosting** (for `dist/` CDN + SPA routing) with **Cloud Run** (for `/api/**`) and **Firestore Rules**. See **[FIREBASE.md](./FIREBASE.md)** for **Firebase App Hosting (`apphosting.yaml`)** and static-only Hosting notes.

1. **Verify `.firebaserc` and `firebase.json`** (already included in the project root for `gen-lang-client-0438888486`, named DB `ai-studio-chronosplancalen-ef41467e-c223-4b8f-817a-56c7c2f5a929`, and Cloud Run region `asia-southeast1` — adjust if deploying to another project or region):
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
     },
     "hosting": {
       "public": "dist",
       "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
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
2. **Deploy the backend container (using the root `Dockerfile` and `.dockerignore`) to Cloud Run** in the same project & region:
   ```bash
   gcloud run deploy chronosplan \
     --source . \
     --platform managed \
     --region asia-southeast1 \
     --allow-unauthenticated \
     --port 3000 \
     --set-env-vars "NODE_ENV=production,APP_URL=https://gen-lang-client-0438888486.web.app,SUPER_ADMIN_USERNAME=superadmin" \
     --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest,SUPER_ADMIN_DEFAULT_PASSWORD=SUPER_ADMIN_DEFAULT_PASSWORD:latest,ADMIN_SESSION_SECRET=ADMIN_SESSION_SECRET:latest"
   ```
4. **Build and deploy Firebase Hosting + Firestore Rules**:
   ```bash
   npx eslint firestore.rules
   npm run build
   firebase deploy --only hosting,firestore:rules
   ```
5. **Authorize your Firebase Hosting domains**: Add `your-firebase-project-id.web.app` and `your-firebase-project-id.firebaseapp.com` under **Firebase Console → Authentication → Settings → Authorized domains**.

### Option B: Docker (Cloud Run, Fly.io, Railway, Render)

A production `Dockerfile` and `.dockerignore` are already included in the project root (using `node:22-slim`, `npm install`, `tsx` in runtime `dependencies`, and `SQLITE_DB_PATH=/app/data/chronos_app.sqlite`):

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

Build and run the container locally to verify:

```bash
docker build -t chronosplan .
docker run -p 3000:3000 --env-file .env -v chronos_data:/app/data chronosplan
```

#### Deploying to Google Cloud Run

```bash
gcloud run deploy chronosplan \
  --source . \
  --platform managed \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --port 3000 \
  --set-env-vars "NODE_ENV=production,SUPER_ADMIN_USERNAME=superadmin" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest,SUPER_ADMIN_DEFAULT_PASSWORD=SUPER_ADMIN_DEFAULT_PASSWORD:latest,ADMIN_SESSION_SECRET=ADMIN_SESSION_SECRET:latest"
```

After Cloud Run assigns your service URL, remember to:
1. Update `APP_URL` to your Cloud Run URL.
2. Add the Cloud Run hostname to **Firebase Console → Authentication → Settings → Authorized domains**.

### Option C: Node.js / VPS with PM2 & Reverse Proxy

1. On your server (Ubuntu/Debian), install Node.js 20+, build tools (`build-essential python3`), and PM2:
   ```bash
   npm install -g pm2
   ```
2. Clone the repository, configure `.env` and `firebase-applet-config.json`, then install & build:
   ```bash
   npm install
   npm run build
   ```
   *(If you generate and commit a `package-lock.json`, you can use `npm ci` instead.)*
3. Start with PM2:
   ```bash
   NODE_ENV=production pm2 start npm --name "chronosplan" -- start
   pm2 save
   pm2 startup
   ```
4. Place **Nginx** or **Caddy** in front of port `3000` with HTTPS enabled (required for Firebase Google Sign-In and OAuth callbacks in production). Example Caddyfile:
   ```caddy
   chronos.yourdomain.com {
       reverse_proxy localhost:3000
   }
   ```

---

## First-Time Super Admin Bootstrap

The `/admin` portal uses username and password authentication (separate from Google Sign-In on `/`):

1. **Navigate to `/admin`** (e.g., `http://localhost:3000/admin` or click **Admin Portal (`/admin`)** on the login screen).
2. **Unlock Initial Setup**:
   - **If `SUPER_ADMIN_DEFAULT_PASSWORD` (or `SUPER_ADMIN_PASSWORD`) is set** in `.env` / **Settings → Secrets**: sign in with `SUPER_ADMIN_USERNAME` (default: `superadmin`) and that secret password, then immediately set your new permanent password (minimum 8 characters).
   - **If no default password secret is configured**: `/admin` displays an inline **First-Run Setup** form so you can choose your initial username and password directly.
   - *(Note: No default password is hardcoded in the repository for security. Check `.env` or **Settings → Secrets** for `SUPER_ADMIN_DEFAULT_PASSWORD`.)*
3. **Register Allowed Users**: In the **User Management** tab on `/admin`, add the email addresses permitted to access the main app (`/`). Registered users can then sign in on `/` with Google.
4. **Password Rotation & Reset**: Once signed into `/admin`, you can replace your Super Admin password or reset `/admin` back to installation state under **Admin Security & Reset**.

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts `server.ts` with Vite dev middleware on port `3000` |
| `npm run build` | Compiles the React frontend into `dist/` |
| `npm start` | Starts `server.ts` (set `NODE_ENV=production` to serve `dist/`) |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Removes the `dist/` build directory |

---

## Troubleshooting

- **`auth/unauthorized-domain` on Google Sign-In**: Add your deployment hostname to **Firebase Console → Authentication → Settings → Authorized domains**.
- **`403 Access denied` or unauthorized on Google Sign-In**: Open `/admin`, sign in with your Super Admin username and password, and register the user's email address in **User Management**.
- **Forgotten `/admin` default installation password**: Before first initialization, check `SUPER_ADMIN_DEFAULT_PASSWORD` (and optional `SUPER_ADMIN_USERNAME`, default `superadmin`) in `.env` or your environment Secrets. Removing `SUPER_ADMIN_DEFAULT_PASSWORD` switches `/admin` to the inline First-Run Setup screen.
- **`GEMINI_API_KEY is missing` in Prompt Studio**: Ensure `GEMINI_API_KEY` is set in `.env` (or your cloud provider's secret manager) on the server.
- **`better-sqlite3` install/startup error in Docker**: Ensure `python3`, `make`, and `g++` are installed in the image before running `npm install`.
