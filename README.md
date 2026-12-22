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

## What Needs to Be Updated When Deploying Your Own Copy

Before you run `firebase deploy`, check these files in your **local clone** of the repo:

| File | What to Change | Required? |
| --- | --- | --- |
| `firebase-applet-config.json` | Copy from `firebase-applet-config.example.json` (gitignored) and paste your Firebase Web App config as **valid JSON**. Set `"firestoreDatabaseId"` to `"(default)"` (or your custom named DB ID). | **Yes** |
| `.firebaserc` | Copy from `.firebaserc.example` (gitignored) and set `"default"` to your Firebase Project ID (or run `firebase use <your-project-id>`). | **Yes** |
| `firebase.json` | Copy from `firebase.example.json` (gitignored) and keep `"database": "(default)"`. Add the `/api/**` Cloud Run rewrite only if deploying the Express backend on Blaze. | **Yes** |
| `firestore.rules` | Left **blank (`''`)** in the repo so no personal email is exposed. Generated locally into gitignored `firestore.local.rules` from `admin-config.json` via `npm run rules:build`. | Auto-generated |
| `admin-config.json` | Copy from `admin-config.example.json` (gitignored) and set `"bootstrapAdminEmail"` to your lowercase Google email. | **Yes** |
| `.env` *(copied from `.env.example`)* | Add server secrets (`GEMINI_API_KEY`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_USERNAME`, `SUPER_ADMIN_DEFAULT_PASSWORD`, `ADMIN_SESSION_SECRET`, optional Outlook keys). **Never commit `.env`.** | For full-stack / backend |
| `package.json` | Ensure `"esbuild"` is `"^0.28.0"` so `npm install` resolves cleanly with `vite` 8. | Already updated here |

> **Public GitHub repo safety:** `.gitignore` already excludes `.firebaserc`, `firebase.json`, `firebase-applet-config.json`, `admin-config.json`, `firestore.local.rules`, `public/assets/`, `.env*`, `chronos_app.sqlite*`, and `.firebase/` while keeping their `.example` templates tracked (`firebase-applet-config.example.json`, `.firebaserc.example`, `firebase.example.json`, `admin-config.example.json`, `.env.example`). Never commit **`.env`**, **`.env.local`**, **`chronos_app.sqlite*`**, or any **service account JSON**. Your **Firebase Web config** (`apiKey`, `projectId`, `appId`, `authDomain`, etc.) is **not a secret** — Firestore Security Rules + Authorized domains protect your data (you can also restrict your Web API key to your own domain(s) in Google Cloud Console → **APIs & Services → Credentials**).

---

## Quick Start (Run Locally)

### Prerequisites

- **Node.js** `20.x` or `22.x` LTS (includes `npm`)
- Native build tools (`python3`, `make`, `g++` on Linux) if prebuilt binaries for `better-sqlite3` are unavailable
- A **Firebase project** with **Authentication (Google)** and **Cloud Firestore** enabled

```bash
git clone https://github.com/rontea/timecrocs.git
cd timecrocs
npm install
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** (admin portal at **[http://localhost:3000/admin](http://localhost:3000/admin)**).

*(If you run `npm run build` and see `'vite' is not recognized`, run `npm install` first.)*

---

## Friendly Step-by-Step: Deploy to Firebase

Choose your plan first:

| Plan | Cost | What Works |
| --- | --- | --- |
| **Spark Plan** *(Static Hosting only)* | **$0 / month** | Google Sign-In, Cloud Firestore, full workspace UI (`/`), and **Cloud Admin (`/admin`)** for managing allowed users & `systemConfig/superAdmin`. *(No `/api/*` backend features: Prompt Studio, AI scheduler, Outlook OAuth, SQLite tasks, Maintenance Mode, or Mobile Connect.)* |
| **Blaze Plan** *(Hosting + Cloud Run or App Hosting)* | Pay-as-you-go *(monthly free allowances)* | **Everything**, including Prompt Studio, AI scheduler, Outlook OAuth, Maintenance Mode, and Mobile Connect. Set a **budget alert** right after upgrading. |

### Step 1: Set Up Your Firebase Project (in the Firebase Console)

Go to **[console.firebase.google.com](https://console.firebase.google.com/)** and create (or open) your project.

1. **Register a Web App**
   - Click **`+ Add app`** on Project Overview → choose the **`</>` (Web)** icon → enter a nickname (e.g., `timecrocs`) → click **Register app**.
   - On **Add Firebase SDK**: select **`Use npm`**.
   - **You can skip `npm install firebase`** (it is already installed in this repo) and **you do not paste the config anywhere inside Firebase Console** — that screen is only showing it to you so you can copy it into your project files.
   - Copy the `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`, and optional `measurementId`, then click **Continue to console**.

2. **Enable Google Sign-In**
   - Use **Search for products** at the top-left (or expand **Security**) → open **Authentication → Get started**.
   - Under **Sign-in method**, click **Google**, toggle **Enable**, pick a support email, and click **Save**.
   - Under **Settings → Authorized domains**, confirm `localhost` is listed for local testing.

3. **Create a Firestore Database**
   - Expand **Databases & Storage → Firestore Database → Create database**.
   - Choose **Start in production mode**, keep the **`(default)`** database ID *(recommended — named/extra databases require Blaze billing)*, pick a region close to you (e.g., `asia-southeast1`), and click **Create**.

4. *(Blaze plan only)* Click **Upgrade** in the bottom-left corner of the Firebase Console, set a budget alert, and enable **Cloud Run**, **Cloud Build**, and **Secret Manager** APIs in Google Cloud Console.

### Step 2: Update Your Local Config Files

Open your cloned `timecrocs` folder in your code editor (e.g., VS Code) and copy the three gitignored `.example` templates:

```bash
cp firebase-applet-config.example.json firebase-applet-config.json
cp .firebaserc.example .firebaserc
cp firebase.example.json firebase.json
cp admin-config.example.json admin-config.json
```

*(On Windows PowerShell, use `copy` instead of `cp`.)*

1. **Edit `firebase-applet-config.json`** with the values from **Firebase Console → Project settings (gear icon) → General → Your apps → Web app → Config**. Keep it as **plain JSON** (no `const firebaseConfig =` and no trailing `]`). Leave `oAuthClientId`, `recaptchaSiteKey`, and `measurementId` as `""`:

   ```json
   {
     "projectId": "YOUR_PROJECT_ID",
     "appId": "1:1234567890:web:abcdef123456",
     "apiKey": "AIza...",
     "authDomain": "YOUR_PROJECT_ID.firebaseapp.com",
     "firestoreDatabaseId": "(default)",
     "storageBucket": "YOUR_PROJECT_ID.firebasestorage.app",
     "messagingSenderId": "1234567890",
     "measurementId": "",
     "oAuthClientId": "",
     "recaptchaSiteKey": ""
   }
   ```

2. **Edit `.firebaserc`** with your Project ID (e.g., `"default": "YOUR_PROJECT_ID"`).

3. **Review `firebase.json`**:
   - **Free Spark plan** (default from `firebase.example.json`): uses `"database": "(default)"` and the SPA `"**" → "/index.html"` rewrite (no Cloud Run rewrite).
   - **Blaze plan** (full app with Cloud Run): keep `"database": "(default)"` (or your named DB ID) and add the `/api/**` rewrite above `"**"` matching your Cloud Run `"serviceId"` and `"region"`.

4. **Set your Super Admin Google email in `admin-config.json`** (no need to edit `firestore.rules` by hand — `firestore.rules` stays blank `''` in GitHub):
   ```json
   {
     "bootstrapAdminEmail": "your-email@gmail.com"
   }
   ```
   Then run `npm run rules:build` to generate gitignored `firestore.local.rules` (which `firebase.example.json` deploys). *(Why a generator script? Firestore Security Rules run on Google's servers and cannot import a JSON/JS config file at runtime.)*
   - For **Blaze / Express backend mode**, also set `SUPER_ADMIN_EMAIL="your-email@gmail.com"` in `.env` or Google Cloud Secret Manager.

### Step 3: Install, Build & Deploy from Your Terminal

Run these commands inside your local `timecrocs` folder (PowerShell, macOS Terminal, or Linux shell). These commands run on your computer and **upload your app live to Firebase**.

```bash
npm install
npm run build
npm install -g firebase-tools
firebase login
firebase use YOUR_PROJECT_ID
```

*(If you ever edit `firebase-applet-config.json`, run `npm run build` again before deploying.)*

#### Option A — Free Spark Plan (Frontend Only)

```bash
npm run rules:build
npx eslint firestore.local.rules
firebase deploy --only hosting,firestore:rules
```

#### Option B — Blaze Plan (Full App: Firebase Hosting + Cloud Run)

1. Save your server secrets in **Google Cloud Secret Manager** (`GEMINI_API_KEY`, `SUPER_ADMIN_DEFAULT_PASSWORD`, `ADMIN_SESSION_SECRET`).
2. Deploy the Express backend (`server.ts`) to Cloud Run:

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

   > *Note:* Firestore data persists across restarts; local SQLite state (`/app/data/chronos_app.sqlite`) is ephemeral on Cloud Run unless you mount a persistent volume at `/app/data`.

3. Build and deploy Hosting + Firestore rules:

   ```bash
   npm run lint
   npm run rules:build
   npx eslint firestore.local.rules
   npm run build
   firebase deploy --only hosting,firestore:rules
   ```

*(Prefer auto-deploying straight from GitHub without running terminal commands? See **Firebase App Hosting** in [`doc/FIREBASE.md`](./doc/FIREBASE.md#option-2-firebase-app-hosting-apphostingyaml).)*

### Step 4: Post-Deployment Checklist

1. **Authorize your live domain:** In Firebase Console → **Authentication → Settings → Authorized domains**, make sure `YOUR_PROJECT_ID.web.app`, `YOUR_PROJECT_ID.firebaseapp.com`, and any custom or Cloud Run domain are listed. *(Without this, Google Sign-In shows `auth/unauthorized-domain`.)*
2. **Open `/admin` and initialize your admin:**
   - **Spark plan (no backend):** visit `https://YOUR_PROJECT_ID.web.app/admin`, sign in with the Google email configured in `admin-config.json`, complete the First-Run Setup (password is hashed locally via PBKDF2-SHA256 before saving to Firestore), and add allowed Google emails under **User Management**. *(No server secrets are needed on Spark.)*
   - **Blaze plan (Cloud Run backend):** visit `https://YOUR_PROJECT_ID.web.app/admin`, finish Super Admin setup using your configured secrets, and add allowed Google emails under **User Management**.
3. **Open your live app:** Visit `https://YOUR_PROJECT_ID.web.app` and sign in with Google.
4. **Review pre-deploy notes:** Check [`doc/walkthrough.md`](./doc/walkthrough.md) for the security & bug review checklist (dependency upgrades, production secrets, SQLite persistence, Firestore `isAllowedOwner` allowlist sync, and P2P sync obfuscation note).

---

## Common Deployment Errors & Quick Fixes

| Error | Why It Happened | Fix |
| --- | --- | --- |
| `'vite' is not recognized as an internal or external command` | Dependencies aren't installed yet in your local folder. | Run `npm install` first, then `npm run build`. |
| `npm error code ERESOLVE ... peerOptional esbuild@"^0.27.0 \|\| ^0.28.0"` | Older `esbuild` version conflicts with `vite` 8. | Update `"esbuild"` in `package.json` to `"^0.28.0"` (already fixed here), then re-run `npm install`. |
| `Failed to get Firebase project ...` | `.firebaserc` still has `YOUR_PROJECT_ID` or another project ID. | Run `firebase use YOUR_PROJECT_ID` (and update `.firebaserc`). |
| `HTTP Error: 403 ... requires billing to be enabled` while creating a Firestore database | `firebase.json` references a custom named DB instead of `"(default)"`. | Set `"database": "(default)"` in `firebase.json` and `"firestoreDatabaseId": "(default)"` in `firebase-applet-config.json`. |
| JSON parse error when building | `firebase-applet-config.json` has `const firebaseConfig =` or a stray `]`. | Keep only the plain `{ ... }` JSON object in `firebase-applet-config.json`. |
| `auth/api-key-not-valid` | `firebase-applet-config.json` still has `YOUR_API_KEY`, a typo, or a key from another project (or wasn't rebuilt). | Copy the real `apiKey`, `appId`, and `messagingSenderId` from **Project settings → Your apps → Web app**, then run `npm run build && firebase deploy --only hosting`. |
| `auth/configuration-not-found` | Firebase Authentication hasn't been enabled yet in the Console. | Click **Authentication → Get started → Sign-in method → Google → Enable → Save**. |
| `auth/unauthorized-domain` when signing in | Your live domain isn't authorized in Firebase Auth. | Add `YOUR_PROJECT_ID.web.app` (and custom domain) under **Authentication → Settings → Authorized domains**. |
| `Admin Portal Unavailable ... non-JSON content (text/html)` | Your live site is serving an older build from before Spark Cloud mode was added. | Sync the latest code, run `npm run clean && npm run build && firebase deploy --only hosting`, and hard-refresh `/admin` (`Ctrl+Shift+R` / incognito). |
| `<email> is not authorized as a Super Admin in Firestore security rules` | `"bootstrapAdminEmail"` in `admin-config.json` is empty or doesn't match, or `firestore.local.rules` wasn't rebuilt/deployed. | Set your lowercase Google email in `admin-config.json`, run `npm run rules:build && firebase deploy --only firestore:rules` (ensure `firebase.json` points `"rules"` to `"firestore.local.rules"`). |

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts `server.ts` with Vite dev middleware on port `3000` |
| `npm run build` | Builds the React frontend into `dist/` |
| `npm start` | Starts `server.ts` (use `NODE_ENV=production npm start` to serve `dist/`) |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm run rules:build` | Generates gitignored `firestore.local.rules` from `admin-config.json` |
| `npm run clean` | Removes the `dist/` directory |

---

## Detailed Documentation

All detailed guides and specifications live in the [`doc/`](./doc) directory:

- **[Full Setup & Deployment Guide (`doc/README.md`)](./doc/README.md)** — Architecture overview, environment variables, Outlook OAuth setup, Docker/Cloud Run/VPS deployment, Super Admin bootstrap, and troubleshooting.
- **[Firebase Setup & Deployment (`doc/FIREBASE.md`)](./doc/FIREBASE.md)** — Named vs. `(default)` Firestore database wiring, RS256 token verification, security rules linting/deployment, and Hosting + Cloud Run / App Hosting topologies.
- **[Mobile Pairing & API Guide (`doc/MOBILE.md`)](./doc/MOBILE.md)** — Self-hosted QR/key pairing via `/admin` → **Mobile App Connect**, key-only `/api/mobile/v1/*` CRUD & delta sync endpoints, AI route access, and persistence notes.
- **[Security Specification (`doc/security_spec.md`)](./doc/security_spec.md)** — Firestore data invariants, isolation laws, and adversarial test cases enforced by `firestore.rules`.
- **[Pre-Deploy Audit & Security Walkthrough (`doc/walkthrough.md`)](./doc/walkthrough.md)** — Audit findings, fixes verified, PoC traces, and remaining follow-ups before going live.
- **[Changelog (`CHANGELOG.md`)](./CHANGELOG.md)** — Release notes and detailed change history.

---

## License

This project is licensed under the [MIT License](./LICENSE) © 2026 Ronryan Teaño.
