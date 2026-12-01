/**
 * Firestore Security Rules Test Specification (Emulator Suite compatible)
 * Covers the Dirty Dozen adversarial payloads in security_spec.md.
 */

export const dirtyDozenPayloads = [
  { name: 'Unauthenticated project read', path: '/projects/p1', op: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified user profile write', path: '/users/u1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user profile write', path: '/users/u2', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Unscoped projects list', path: '/projects', op: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'Non-member task create', path: '/projects/p1/tasks/t1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow field injection on task', path: '/projects/p1/tasks/t1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Invalid document ID characters', path: '/projects/bad$id', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Immutable ownerId mutation', path: '/projects/p1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Join project without pending invite', path: '/projects/p1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Reuse accepted invite token', path: '/invites/inv1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'List another user invites', path: '/invites', op: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'Out-of-bounds task progress (>100)', path: '/projects/p1/tasks/t1', op: 'update', expected: 'PERMISSION_DENIED' },
];
