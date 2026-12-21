# ChronosPlan Cloud Database Security Specification (Phase 0)

## 1. Data Invariants & Isolation Laws
1. **Strict Owner Isolation**: Every user collection (`/users/{userId}/...`) belongs exclusively to `userId` (`request.auth != null && request.auth.uid == userId && request.auth.token.email_verified == true`). No cross-user reads, list scraping, or writes are permitted.
2. **PII Isolation**: User profiles (`/users/{userId}`) and private contacts (`/users/{userId}/contacts/{contactId}`) containing `email`, `phone`, and `address` are strictly restricted to `isOwner(userId)`.
3. **Referential Integrity**: A `WorkChunkItem` (`/users/{userId}/workChunks/{chunkId}`) and a `ProjectTaskItem` (`/users/{userId}/projectTasks/{taskId}`) cannot be created or updated unless their referenced `projectId` exists under `/users/{userId}/projects/{projectId}` (enforced via `exists()`). `projectId` is immutable on update.
4. **Immutable Ownership & Temporal Integrity**: `id`, `ownerId`, and `createdAt` are immutable once created. `createdAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on both creation and update.
5. **No Shadow Fields / Type Poisoning**: Every write passes a dedicated `isValid<Entity>(incoming())` helper enforcing `keys().hasAll(...)`, `keys().hasOnly(...)`, enum allowlists, bounded string lengths, and bounded array lengths (`<= 50` items, or `<= 100` validated subtask maps) with element type guards.
6. **Path ID Poisoning Guard**: Every single-document `get`, `create`, `update`, and `delete` enforces `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) or `isValidEmailId(emailId)` on `/allowedUsers`.
7. **Super Admin & Email Allowlist Enforcement**: `/systemConfig/superAdmin` is strictly accessible only to the bootstrapped `isSuperAdmin()` identity. Regular Google users can only `get` their own `/allowedUsers/{email}` doc and can only read/write `/users/{userId}` workspaces when allowlisted (`isAllowedUser()`). Only `isSuperAdmin()` can list or mutate `/allowedUsers`.
8. **Monthly Goal Bounds**: Each `MonthlyGoalItem` under `/users/{userId}/monthlyGoals/{goalId}` must enforce `month` in `1..12`, `year` in `2000..2100`, `progress` in `0..100`, bounded `milestones` array (`<= 20` strings), bounded optional `company` (`<= 120`), `seriesId` (`<= 128`), `spanLabel` (`<= 80`), `sourceGoalId` (`<= 128`), `richDescription` (`<= 50000`), and bounded rating fields (`ratingValue` in `0..100`, `ratingMax` in `2..100`, `ratingLevels` `<= 20` strings).
9. **Rating Scale & Goal Definition Bounds**: Each `RatingScaleItem` under `/users/{userId}/ratingScales/{scaleId}` enforces `maxValue` in `2..100`, `mode` in `['stars', 'numeric', 'labels']`, and `levels` `<= 20` strings (`<= 60` chars). Each `GoalDefinitionItem` under `/users/{userId}/goalDefinitions/{goalDefId}` enforces `title` (`1..300`), `richContent` (`0..50000`), and valid bounded rating fields.
10. **Archived Item Staging & Bounds**: Each `ArchivedItem` under `/users/{userId}/archive/{archiveId}` enforces allowlisted `entityType` (including `'project'`, `'work_chunk'`, `'project_task'`), valid `originalId`, bounded `title` (`1..300`), optional `summary` (`<= 500`), bounded `itemData` map (`1..40` keys), optional `relatedChunks` (`<= 100` maps), and optional `relatedTasks` (`<= 200` maps).
11. **Project, Work Chunk & Subtask Bounds**: `ProjectItem` enforces `objectives` (`<= 20` strings `<= 300` chars) and boolean `archived`; `WorkChunkItem` enforces valid `status` (`todo`, `in_progress`, `blocked`, `completed`), bounded `dependencies` (`<= 30` IDs), and non-negative `sortOrder`; `ProjectTaskItem` enforces bounded `subtasks` (`<= 100` `{ id, title, completed }` maps) and valid optional `workChunkId`.
12. **Todo Bounds**: Each `TodoItem` under `/users/{userId}/todos/{todoId}` enforces `todoType` in `['quick', 'long']`, `title` (`1..300`), optional `details` (`<= 50000`), `tags` (`<= 30` strings `<= 60` chars), and `subtasks` (`<= 100` `{ id, title, completed }` maps).

## 2. The "Dirty Dozen" Adversarial Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: `auth = null` attempting `get` or `create` on `/users/u1/projects/p1`.
2. **Unverified Email Spoof**: `auth = { uid: 'u1', token: { email_verified: false } }` writing to `/users/u1/events/evt1`.
3. **Cross-Tenant IDOR**: User `u2` attempting `get`, `list`, `update`, or `delete` on `/users/u1/contacts/c1`.
4. **Owner Spoofing**: User `u1` creating `/users/u1/projects/p1` with `ownerId: "u2"`.
5. **Shadow / Ghost Field Injection**: User `u1` sending `{ ...validProject, isAdmin: true }` on create or update.
6. **Orphan Work Chunk / Project Task**: User `u1` creating `/users/u1/workChunks/wc1` or `/users/u1/projectTasks/t1` referencing non-existent `projectId: "missing-proj"`.
7. **Client Clock Manipulation**: User `u1` sending ISO string or forged past `createdAt` / `updatedAt` instead of `request.time` (`serverTimestamp()`).
8. **Immutable Field Tampering**: User `u1` attempting to modify `createdAt`, `ownerId`, or `projectId` during an `update` on `/users/u1/workChunks/wc1`.
9. **Path ID Poisoning (Denial of Wallet)**: User `u1` writing document ID > 128 chars or containing invalid characters (`"../../admin"` or `"a".repeat(500)`).
10. **String/Payload Bomb**: User `u1` writing a `title` > 300 chars or `description` > 10,000 chars on `/users/u1/events/e1`.
11. **Array Type/Size Poisoning**: User `u1` writing `tagIds: [12345]` (non-string), `subtasks: [{ bad: true }]`, or `objectives` > 20 items.
12. **Blanket Collection List Without Ownership**: User `u2` querying `/users/u1/notes` where `resource.data.ownerId != request.auth.uid`.
13. **Non-Allowlisted Gmail User Creating Profile/Data**: Verified Google user not in `/allowedUsers` attempting `create` on `/users/{uid}` or `/users/{uid}/events/e1`.
14. **Privilege Escalation / Allowlist Enumeration**: Non-admin user attempting `get` on `/systemConfig/superAdmin`, `list` on `/allowedUsers`, or `create` on `/allowedUsers/{email}`.
15. **Out-of-Range Monthly Goal Month/Progress**: User `u1` creating `/users/u1/monthlyGoals/goal_1` with `month: 13` or `progress: 150`.
16. **Oversized WYSIWYG Goal Definition Payload**: User `u1` creating `/users/u1/goalDefinitions/gdef_1` with `richContent` > 50,000 chars or `ratingValue: 999`.
17. **Invalid Rating Scale Definition**: User `u1` creating `/users/u1/ratingScales/scale_1` with `maxValue: 500` or `levels` > 20 entries.
18. **Archive Entity-Type / Map Bomb**: User `u1` creating `/users/u1/archive/arc_1` with unknown `entityType: "system"` or `itemData` exceeding 40 keys.
19. **Invalid Work Chunk Status / Negative SortOrder**: User `u1` creating `/users/u1/workChunks/wc_bad` with `status: "unknown"` or `sortOrder: -5`.
20. **Invalid Todo Type / Oversized Details / Bad Subtask**: User `u1` creating `/users/u1/todos/todo_bad` with `todoType: "invalid"`, `details` > 50,000 chars, or `subtasks: [{ bad: true }]`.
