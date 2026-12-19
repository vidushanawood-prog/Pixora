# PIXORA Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity Integrity**: Every document created with an ownership field (`uid`, `creatorId`, `ownerId`, `authorId`, `followerId`, `reporterId`) must strictly equal `request.auth.uid`.
2. **Moderation Gate**: Regular users may only create wallpapers with `status == 'pending'`. Only verified administrators may transition wallpaper `status` to `'approved'` or `'rejected'`.
3. **Public Feed Isolation**: Unauthenticated and non-admin list queries on `/wallpapers` must only match `resource.data.status == 'approved'` (or owned by `request.auth.uid`).
4. **PII Isolation**: User email addresses are stored exclusively in `/users/{userId}/private/info` and readable only by `isOwner(userId)` or `isAdmin()`.
5. **Admin Privilege Protection**: `/admins/{adminId}` is never writable by client users. `isAdmin()` checks `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` or verified bootstrapped runtime admin email (`request.auth.token.email == 'vidushanawood@gmail.com' && request.auth.token.email_verified == true`).
6. **Temporal & Volumetric Integrity**: All `createdAt` / `updatedAt` timestamps must equal `request.time`. All string fields enforce explicit `.size()` limits matching `firebase-blueprint.json`. All document IDs enforce `^[a-zA-Z0-9_\-]+$` (<= 128 chars).
7. **Duplicate & Array Bounds**: `likes` use composite ID `{wallpaperId}_{userId}` and `follows` use `{followerId}_{creatorId}`. `tags` array <= 10 elements, `wallpaperIds` array in collections <= 100 elements.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Approve Wallpaper**: `{ status: "approved", creatorId: "userA", ... }` on `create` -> DENIED.
2. **Creator Spoofing**: `{ creatorId: "victimUid", status: "pending", ... }` by `userA` -> DENIED.
3. **Shadow Admin Field on Profile**: `{ uid: "userA", isAdmin: true, ... }` -> DENIED by `hasOnly()`.
4. **PII Leak Attempt**: `GET /users/victimUid/private/info` by `userA` -> DENIED.
5. **Unverified Admin Email Spoof**: Token `{ email: "vidushanawood@gmail.com", email_verified: false }` -> DENIED.
6. **Client Timestamp Forgery**: `{ createdAt: "2020-01-01T00:00:00Z" }` -> DENIED (`!= request.time`).
7. **Oversized Title Poisoning**: `{ title: "A".repeat(500) }` -> DENIED (`size() > 100`).
8. **ID Poisoning**: `CREATE /wallpapers/bad$$id!@#` -> DENIED by `isValidId()`.
9. **Unauthorized Collection Read**: `GET /collections/privateCol` owned by `userB` by `userA` -> DENIED.
10. **Fake Counter Inflation**: `UPDATE /wallpapers/wp1 { likesCount: 999999 }` by `userA` -> DENIED (only `isAdmin()` or strictly controlled fields).
11. **Report Hijack**: `LIST /reports` by non-admin user -> DENIED unless scoped to `reporterId == request.auth.uid`.
12. **Comment Delete Hijack**: `DELETE /comments/c1` authored by `userB` by `userA` -> DENIED.
