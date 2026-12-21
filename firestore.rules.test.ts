/**
 * Phase 0 Payload-First Security Test Specification for ChronosPlan Firestore Rules.
 * Covers the Dirty Dozen adversarial payloads against firestore.rules.
 */

export const DIRTY_DOZEN_CASES = [
  {
    name: '1. Unauthenticated access rejected',
    auth: null,
    path: '/users/user_1/projects/proj_1',
    operation: 'get',
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '2. Unverified email rejected on write',
    auth: { uid: 'user_1', token: { email_verified: false } },
    path: '/users/user_1/events/evt_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '3. Cross-tenant PII contact read rejected',
    auth: { uid: 'user_2', token: { email_verified: true } },
    path: '/users/user_1/contacts/cont_1',
    operation: 'get',
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '4. Owner spoofing on project create rejected',
    auth: { uid: 'user_1', token: { email_verified: true } },
    path: '/users/user_1/projects/proj_1',
    operation: 'create',
    payload: { id: 'proj_1', ownerId: 'user_2', name: 'Hijack' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '5. Shadow ghost field rejected via hasOnly()',
    auth: { uid: 'user_1', token: { email_verified: true } },
    path: '/users/user_1/subscriptions/sub_1',
    operation: 'update',
    payload: { isAdmin: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '6. Orphan projectTask without existing parent project rejected',
    auth: { uid: 'user_1', token: { email_verified: true } },
    path: '/users/user_1/projectTasks/ptsk_orphan',
    operation: 'create',
    payload: { id: 'ptsk_orphan', ownerId: 'user_1', projectId: 'non_existent_proj' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '7. Forged client timestamp rejected (must equal request.time)',
    auth: { uid: 'user_1', token: { email_verified: true } },
    path: '/users/user_1/tasks/tsk_1',
    operation: 'create',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '8. Immutable createdAt tampering on update rejected',
    auth: { uid: 'user_1', token: { email_verified: true } },
    path: '/users/user_1/notes/note_1',
    operation: 'update',
    payload: { createdAt: 'SERVER_TIME_MODIFIED' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '9. Oversized document ID rejected by isValidId()',
    auth: { uid: 'user_1', token: { email_verified: true } },
    path: `/users/user_1/tags/${'x'.repeat(130)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '10. Oversized event title rejected (> 300 chars)',
    auth: { uid: 'user_1', token: { email_verified: true } },
    path: '/users/user_1/events/evt_big',
    operation: 'create',
    payload: { title: 'a'.repeat(301) },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '11. Array element type poisoning rejected (non-string tagIds[0])',
    auth: { uid: 'user_1', token: { email_verified: true } },
    path: '/users/user_1/events/evt_bad_arr',
    operation: 'create',
    payload: { tagIds: [12345] },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '12. Cross-user list query rejected by resource.data.ownerId check',
    auth: { uid: 'user_2', token: { email_verified: true } },
    path: '/users/user_1/notes',
    operation: 'list',
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '13. Non-allowlisted Gmail user rejected on workspace creation',
    auth: { uid: 'stranger_uid', token: { email: 'stranger@gmail.com', email_verified: true } },
    path: '/users/stranger_uid/events/evt_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '14. Non-admin user rejected on systemConfig and allowedUsers enumeration',
    auth: { uid: 'user_2', token: { email: 'allowed@gmail.com', email_verified: true } },
    path: '/systemConfig/superAdmin',
    operation: 'get',
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '15. Out-of-range monthlyGoal month or progress rejected',
    auth: { uid: 'user_1', token: { email: 'allowed@gmail.com', email_verified: true } },
    path: '/users/user_1/monthlyGoals/goal_bad',
    operation: 'create',
    payload: { id: 'goal_bad', ownerId: 'user_1', year: 2026, month: 13, progress: 150 },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '16. Oversized goalDefinition richContent or out-of-range ratingValue rejected',
    auth: { uid: 'user_1', token: { email: 'allowed@gmail.com', email_verified: true } },
    path: '/users/user_1/goalDefinitions/gdef_bad',
    operation: 'create',
    payload: { id: 'gdef_bad', ownerId: 'user_1', title: 'Test', richContent: 'x'.repeat(50001), ratingValue: 999 },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '17. Out-of-range ratingScale maxValue rejected',
    auth: { uid: 'user_1', token: { email: 'allowed@gmail.com', email_verified: true } },
    path: '/users/user_1/ratingScales/scale_bad',
    operation: 'create',
    payload: { id: 'scale_bad', ownerId: 'user_1', name: 'Bad', mode: 'numeric', maxValue: 500, levels: ['1'] },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '18. Invalid archive entityType rejected',
    auth: { uid: 'user_1', token: { email: 'allowed@gmail.com', email_verified: true } },
    path: '/users/user_1/archive/arc_bad',
    operation: 'create',
    payload: { id: 'arc_bad', ownerId: 'user_1', entityType: 'unknown_type', originalId: 'x1', title: 'Bad' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '19. Orphan workChunk without existing parent project rejected',
    auth: { uid: 'user_1', token: { email: 'allowed@gmail.com', email_verified: true } },
    path: '/users/user_1/workChunks/wc_orphan',
    operation: 'create',
    payload: { id: 'wc_orphan', ownerId: 'user_1', projectId: 'non_existent_proj', title: 'Orphan Chunk', status: 'todo', priority: 'medium', startDate: '2026-01-01', targetEndDate: '2026-01-10', sortOrder: 1 },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '20. Invalid subtask shape inside projectTask rejected',
    auth: { uid: 'user_1', token: { email: 'allowed@gmail.com', email_verified: true } },
    path: '/users/user_1/projectTasks/ptsk_bad_sub',
    operation: 'create',
    payload: { id: 'ptsk_bad_sub', ownerId: 'user_1', projectId: 'proj_1', subtasks: [{ unexpectedField: true }] },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '21. Invalid todoType or oversized details in todos rejected',
    auth: { uid: 'user_1', token: { email: 'allowed@gmail.com', email_verified: true } },
    path: '/users/user_1/todos/todo_bad',
    operation: 'create',
    payload: { id: 'todo_bad', ownerId: 'user_1', title: 'Bad Todo', todoType: 'invalid_kind', details: 'x'.repeat(50001) },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '22. Cross-user list query on todos rejected',
    auth: { uid: 'user_2', token: { email: 'allowed@gmail.com', email_verified: true } },
    path: '/users/user_1/todos',
    operation: 'list',
    expected: 'PERMISSION_DENIED'
  }
] as const;
