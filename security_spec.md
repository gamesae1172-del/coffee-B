# Coffee B POS — Firestore Security Specification

## 1. Data Invariants
1. **Verified Google/Gmail Auth**: Every read and write requires an authenticated user with `request.auth.token.email_verified == true`.
2. **Owner-Only Catalog & Config**: Only Owners (`isAdmin()`, bootstrapped as `gamesae1172@gmail.com` or emails registered in `/ownerEmails/{email}`) can create, update, or delete `/menus/{menuId}`, `/promos/{promoId}`, `/settings/*`, and `/ownerEmails/{emailId}`.
3. **Immutable Add-Only Ledger**: Cashiers can only `create` new `/transactions/{invoiceId}` documents where `cashierUid == request.auth.uid` and `cashierEmail == request.auth.token.email`, with server-validated `createdAt == request.time`. `update` and `delete` on `/transactions/{invoiceId}` are strictly denied (`false`).
4. **PII Isolation**: `/users/{userId}` and `/transactions/{invoiceId}` contain email PII. Reads/lists on `/users/{userId}` are restricted to the document owner (`request.auth.uid == userId`) or `isAdmin()`. Lists on `/transactions/{invoiceId}` are restricted to `isAdmin()` or `resource.data.cashierUid == request.auth.uid`.
5. **Anti-Privilege-Escalation**: Users creating `/users/{userId}` can only assign `role == 'cashier'` and cannot alter `role` on update unless `isAdmin()`.
6. **Strict Schema & Bounds**: Every create and update enforces exact allowed keys (`hasAll` + `hasOnly` / `affectedKeys().hasOnly`), string length bounds, ID regexes (`^[a-zA-Z0-9_\-]+$`), and server timestamps (`request.time`).

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/menus/MNU-001` or `/transactions/CB-001` -> Denied.
2. Unverified email (`email_verified: false`) pretending to be `gamesae1172@gmail.com` -> Denied (`isVerifiedUser()` requires `email_verified == true`).
3. Cashier (`non-admin`) attempting to `create`, `update`, or `delete` `/menus/MNU-001` -> Denied.
4. Cashier attempting to `create`, `update`, or `delete` `/promos/PRM-001` -> Denied.
5. Cashier attempting to `update` or `delete` an existing `/transactions/CB-001` -> Denied.
6. Cashier attempting to `create` a transaction with `cashierUid` spoofed to another user's UID -> Denied.
7. Cashier attempting to `create` a transaction with `createdAt` set to a forged client timestamp != `request.time` -> Denied.
8. Cashier attempting to `list` `/transactions` without `where('cashierUid', '==', auth.uid)` -> Denied by `allow list`.
9. User attempting to `create` `/users/{uid}` with `role: 'owner'` or shadow field `isAdmin: true` -> Denied.
10. User attempting to `update` `/users/{uid}` to change `role` from `'cashier'` to `'owner'` -> Denied.
11. User attempting to `get` or `list` another user's `/users/{otherUid}` document -> Denied.
12. Owner attempting a Shadow Update on `/menus/{menuId}` adding an undeclared ghost field `ghostField: true` or oversized `ID_Menu` (>64 chars) -> Denied.
