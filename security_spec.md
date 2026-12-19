# Security Specification — سُفرة (Sufra POS, Storefront, Kiosk & KDS)

## 1. Data Invariants
1. **Menu Integrity**: Only verified admins or active staff may create, update, or delete items in `/products/{productId}`. Everyone may read menu items (zero PII).
2. **PII Isolation**: Customer name, phone number, and delivery address are stored strictly in `/orders/{orderId}/customer/info` and never in `/orderStatus/{orderId}` or `/orders/{orderId}`. Reading customer PII is restricted strictly to verified admins, active staff, or the authenticated owner.
3. **Order Creation Integrity**: Any newly created order must start with `status == 'new'`, `printCount == 0`, server timestamps (`createdAt == request.time && updatedAt == request.time`), a bounded `items` array (`1..30` items), positive finite amounts, and atomically create `/orderStatus/{orderId}` via `existsAfter()`.
4. **No Blanket Reads or Scraping**: `/orders` cannot be listed publicly; `/orderStatus` disables `list` entirely and allows exact-ID `get` lookups only.
5. **Terminal State Locking**: Orders reaching `completed` or `cancelled` cannot transition back unless overridden by a verified admin.
6. **Admin Verification**: Admin privileges require `request.auth.token.email_verified == true` AND match either the bootstrapped owner email (`zmocj392@gmail.com`) or an active `/staff/{uid}` record with `role == 'admin'`.

## 2. The Dirty Dozen Adversarial Payloads
1. **Spoofed Admin Email**: `request.auth.token.email = "zmocj392@gmail.com"`, `email_verified = false` writing to `/products/p1` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Product**: Creating `/products/p1` with extra field `isVerified: true` -> `PERMISSION_DENIED`.
3. **Negative Price Injection**: Creating `/products/p1` with `price: -50` -> `PERMISSION_DENIED`.
4. **Order Status Shortcut**: Creating `/orders/o1` with `status: "completed"` -> `PERMISSION_DENIED`.
5. **Fake Client Timestamp**: Creating `/orders/o1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
6. **Oversized Items Array**: Creating `/orders/o1` with 31 items -> `PERMISSION_DENIED`.
7. **Orphan Order Without Status Doc**: Creating `/orders/o1` without creating `/orderStatus/o1` in the same batch -> `PERMISSION_DENIED`.
8. **ID Poisoning Attack**: Writing to `/products/` with a 200-char or symbol-filled ID -> `PERMISSION_DENIED`.
9. **Unauthorized PII Read**: Non-staff user reading `/orders/o1/customer/info` owned by `'guest'` -> `PERMISSION_DENIED`.
10. **Order Scraping Query**: Public user calling `list` on `/orders` or `/orderStatus` -> `PERMISSION_DENIED`.
11. **Terminal State Reopen**: Staff user updating an order from `status: "completed"` back to `status: "new"` -> `PERMISSION_DENIED`.
12. **Self-Assigned Admin Role**: Signed-in user creating `/staff/{uid}` with `role: "admin"` -> `PERMISSION_DENIED`.
