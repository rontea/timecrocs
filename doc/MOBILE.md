# Self-Hosted Mobile Pairing & API Guide

timecrocs uses a **bring-your-own-instance** pairing model so a single Android or iOS app can connect to any self-hosted timecrocs server—without baking Firebase configuration (`google-services.json` / `GoogleService-Info.plist`) or API keys into the mobile app binary.

---

## Table of Contents

1. [How It Works](#how-it-works)
2. [Pairing a Mobile App (Admin Portal)](#pairing-a-mobile-app-admin-portal)
3. [QR Code & Deep Link Formats](#qr-code--deep-link-formats)
4. [Authentication](#authentication)
5. [Mobile API Reference (`/api/mobile/v1/*`)](#mobile-api-reference-apimobilev1)
6. [Supported Collections](#supported-collections)
7. [Delta Sync & Offline Caching](#delta-sync--offline-caching)
8. [AI Routes from Mobile](#ai-routes-from-mobile)
9. [Optional Firestore Read Mode](#optional-firestore-read-mode)
10. [Self-Hosting Persistence & Security Notes](#self-hosting-persistence--security-notes)
11. [Troubleshooting](#troubleshooting)

---

## How It Works

1. Each self-hoster runs their own timecrocs instance (with its own database and optional `GEMINI_API_KEY`).
2. In **`/admin` → Mobile App Connect**, the admin creates a pairing key mapped to a user account and displays a **one-time QR code** containing the instance URL and pairing key.
3. The universal mobile app scans the QR code (or accepts manual Server URL + Key entry), stores both in secure device storage (**iOS Keychain** / **Android Keystore** / `flutter_secure_storage` / `expo-secure-store`), and talks directly to that instance's `/api/mobile/v1/*` HTTPS endpoints.

---

## Pairing a Mobile App (Admin Portal)

1. Open **`/admin`** on your timecrocs instance and sign in as Super Admin.
2. Select the **Mobile App Connect** tab.
3. Under **Map Mobile App / Device to Account**:
   - Enter a device label (e.g., `iPhone 16 Pro`, `Pixel 9`).
   - Select the platform (`Flutter`, `React Native`, `Android (Kotlin)`, `iOS (Swift)`, or `REST / Custom`).
   - Enter the Google email address to map this device to (optionally auto-registering it on the User Allowlist).
   - Optionally set a Bundle/Package ID, Firebase UID, or notes.
4. Click **Generate Mobile Mapping & Key**.
5. Immediately scan the generated **QR Code**, click **Download QR PNG**, or copy the **Server URL**, **Pairing Key**, **Pairing Link**, or **Config JSON**.
6. *(Optional)* Click **Test Live API** to verify both `/api/mobile/v1/bootstrap` and `/api/mobile/v1/me` respond properly with the new key.
7. Click **Done** once saved. For security, the full pairing key is only displayed once—if lost, click **Rotate Key** on the device row to generate a new key and QR code.

---

## QR Code & Deep Link Formats

The QR preview in **Mobile App Connect** supports two formats:

### JSON QR (`JSON QR` toggle — default)
```json
{
  "v": 1,
  "serverUrl": "https://your-instance.example.com",
  "apiKey": "tc_mob_...",
  "email": "user@example.com",
  "label": "My Phone"
}
```

### Deep Link QR (`Deep Link QR` toggle)
```text
timecrocs://pair?url=https%3A%2F%2Fyour-instance.example.com&key=tc_mob_...&email=user%40example.com
```

QR codes are generated locally in the browser—pairing keys are never sent to a third-party QR image service.

---

## Authentication

All `/api/mobile/v1/*` routes (and mobile calls to AI routes) accept the pairing key alone via **either** header:

```http
X-Mobile-Client-Key: tc_mob_<hex>
```
or
```http
Authorization: Bearer tc_mob_<hex>
```

No Firebase Google ID token is required inside the mobile app for standard instance API access.

- Keys are stored on the server as **SHA-256 hashes** (`key_hash`) alongside a short non-secret prefix (`key_prefix`) and verified with `crypto.timingSafeEqual`.
- Suspending a device (**Suspend**) or suspending its mapped user account immediately blocks API requests with `403`.
- Rotating (**Rotate Key**) or deleting (**Delete Mapping**) a key immediately invalidates the old key.
- Repeated invalid pairing key attempts from the same IP are temporarily rate-limited (`429 Too Many Requests` with `Retry-After`).

---

## Mobile API Reference (`/api/mobile/v1/*`)

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/mobile/v1/bootstrap` | Returns instance metadata, `protocolVersion`, `authMode`, `capabilities`, supported `collections`, and endpoint paths |
| `GET` | `/api/mobile/v1/me` | Verifies the pairing key and returns client + mapped account info |
| `GET` | `/api/mobile/v1/sync` | Incremental delta sync across all (or `?collections=a,b`) collections plus deletion tombstones |
| `GET` | `/api/mobile/v1/collections/:collection` | Lists items (supports `?limit=1..500`, default `200`, and `?updatedSince=<iso>`) |
| `GET` | `/api/mobile/v1/collections/:collection/:id` | Fetches a single item by ID (`404` if missing) |
| `POST` | `/api/mobile/v1/collections/:collection` | Creates or upserts an item (auto-generates `id` if omitted; returns `201`) |
| `PATCH` | `/api/mobile/v1/collections/:collection/:id` | Partially updates an existing item (`404` if missing) |
| `PUT` | `/api/mobile/v1/collections/:collection/:id` | Replaces or upserts an item at the given ID |
| `DELETE` | `/api/mobile/v1/collections/:collection/:id` | Deletes an item and records a sync deletion tombstone |

### Validation Rules
- `:collection` must be one of the 17 allowlisted collections below.
- `:id` (and optional `body.id` on `POST`) must match `^[a-zA-Z0-9_-]{1,128}$`.
- Request bodies on `POST`/`PATCH`/`PUT` must be JSON objects.

### Quick `curl` Examples

```bash
# Bootstrap instance config
curl -H "Authorization: Bearer tc_mob_YOUR_KEY" \
  "https://your-instance.example.com/api/mobile/v1/bootstrap"

# List events
curl -H "Authorization: Bearer tc_mob_YOUR_KEY" \
  "https://your-instance.example.com/api/mobile/v1/collections/events?limit=100"

# Create a task
curl -X POST \
  -H "Authorization: Bearer tc_mob_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"title":"Mobile check","status":"todo","priority":"medium"}' \
  "https://your-instance.example.com/api/mobile/v1/collections/tasks"

# Update a task
curl -X PATCH \
  -H "Authorization: Bearer tc_mob_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"status":"completed"}' \
  "https://your-instance.example.com/api/mobile/v1/collections/tasks/tsk-123"

# Delete a task
curl -X DELETE \
  -H "Authorization: Bearer tc_mob_YOUR_KEY" \
  "https://your-instance.example.com/api/mobile/v1/collections/tasks/tsk-123"
```

---

## Supported Collections

- `tags`
- `events`
- `prompts`
- `tasks`
- `todos`
- `notes`
- `birthdays`
- `contacts`
- `subscriptions`
- `projects`
- `workChunks`
- `projectTasks`
- `monthlyGoals`
- `ratingScales`
- `goalDefinitions`
- `timers`
- `archive`

---

## Delta Sync & Offline Caching

Use `GET /api/mobile/v1/sync` to keep a local mobile database (Room, SwiftData, CoreData, Drift/SQLite) in sync without downloading everything on every refresh:

1. **Initial sync:** Call `GET /api/mobile/v1/sync` (no `since` parameter). Save the returned `serverTime` as `lastSyncIso`.
2. **Incremental sync:** Call `GET /api/mobile/v1/sync?since=<lastSyncIso>` (optionally add `&collections=events,tasks,timers`).
   - Upsert every record returned under `data[collection]`.
   - Delete any local record listed in `deletions` (`{ collection, id, deletedAt }`).
   - Update `lastSyncIso` to the new `serverTime`.

You can also pass `?updatedSince=<iso>` to `GET /api/mobile/v1/collections/:collection` to receive changed items and that collection's `deletions` array.

---

## AI Routes from Mobile

Paired mobile apps can call the instance's server-side AI endpoints using the same pairing key—`GEMINI_API_KEY` stays strictly on the server and is never shipped in the mobile app:

- `POST /api/ai/schedule-chat`
- `POST /api/prompt/test`

`GET /api/mobile/v1/bootstrap` includes `capabilities.aiScheduleChat` and `capabilities.promptTest` booleans so the mobile UI can enable or hide AI features depending on whether the host configured `GEMINI_API_KEY`.

---

## Optional Firestore Read Mode

For hybrid deployments that also sign in with Google on mobile via Firebase Auth, you can append `?source=firestore` to `GET /api/mobile/v1/collections/:collection` while sending **both**:
- `X-Mobile-Client-Key: tc_mob_<hex>`
- `Authorization: Bearer <firebase_google_id_token>`

The server verifies the Google token matches the pairing key's mapped email and queries that user's Firestore subcollection. Similarly, `GET /api/mobile/v1/me` verifies the Firebase token if one is sent alongside `X-Mobile-Client-Key`.

---

## Self-Hosting Persistence & Security Notes

- **Persist `/app/data`:** Pairing keys, instance collections used by `/api/mobile/v1/*`, `timers`, and sync deletion tombstones are stored in SQLite (`SQLITE_DB_PATH`, defaulting to `./chronos_app.sqlite` locally and `/app/data/chronos_app.sqlite` in Docker). On ephemeral container platforms (Cloud Run, Fly.io, Render, etc.), mount a persistent volume at `/app/data` so keys and data survive restarts.
- **Always use HTTPS in production:** Pairing keys act as bearer credentials; serve your public instance over TLS (via Cloud Run, Firebase Hosting, Caddy, or Nginx).
- **One key per device:** Issue separate pairing keys for each phone or tablet so a lost device can be suspended or deleted without disconnecting other devices.
- **Use a stable production URL:** Do not pair production mobile apps to temporary development preview URLs.

---

## Troubleshooting

- **`401 Missing pairing key` / `Invalid mobile client pairing key`:** Verify the full `tc_mob_...` key is sent in `X-Mobile-Client-Key` or `Authorization: Bearer <key>`. If unsure, generate a fresh key via **Rotate Key** in `/admin` → **Mobile App Connect**.
- **`403 This mobile client mapping has been suspended`:** Re-enable the device (and verify its mapped user account is active) in `/admin` → **Mobile App Connect** / **User Management**.
- **`429 Too many invalid pairing key attempts`:** Wait for the `Retry-After` window (up to 15 minutes) after 5 consecutive failed attempts from the same IP.
- **Pairing keys disappear after redeploy/restart:** Ensure `SQLITE_DB_PATH` points to a persistent volume (e.g., `/app/data/chronos_app.sqlite` in Docker).
- **`GEMINI_API_KEY is missing` on AI routes:** Set `GEMINI_API_KEY` on the server environment and restart.
