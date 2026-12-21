# timecrocs — Calendar, Kanban & Prompt Studio

timecrocs is a full-stack productivity workspace combining a multi-timezone calendar with custom audio-alert tags, a Kanban task board, project & goal tracking, countdown timers, sticky notes, contacts & birthdays, subscription monitoring, an Outlook inbox monitor, and a Gemini-powered Prompt Studio.

It runs an **Express + TypeScript (`tsx`)** backend alongside a **React 19 + Vite + Tailwind CSS** frontend, backed by **Firebase Authentication & Cloud Firestore** and a local **SQLite (`better-sqlite3`)** store.

---

## Key Features

- **Multi-Timezone Calendar & Custom Audio Alerts** — Manage appointments across timezones with custom tags and audio reminders.
- **Kanban & Task Management** — Track tasks, subtasks, projects, work chunks, 12-month goals, and countdown timers.
- **Notes, Contacts & Subscriptions** — Rich-text notes, private contacts directory, birthday reminders, and billing/subscription tracking.
- **Prompt Studio** — Create, organize, and test prompts via `@google/genai` on the server (`/api/prompt/test`).
- **Outlook Monitor** — Optional Microsoft Outlook OAuth integration (with built-in simulated inbox testing when unconfigured).
- **Access Control & Admin Portal** — Google Sign-In with allowlist gating on `/` and a dedicated Super Admin portal on `/admin`.

---

## Quick Install

### Prerequisites

- **Node.js** `20.x` or `22.x` LTS (`npm`)
- Native build tools (`python3`, `make`, `g++` on Linux) if prebuilt binaries for `better-sqlite3` are unavailable
- A **Firebase project** with **Authentication (Google provider)** and **Cloud Firestore** enabled

### 1. Install Dependencies

```bash
git clone <your-repo-url>
cd <your-repo-directory>
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in the values you need:

```bash
cp .env.example .env
```

- `GEMINI_API_KEY` *(optional)* — Enables live prompt execution and AI scheduling.
- `SUPER_ADMIN_USERNAME` / `SUPER_ADMIN_DEFAULT_PASSWORD` *(optional)* — Initial `/admin` credentials (if omitted, `/admin` presents a First-Run Setup screen).
- `SUPER_ADMIN_EMAIL` *(optional)* — Overrides the server bootstrap owner Google email.
- `OUTLOOK_CLIENT_ID` / `OUTLOOK_CLIENT_SECRET` *(optional)* — Enables live Microsoft Outlook OAuth (`MICROSOFT_CLIENT_ID` is also accepted as a fallback).
- `SQLITE_DB_PATH` *(optional)* — Custom SQLite file path (defaults to `./chronos_app.sqlite`; Docker uses `/app/data/chronos_app.sqlite`).
- `APP_URL` *(production)* — Public base URL of your deployment (used for Outlook OAuth callback URLs).

### 3. Configure Firebase (First-Time Users)

If you have never used Firebase before, you will need a free Google account and a one-time setup on the **[Firebase Console](https://console.firebase.google.com/)** (skip this if you are using an already-provisioned `firebase-applet-config.json`):

1. **Create a Project**: Go to [console.firebase.google.com](https://console.firebase.google.com/), click **Create a project** (or **Add project**), enter a project name (e.g., `chronosplan`), and finish the wizard.
2. **Register a Web App**: On the **Project Overview** page, click the **`</>` (Web)** icon, give it a nickname, and click **Register app**. Copy the `firebaseConfig` values (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`) into [`firebase-applet-config.json`](./firebase-applet-config.json).
3. **Enable Google Sign-In**:
   - In the left sidebar, open **Build → Authentication → Get started**.
   - Under **Sign-in method**, click **Google**, toggle **Enable**, select a support email, and click **Save**.
   - Go to **Authentication → Settings → Authorized domains** and make sure `localhost` is listed for local testing.
4. **Create a Firestore Database**:
   - In the left sidebar, open **Build → Firestore Database → Create database**.
   - Choose **Start in production mode**, pick your preferred region (for example, `us-central1` or `asia-southeast1`), and finish.
   - If you keep the default database, set `"firestoreDatabaseId": "(default)"` in [`firebase-applet-config.json`](./firebase-applet-config.json) (or enter your custom database ID if you created a named database).
5. **Set Your Owner Email**:
   - Replace the default bootstrap owner email in [`firestore.rules`](./firestore.rules) (`isBootstrapOwner()` and the `allowedUsers` list rule) with your own Google email, and set `SUPER_ADMIN_EMAIL` in `.env` (or update `OWNER_RUNTIME_EMAIL` in `src/server/verifyFirebaseToken.ts`).

See **[doc/FIREBASE.md](./doc/FIREBASE.md)** for full architectural details.

### 4. Run Locally

```bash
npm run dev
```

The app runs on **[http://localhost:3000](http://localhost:3000)** (admin portal at **[http://localhost:3000/admin](http://localhost:3000/admin)**).

---

## Deploy to Firebase

timecrocs uses **Firebase Authentication**, **Cloud Firestore** (`firestoreDatabaseId` in [`firebase-applet-config.json`](./firebase-applet-config.json)), and an Express backend (`server.ts`) for `/api/*` routes. See **[doc/FIREBASE.md](./doc/FIREBASE.md)** for complete `Dockerfile`, `apphosting.yaml`, and troubleshooting details.

> **Recommended Deployment:** **Option 1 — Firebase Hosting + Cloud Run** *(pre-configured in this repo via `firebase.json`, `.firebaserc`, `Dockerfile`, and `.dockerignore`)*
> - **Blaze Plan (pay-as-you-go with monthly free allowances)**: Required for **Option 1 (Firebase Hosting + Cloud Run)** and **Option 2 (Firebase App Hosting)** so the Express `/api/*` backend runs in the cloud. Set a **budget alert**—low personal or small-team traffic often stays inside monthly free quotas.
> - **Free Spark Plan (no credit card required)**: Covers **Firebase Authentication**, **Cloud Firestore**, and **Option 3 (Static Firebase Hosting only)** without `/api/*` routes. *(To keep Spark while running `/api/*`, host `server.ts` on a VPS, Docker host, Render, or Fly.io—see [`doc/README.md`](./doc/README.md).)*

### 0. First-Time Firebase Website Checklist

Before running CLI deploy commands from your computer, make sure you completed the **[Firebase Console setup above](#3-configure-firebase-first-time-users)**:
1. Created a project at [console.firebase.google.com](https://console.firebase.google.com/) and copied its Web App credentials into [`firebase-applet-config.json`](./firebase-applet-config.json).
2. Enabled **Authentication → Google** and **Firestore Database** in the Firebase Console.
3. Updated your owner email in [`firestore.rules`](./firestore.rules) (and reviewed the rules before sharing the app broadly).
4. *(For Option 1 — Recommended)* Upgraded the project to **Blaze** in the Firebase Console (bottom-left **Upgrade** button), set a budget alert, and enabled **Cloud Run**, **Cloud Build**, and **Secret Manager** APIs in Google Cloud Console.

### 1. Install Firebase CLI & Configure Project Files

```bash
npm install -g firebase-tools
firebase login
```

This repository already includes [`.firebaserc`](./.firebaserc), [`firebase.json`](./firebase.json), [`Dockerfile`](./Dockerfile), and [`.dockerignore`](./.dockerignore) configured for **Option 1 (Firebase Hosting + Cloud Run)**:
- **Project ID**: `gen-lang-client-0438888486`
- **Firestore database**: `ai-studio-chronosplancalen-ef41467e-c223-4b8f-817a-56c7c2f5a929`
- **Cloud Run service / region**: `chronosplan` in `asia-southeast1`

If you are deploying to a different Firebase project, database (`"(default)"` or custom), or region, update `.firebaserc` and `firebase.json` accordingly.

### 2. Lint & Deploy Firestore Security Rules

```bash
npx eslint firestore.rules
firebase deploy --only firestore:rules
```

### 3. Build & Deploy the Web App

#### Option 1 (Recommended): Firebase Hosting + Cloud Run *(Full-Stack, Blaze Plan)*
1. Create your secrets in **Google Cloud Secret Manager** first (`GEMINI_API_KEY`, `SUPER_ADMIN_DEFAULT_PASSWORD`, and `ADMIN_SESSION_SECRET`), or omit any optional secret flags you don't use.
2. Deploy the Express backend (`server.ts`) to **Cloud Run**:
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
   > *Note:* Firestore data persists across restarts; local SQLite state (`/app/data/chronos_app.sqlite`) is ephemeral on Cloud Run unless you mount a persistent volume at `/app/data`.
3. Build the Vite frontend and deploy **Firebase Hosting + Firestore Rules**:
   ```bash
   npm run lint
   npm run build
   firebase deploy --only hosting,firestore:rules
   ```

#### Option 2: Firebase App Hosting *(GitHub Auto-Deploy, Blaze Plan)*
- Add an `apphosting.yaml` file and connect your GitHub repository in **Firebase Console → App Hosting**—see **[`doc/FIREBASE.md`](./doc/FIREBASE.md#option-2-firebase-app-hosting-apphostingyaml)**.

#### Option 3: Static Firebase Hosting Only *(Frontend Only, Free Spark Plan)*
- Remove the `/api/**` rewrite from `firebase.json`, run `npm run build`, and run `firebase deploy --only hosting,firestore:rules`. *(Note: `/api/*` endpoints—Prompt Studio, AI scheduler, `/admin` auth, Mobile App Connect, and Outlook OAuth—will not work without hosting `server.ts`.)*

### 4. Post-Deployment Checklist (Firebase Website & `/admin`)

1. **Authorize Hosting Domains**: In **Firebase Console → Authentication → Settings → Authorized domains**, click **Add domain** and add `<your-firebase-project-id>.web.app`, `<your-firebase-project-id>.firebaseapp.com`, and any custom or Cloud Run domain. *(Without this step, Google Sign-In will fail with `auth/unauthorized-domain`.)*
2. **Bootstrap `/admin` Allowlist**: Open `https://<your-deployed-domain>/admin`, complete Super Admin setup, and register permitted Google emails under **User Management** so users can sign in on `/`.

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts `server.ts` with Vite dev middleware on port `3000` |
| `npm run build` | Builds the React frontend into `dist/` |
| `npm start` | Starts `server.ts` (use `NODE_ENV=production npm start` to serve `dist/`) |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Removes the `dist/` directory |

---

## Detailed Documentation

All detailed guides and specifications live in the [`doc/`](./doc) directory:

- **[Full Setup & Deployment Guide (`doc/README.md`)](./doc/README.md)** — Architecture overview, pre-open-source checklist, environment variables, Outlook OAuth setup, Docker/Cloud Run/VPS deployment, Super Admin bootstrap, and troubleshooting.
- **[Firebase Setup & Deployment (`doc/FIREBASE.md`)](./doc/FIREBASE.md)** — Named Firestore database wiring, RS256 token verification, security rules linting/deployment, and Firebase Hosting + Cloud Run / App Hosting topologies.
- **[Mobile Pairing & API Guide (`doc/MOBILE.md`)](./doc/MOBILE.md)** — Self-hosted QR/key pairing via `/admin` → **Mobile App Connect**, key-only `/api/mobile/v1/*` CRUD & delta sync endpoints, AI route access, and persistence notes.
- **[Security Specification (`doc/security_spec.md`)](./doc/security_spec.md)** — Firestore data invariants, isolation laws, and adversarial test cases enforced by `firestore.rules`.
- **[Security Walkthrough (`doc/walkthrough.md`)](./doc/walkthrough.md)** — Security review summary, verified safeguards, and proof-of-concept trace notes.

---

## License

This project is licensed under the [MIT License](./LICENSE) © 2026 Ronryan Teaño.

