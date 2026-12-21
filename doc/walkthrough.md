# Security Summary

**Reviewed Areas**: Frontend components, Express server routes, Outlook OAuth flow, SQLite migrations, Firestore rules, and package dependencies  
**Issues Resolved (This Pass)**: 6 Fixed, 6 Needs Follow-Up

### Issues Resolved (This Pre-Deployment Audit)
| Area | File | Location | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Raw HTML Rendering | `src/components/NotificationActionModal.tsx`, `src/components/AppointmentsView.tsx`, `src/components/NotesView.tsx` | 4 sites | Event descriptions and note contents were rendered with `dangerouslySetInnerHTML`, allowing injected markup/scripts to execute if present in stored content. | High | Fixed | Replaced all four raw HTML sinks with the existing `SafeRichTextViewer` component (`src/utils/richText.tsx`). |
| Unvalidated External Links | `src/components/SubscriptionsView.tsx`, `src/components/OutlookMonitorView.tsx` | `SubscriptionsView.tsx:849,1318`, `OutlookMonitorView.tsx:574` | User-editable subscription URLs and Outlook message links were passed directly to `<a href=...>` without checking the URL scheme. | Medium | Fixed | Added `getSafeExternalUrl()` in `src/utils/richText.tsx` allowing only `http:` and `https:` URLs and wrapped external links with it. |
| Outlook OAuth State & Callback Verification | `server.ts`, `src/components/OutlookMonitorView.tsx` | `server.ts:1933–2030`, `OutlookMonitorView.tsx:148–164` | `/api/outlook/auth/url` emitted a static `state` value, `/api/outlook/auth/callback` marked Outlook connected even with no `code`, and the popup listener did not verify `e.origin` or handle `OUTLOOK_AUTH_ERROR`. | High | Fixed | Added a random single-use CSRF `state` token map with a 10-minute TTL, required a valid state and non-empty authorization `code` before updating connection status, verified `e.origin === window.location.origin` in `handleAuthMessage`, and surfaced OAuth error notices. |
| Hardcoded Defaults & Unprotected Share Code | `src/components/OutlookMonitorView.tsx`, `src/components/SettingsView.tsx`, `src/components/SyncModal.tsx` | Multiple | A personal Outlook email (`ronronteano@outlook.com`) and shared default sync passphrase (`ChronosSecret2026`) were hardcoded in client UI defaults; empty passphrases could still export plaintext Base64 labeled as encrypted. | Medium | Fixed | Cleared hardcoded email and passphrase defaults, updated the reset summary label, and required a non-empty passphrase before generating P2P sync payloads. |
| SQLite Migration Column Loss | `src/db/database.ts` | 467–520 | Rebuilding `project_tasks` during migration omitted `work_chunk_id` and `subtasks`, dropping existing data on older databases before later `ALTER TABLE` statements re-added empty columns. | Medium | Fixed | Checked for existing `work_chunk_id` and `subtasks` columns and preserved their values during the `project_tasks_migrated` copy. |
| Stale Deleted Timer in UI | `src/App.tsx` | 1114–1124 | The Firestore `timers` listener skipped `setTimers(...)` when `items.length === 0`, leaving the last deleted timer visible on screen until refresh. | Low | Fixed | Removed the `items.length > 0` guard so deleting the final timer immediately clears local state. |

### Needs Follow-Up Before Going Live
| Area | Location | Why It Matters | Recommended Action |
|---|---|---|---|
| Dependency Advisories | `package.json` / `bun.lock` | `bun audit` reported 13 advisories (2 critical, 9 high, 2 low), including `vite@8.3.5` (critical dev-server issue), `cross-spawn@7.0.6` (via `eslint`), `ws@8.22.0` (via `@google/genai`), `@grpc/grpc-js@1.9.16`, and `websocket-driver@0.8.0` (via `firebase`). | Upgrade `vite` and run a lockfile refresh (`bun update` or dependency bumps) before deploying. |
| Production Admin Secrets & Claim Window | `server.ts` | If `SUPER_ADMIN_DEFAULT_PASSWORD` is unset in production, the first verified Super Admin claimant can bootstrap `/admin`; `ADMIN_SESSION_SECRET` falls back to a random in-memory value per restart, and `activeAdminSessions` lives in memory. | Set `SUPER_ADMIN_DEFAULT_PASSWORD`, `SUPER_ADMIN_USERNAME`, `ADMIN_SESSION_SECRET`, and `GEMINI_API_KEY` in your hosting environment before launch. |
| Ephemeral SQLite Storage | `Dockerfile`, `server.ts` | Cloud Run containers lose `./chronos_app.sqlite` / `/app/data/chronos_app.sqlite` on restart or redeploy unless a persistent volume is mounted. | Attach persistent storage for SQLite or avoid relying on local SQLite for critical multi-instance state. |
| Firestore Allowlist Enforcement | `firestore.rules` | `isAllowedOwner(userId)` currently checks only `isOwner(userId)`, so any verified Google user can read/write their own `/users/{uid}/...` path directly even if not on the `/admin` allowlist (currently stored in SQLite). | Sync `/admin` allowlist updates into Firestore before tightening `isAllowedOwner` to enforce allowlist membership, so approved users are not locked out. |
| P2P Sync Obfuscation | `src/utils/sync.ts` | `encryptPayload` uses XOR + Base64, which obscures data lightly rather than providing strong encryption. | Avoid putting sensitive credentials in exported sync codes, or upgrade to Web Crypto `AES-GCM` with PBKDF2 key derivation. |
| Hosting Rewrite & Multi-User API Scope | `firebase.json`, `server.ts` | `firebase.json` rewrites `/api/**` to Cloud Run service `chronosplan` in `asia-southeast1`, and local SQLite `/api/*` endpoints share a single workspace DB rather than scoping rows per user. | Confirm the Cloud Run service ID/region match your deployment, and keep multi-user data strictly in per-UID Firestore paths. |

### Safeguards Previously Verified (Retained)
| Area | File | How It's Protected |
|---|---|---|
| Firebase Token Verification | `src/server/verifyFirebaseToken.ts` | Verifies RS256 signatures against Google public X.509 certificates, plus `aud`, `iss`, `exp`, `iat`, `auth_time`, `email_verified`, and `google.com` provider on `/api/*` requests. |
| Password Storage & Comparison | `src/utils/passwordCrypto.ts`, `server.ts` | Stores Super Admin credentials as salted PBKDF2-SHA256 hashes (100,000 iterations) and compares secrets/digests in constant time. |
| Database Queries | `src/db/database.ts` | Uses prepared parameterized SQLite statements across queries. |
| Rules Baseline | `firestore.rules` | Passed `npx eslint firestore.rules` with zero errors; enforces default-deny root, Google provider verification, and per-UID isolation on `/users/{userId}`. |

---

## PoC Verification

### Safe Rendering of Event Descriptions and Note Body Content
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe HTML Rendering |
| Impact | High |
| Affected Files | `src/components/NotificationActionModal.tsx`, `src/components/AppointmentsView.tsx`, `src/components/NotesView.tsx` |
| Test Scenario | Rendering an appointment description or note containing `<img src=x onerror=alert(1)>` or `<a href="javascript:alert(1)">link</a>` |

#### How It Was Fixed
Replaced all four `dangerouslySetInnerHTML` usages with `<SafeRichTextViewer />` from `src/utils/richText.tsx`, which parses HTML through an allowlist of safe tags/attributes and validates URLs before rendering.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Component receives stored `event.description` or `note.content` | Passed as `html` prop to `SafeRichTextViewer` |
| 2 | `SafeRichTextViewer` parses HTML with `DOMParser` into an inert document | No inline script or event handler executes during parsing |
| 3 | Elements not in the allowed tag list or attributes like `onerror` / `javascript:` URLs are stripped | Output renders strictly as safe React elements |

#### Conclusion
**Fix Verified** — Stored rich text renders formatted content safely without executing injected scripts or event handlers.

---

### Forged or Incomplete Outlook OAuth Callback
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing OAuth CSRF State & Code Validation |
| Impact | High |
| Affected Files | `server.ts`, `src/components/OutlookMonitorView.tsx` |
| Test Scenario | Requesting `GET /api/outlook/auth/callback` with no `code` or with a mismatched/missing `state`, or sending a cross-origin `postMessage` to the app window |

#### How It Was Fixed
Generated a 24-byte random state per authorization request in `outlookOAuthStates` (10-minute TTL, deleted on first use), rejected callbacks with missing/expired state or empty `code` before calling `updateOutlookSettings`, and added an `e.origin === window.location.origin` check in `OutlookMonitorView.tsx`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `GET /api/outlook/auth/callback` arrives without a valid `state` | `expectedExpiry` is `undefined`; `sendOutlookCallbackError` returns HTTP `400` without updating SQLite |
| 2 | Callback arrives with a valid `state` (consumed immediately) but empty `code` | `!rawCode` returns HTTP `400`; `isConnected` remains unchanged |
| 3 | Another origin posts `{ type: 'OUTLOOK_AUTH_SUCCESS' }` to the opener window | `e.origin !== window.location.origin` returns immediately before modifying state |

#### Conclusion
**Fix Verified** — Outlook connection state can no longer be flipped by an unverified callback or cross-origin window message.

---

### Preserving Existing Task Columns During SQLite Migration
#### Summary
| Field | Value |
|---|---|
| Issue Type | Data Loss During Schema Migration |
| Impact | Medium |
| Affected File | `src/db/database.ts:467–520` |
| Test Scenario | Starting the server against an older database where `project_tasks.due_date` is `NOT NULL` while `work_chunk_id` and `subtasks` already contain data |

#### How It Was Fixed
Inspected `PRAGMA table_info(project_tasks)` for `work_chunk_id` and `subtasks`, added both columns to `project_tasks_migrated`, and copied existing values conditionally with `COALESCE(subtasks, '[]')`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Migration inspects `ptCols` | Detects `hasWorkChunkId` and `hasSubtasks` accurately |
| 2 | `project_tasks_migrated` includes both columns | Table shape matches the current schema |
| 3 | `INSERT ... SELECT` copies existing values (or defaults if absent) | Existing `work_chunk_id` and `subtasks` data survives the rename |

#### Conclusion
**Fix Verified** — Upgrading older SQLite databases no longer drops task work-chunk links or subtasks.
