# Security Specification & Threat Model — Zero Waste Food Network

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every unspecified path denies read and write access (`allow read, write: if false;`).
2. **PII Isolation**:
   - `/users/{userId}` stores `email` and `contactName` and is readable/writable strictly by `userId == request.auth.uid` or `isAdmin()`.
   - `/listings/{listingId}/private/handoff` stores `contactPhone` and `handoffPin`, readable only by the listing `ownerUid`, the reserving NGO (`reservedByUid`), or `isAdmin()`.
3. **Identity Integrity**:
   - Every create validates `ownerUid`/`uid`/`reporterUid == request.auth.uid` and `request.auth.token.email_verified == true`.
   - `ownerUid`, `uid`, `listingId`, and `createdAt` are immutable on update.
4. **Role & Privilege Protection**:
   - Admin access requires `request.auth.token.email == 'nandishragati1@gmail.com' && request.auth.token.email_verified == true`, OR existence in `/admins/{uid}` (client writes to `/admins` are permanently denied).
   - Donors cannot self-approve (`moderationStatus: 'approved'` on create only for verified donors or admins) or self-verify in `/donorTrust/{donorUid}`.
5. **Action-Based Updates & Terminal State Locking**:
   - Once `completed == true` or `moderationStatus == 'rejected'`, non-admin updates to `/listings/{listingId}` are blocked.
   - Reservation updates can only change reservation fields (`reserved`, `reservedByUid`, `reservedByName`, `reservedAt`, `passCode`, `updatedAt`).
   - Completion updates require `reserved == true`, `reservedByUid == request.auth.uid`, and can only change completion/handoff fields.
   - Report updates can only increment `reportCount` by 1 and optionally set `moderationStatus` to `'flagged'`.
6. **Temporal Integrity**: `createdAt == request.time` on create and `updatedAt == request.time` on update for all Firestore timestamp fields.
7. **Compact Docs & Total Size Guards**: Every string field enforces `.size() <= MAX`; `allergens` is bounded to `<= 10` items with first-element type validation; `listingPhotos` enforces `dataUrl.size() <= 350000`.

## 2. Dirty Dozen Adversarial Payloads (All Must Be Denied)
1. **Identity Spoofing on Listing Create**: Signed-in user A creates `/listings/x` with `ownerUid: "userB"`.
2. **Unverified Email Write**: Signed-in user with `email_verified: false` attempts to create `/listings/x` or `/users/{uid}`.
3. **Admin Email Spoof**: User with `email: "nandishragati1@gmail.com"` and `email_verified: false` tries to approve a pending listing.
4. **PII Leak (User Profile)**: User A executes `get` on `/users/userB`.
5. **PII Leak (Handoff PIN / Phone)**: Unrelated signed-in user C reads `/listings/l1/private/handoff`.
6. **Shadow Field Injection**: Donor creates `/listings/x` with extra ghost field `isAdminApproved: true`.
7. **Value Poisoning on Update**: NGO reserves a listing but sends `weightKg: 999999` or `passCode: 12345` (number).
8. **Self-Verification on DonorTrust**: Donor updates `/donorTrust/{ownUid}` setting `verified: true, suspended: false`.
9. **Terminal State Bypass**: Anyone (non-admin) updates a listing whose `completed == true` to set `reserved: false`.
10. **ID Poisoning**: Attacker creates `/listings/` with a 500-character document ID containing spaces or `$`.
11. **Timestamp Forgery**: User creates `/listings/x` with `createdAt` set to a past date instead of `request.time`.
12. **Client-Side Report Tampering**: User sets `reportCount: 0` or deletes `/listings/l1/reports/r1`.
