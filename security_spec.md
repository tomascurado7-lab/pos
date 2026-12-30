# POS UNIVERSAL — Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Tenant Isolation**: No user may read, list, create, update, or delete any document under `/organizations/{orgId}/...` unless they are the organization's `ownerId`, have an active membership doc at `/organizations/{orgId}/members/{uid}`, or (for platform metadata) are a verified Super Admin.
2. **PII Isolation**: `/users/{userId}` containing `email` is strictly readable and writable only by `request.auth.uid == userId`.
3. **Immutable Ledgers**: `stockMovements`, `fiscalDocuments`, `cashMovements`, and `auditLogs` are append-only (`allow update, delete: if false`).
4. **No Self-Assigned Privileges**: Users cannot write to `/admins/{uid}` or modify `subscriptionStatus`/`planCode` on their own organization (only Super Admin may suspend/reactivate or alter plans).
5. **Email Verification Gate**: All mutating operations require `request.auth.token.email_verified == true`.
6. **Temporal & Schema Integrity**: Every create/update validates required keys, allowed keys, string lengths, positive/valid numeric bounds, and `request.time` server timestamps.
7. **No Secrets in Firestore**: Payment adapter docs (`paymentConfigs`) only store non-secret flags (`enabled`, `environment`, `status`, `merchantRef`).

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Cross-tenant product read: Auth user B attempts `GET /organizations/{orgA}/products/{p1}` -> DENIED.
2. Cross-tenant sale list: Auth user B attempts `LIST /organizations/{orgA}/sales` -> DENIED.
3. Identity spoofing on create: User A creates org with `ownerId: userB` -> DENIED.
4. Shadow field injection: User A creates product with extra key `isVerified: true` -> DENIED.
5. ID poisoning: User A creates product with 200-char ID containing invalid chars -> DENIED.
6. Unverified email write: Token with `email_verified: false` matching Super Admin email attempts plan update -> DENIED.
7. Ledger tampering: Owner attempts `UPDATE` or `DELETE` on `stockMovements/{id}` -> DENIED.
8. Fiscal document deletion: Owner attempts `DELETE` on `fiscalDocuments/{id}` -> DENIED.
9. Audit log tampering: Owner attempts `UPDATE` on `auditLogs/{id}` -> DENIED.
10. PII leak: User B attempts `GET /users/{userA}` -> DENIED.
11. Timestamp spoofing: Client sends past `createdAt` instead of `serverTimestamp()` -> DENIED.
12. Negative/poisoned price: Client writes `salePrice: -100` or string `"100"` -> DENIED.
