# JoldiTopUp Security Specification

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read, created, or updated by the authenticated verified owner (`request.auth.uid == userId`) or an admin.
2. `UserProfile.uid` is immutable and must equal `{userId}`, and `walletBalance` must remain within `[0, 500000]`.
3. Every `TopupOrder` at `/orders/{orderId}` must have `userId == request.auth.uid`, positive `amountBdt` (`> 0 && <= 200000`), bounded optional billing fields (`billingEmail`, `billingPhone`, `billingAddress`), valid `paymentMethod`, and server timestamp `createdAt == request.time`.
4. Terminal State Locking: Once `TopupOrder.status == 'Completed'`, non-admin clients cannot mutate the order.
5. Every `WalletDeposit` at `/deposits/{depositId}` is immutable after creation (`allow update, delete: if isAdmin()`), must belong to `request.auth.uid`, accept any configured non-wallet payment method slug, start with `status == 'Pending'`, and `amountBdt` must be in `[1, 50000]`.
6. `RecentFeedItem` at `/recentFeed/{feedId}` contains no PII (no email, phone, or TrxID) and on create must match `userId == request.auth.uid` and `createdAt == request.time`.
7. All `allow list` queries on `/orders`, `/deposits`, `/tickets`, `/refundRequests`, and `/users` enforce strict `resource.data` ownership (`resource.data.userId == request.auth.uid`) or `isAdmin()`.
8. Every `RefundRequest` at `/refundRequests/{refundId}` must use deterministic ID `ref_{orderId}`, reference an existing non-cancelled order owned by `request.auth.uid` with matching `amountBdt` and `orderNumber`, start with `status == 'Pending'`, and can only transition once (`Pending` -> `Approved` | `Rejected`) by an admin.
9. Payment gateway API secrets stored at `/adminSecrets/{secretId}` are readable and writable exclusively by verified admins (`isAdmin()`). Public visitors receive only non-secret gateway flags and merchant display identifiers via RTDB `settings/paymentGateways`.
10. Every `UserCart` document at `/carts/{userId}` belongs strictly to `userId == request.auth.uid`, caps `items` at `<= 25` map entries, limits `couponCode` to `<= 32` characters, and enforces `updatedAt == request.time`.
11. `paymentTransactions/{txnId}` is server-written (`allow write: if false` for clients) and readable only by admins or the owning user (`resource.data.userId == request.auth.uid`). `paymentWebhooks/{webhookId}` denies all client reads and writes (`allow read, write: if false`) and serves strictly as a server-side idempotency ledger.
12. `TopupOrder` supports statuses `Pending`, `Paid`, `Processing`, `Completed`, `Failed`, `Cancelled`, plus optional server-verified `paymentTxnId`, `paidAmount`, `paidAt`. Client-originated order creation blocks `paymentMethod == 'moynapay'` and `status != 'Pending'` so only verified Cloudflare Functions (via Service Account) may create and confirm MoynaPay orders.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Identity Spoof on Order**: Authenticated user A creates `/orders/ord_1` with `userId: "user_B"`.
2. **Shadow Field Injection on User**: Authenticated user A creates `/users/uidA` with extra field `isAdmin: true`.
3. **Unauthenticated Write / Deposit Method Spoof**: Unauthenticated caller attempts to create `/orders/ord_2`, or user attempts to create `/deposits/dep_1` with `method: "wallet"` or `status: "Completed"`.
4. **Negative Wallet Balance**: User A attempts to update `/users/uidA` setting `walletBalance: -500`.
5. **Wallet Overflow**: User A attempts to set `walletBalance: 99999999`.
6. **Client Timestamp Forgery**: Order created with client-provided `createdAt` not equal to `request.time`.
7. **Immutable Field Mutation**: User updates `/orders/ord_1` changing `userId` or `createdAt`.
8. **Terminal State Overwrite**: User updates an order whose `status` is already `'Completed'`.
9. **Resource Poisoning via Doc ID**: User creates `/orders/invalid$id!with*badchars` or >128 chars.
10. **PII Leak via User Get**: User A attempts `get` on `/users/uidB`.
11. **Unscoped List Query**: User A runs `list` on `/orders` without a `where('userId', '==', uidA)` filter.
12. **Email Spoof Admin Escalation**: Request with `request.auth.token.email == 'gamerehan65@gmail.com'` and `email_verified: false` attempts admin read on `/orders`.
13. **Refund Amount/Status Tampering**: User creates `/refundRequests/ref_ord_1` with inflated `amountBdt` or `status: 'Approved'`, or non-admin tries to approve/re-approve a refund request.
14. **Gateway Secret Access by Non-Admin**: Non-admin authenticated user attempts `get` or `list` on `/adminSecrets/paymentGateways`.
15. **Cross-User Cart Access / Unbounded Cart**: User A attempts to read or write `/carts/uidB`, or submits `> 25` cart items.
