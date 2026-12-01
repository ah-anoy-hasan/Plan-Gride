# Firestore Security Specification

## 1. Data Invariants
1. **Identity Isolation**: `/users/{userId}` can only be read or written by the authenticated verified user whose `uid == userId`. No user can list `/users`.
2. **Project Membership Gate**: A project document `/projects/{projectId}` can only be read (`get`/`list`) by users whose `uid` is present in `memberUids` (`memberUids.size() <= 30`).
3. **Subcollection Master Gate**: Every read or write on `/projects/{projectId}/members/{memberId}` and `/projects/{projectId}/tasks/{taskId}` requires the caller to be a verified member of `/projects/{projectId}`.
4. **Invite-Backed Joining**: A non-member can join `/projects/{projectId}` ONLY by atomically updating a `pending` `/invites/{inviteId}` document to `accepted` (`acceptedByUid == request.auth.uid`), adding only their own `uid` to `memberUids`, and creating their `/projects/{projectId}/members/{uid}` document.
5. **Strict Keys & Types**: Every document write validates required keys, allowed keys (`hasOnly`), string `.size()` bounds, regex IDs (`^[a-zA-Z0-9_\-]+$`), and server timestamps (`request.time`).

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read on `/projects/p1` -> `PERMISSION_DENIED`.
2. Unverified email user creating `/users/{uid}` -> `PERMISSION_DENIED`.
3. User A creating `/users/userB` -> `PERMISSION_DENIED`.
4. User A listing `/projects` without membership -> `PERMISSION_DENIED`.
5. Non-member creating `/projects/p1/tasks/t1` -> `PERMISSION_DENIED`.
6. Member injecting shadow field `isAdmin: true` into `/projects/p1/tasks/t1` -> `PERMISSION_DENIED`.
7. Member setting invalid `id` with `/` or >128 chars on `/projects/{badId}` -> `PERMISSION_DENIED`.
8. Member mutating immutable `ownerId` or `createdAt` on `/projects/p1` -> `PERMISSION_DENIED`.
9. Non-member attempting to add themselves to `memberUids` without a pending `/invites/{inviteId}` -> `PERMISSION_DENIED`.
10. Member attempting to reuse an already `accepted` invite -> `PERMISSION_DENIED`.
11. User A listing `/invites` belonging to User B -> `PERMISSION_DENIED`.
12. Member setting invalid `progress: 150` or `status: 'hacked'` on a task -> `PERMISSION_DENIED`.
