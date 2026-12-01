# SolarShare — API Contract

> REST API for the SolarShare community solar marketplace.
> Base URL (local): `http://localhost:3001` — all paths below are relative to it.
> Source of truth: `backend/src/handlers/*/routes.ts` and `backend/src/validators/`.

## Table of Contents

1. [Conventions](#conventions)
2. [Authentication](#authentication)
3. [Auth & Profile](#auth--profile)
4. [Solar Listings & Search](#solar-listings--search)
5. [Subscriptions & Billing](#subscriptions--billing)
6. [Payments](#payments)
7. [Provider Payouts](#provider-payouts)
8. [Reviews](#reviews)
9. [Favorites](#favorites)
10. [Messaging](#messaging)
11. [Notifications](#notifications)
12. [Disputes](#disputes)
13. [Reports](#reports)
14. [Dashboards](#dashboards)
15. [Admin](#admin)
16. [Error Codes](#error-codes)

---

## Conventions

### Request format

- `Content-Type: application/json` for bodies.
- Authenticated requests send `Authorization: Bearer <JWT>`.
- Query parameters are validated by Zod; invalid input → `400 VALIDATION_ERROR` with per-field `details`.

### Success response

```json
{ "success": true, "data": { ... } }
```

### Paginated response

```json
{
  "success": true,
  "data": {
    "items": [ ... ],
    "pagination": { "count": 20, "total": 20, "nextToken": null, "limit": 20 }
  }
}
```

> Note: `nextToken` is currently always `null` — cursor pagination is not yet implemented.

### Error response

```json
{
  "success": false,
  "error": { "code": "VALIDATION_ERROR", "message": "Validation failed", "details": { "email": ["A valid email is required"] } }
}
```

### Roles

`CUSTOMER` | `PROVIDER` | `ADMIN` — assigned at signup. Admin signup additionally requires the `x-admin-bootstrap-key` header to match `ADMIN_BOOTSTRAP_KEY`; remove that secret after bootstrapping the first admin.

### Common status codes

`200` OK · `201` Created · `400` Validation error · `401` Unauthenticated · `403` Forbidden · `404` Not found · `409` Conflict · `500` Internal error · `503` database unavailable (retry)

---

## Authentication

### POST /auth/signup

Register a new account. Returns the user (without `passwordHash`) and a JWT.

**Body**

| Field | Type | Rules |
|-------|------|-------|
| name | string | 2–120 chars, required |
| email | string | valid email, required |
| password | string | 8–128 chars, required |
| role | enum | `CUSTOMER` (default) / `PROVIDER` / `ADMIN` |
| phone | string | ≤30 chars, optional |

**Response `201`**

```json
{ "success": true, "data": { "user": { "userId": "user_...", "email": "...", "name": "...", "role": "CUSTOMER", "status": "ACTIVE", "createdAt": "...", "updatedAt": "..." }, "token": "<jwt>" } }
```

**Errors:** `409 EMAIL_TAKEN`, `400 VALIDATION_ERROR`

### POST /auth/login

**Body:** `{ "email": string, "password": string }`

**Response `200`:** `{ "user": {...}, "token": "<jwt>" }`

**Errors:** `401 UNAUTHORIZED` (bad credentials or non-ACTIVE account)

### POST /auth/logout

Stateless — returns `{ "message": "Logged out" }`. Tokens are not revoked server-side.

### GET /auth/me  *(auth)*

Returns the current user profile (password hash stripped).

### PATCH /auth/me  *(auth)*

Update own profile. **Body:** `{ "name"?, "phone"?, "profileImage"? }` — `profileImage` accepts an https URL or base64 data URL (≤ ~600 KB).

### POST /auth/change-password  *(auth)*

**Body:** `{ "currentPassword": string, "newPassword": string (8–128) }` → `{ "message": "Password updated" }`

**Errors:** `401` if current password is wrong.

---

## Solar Listings & Search

### POST /solar  *(PROVIDER, ADMIN)*

Create a listing. `providerId` is always taken from the auth token.

**Body**

| Field | Type | Rules |
|-------|------|-------|
| title | string | 3–150, required |
| description | string | 10–2000, required |
| address | string | 5–300, required |
| area | string | 2–100, required |
| city | string | 2–100, required |
| latitude | number | −90..90, required |
| longitude | number | −180..180, required |
| systemType | enum | `ROOFTOP` / `GROUND_MOUNT` / `COMMUNITY`, required |
| capacityKw | number | >0 and ≤10000, required |
| pricePerKwh | number | ≥0, required |
| monthlyPrice | number | ≥0, optional (flat monthly price overrides per-kWh base) |
| features | string[] | subset of `batteryStorage, netMetering, evCharging, remoteMonitoring, installation, maintenance, gridExport` (default `[]`) |
| photos | string[] | URLs (default `[]`) |
| cancellationPolicy | enum | `FLEXIBLE` / `MODERATE` (default) / `STRICT` |

**Response `201`:** the created listing (`status: "ACTIVE"`, `rating: 0`, `reviewCount: 0`).

### GET /solar  *(public / optional auth)*

Search listings. Query params (all optional):

| Param | Type | Notes |
|-------|------|-------|
| area | string | case-insensitive substring match |
| city | string | case-insensitive exact match |
| lat, lng | number | triggers geo filter + `distance` (km) on items |
| radius | number | km, default 5 |
| minPrice, maxPrice | number | filter on `pricePerKwh` |
| systemType | enum | `ROOFTOP` / `GROUND_MOUNT` / `COMMUNITY` |
| minCapacityKw, maxCapacityKw | number | kW range |
| features | string | comma-separated; **all** must be present |
| rating | number | minimum rating 0–5 |
| sortBy | enum | `price` (asc) / `rating` (desc) / `distance` (asc, needs lat+lng) |
| limit | int | 1–100, default 20 |
| nextToken | string | accepted but pagination not yet implemented |
| providerId | string | restrict to a provider's listings |

Only listings with status `ACTIVE`/`AVAILABLE` and valid coordinates are returned. **Response `200`:** paginated `{ items, pagination }` where each item includes `distance` when geo params are supplied.

### GET /solar/:id  *(public / optional auth)*

Single listing. `404` if missing or `DELETED`.

### PUT /solar/:id  *(owner PROVIDER or ADMIN)*

Update any listing field (same schema as create, all optional). **Response `200`:** updated listing. `403` if not owner/admin.

### DELETE /solar/:id  *(owner PROVIDER or ADMIN)*

Soft-delete (status → `DELETED`). **Response `200`:** `{ "message": "Listing deleted successfully" }`.

### PATCH /solar/:id/status  *(owner PROVIDER or ADMIN)*

**Body:** `{ "status": "ACTIVE" | "INACTIVE" | "SUSPENDED" | "AVAILABLE" }`

Only ADMIN may set `SUSPENDED`; `DELETED` is rejected (use DELETE). **Response `200`:** updated listing.

---

## Subscriptions & Billing

A subscription is a customer's recurring monthly purchase of `monthlyKwh` from a listing.

**Pricing (server-computed):**
`baseAmount = monthlyPrice ?? monthlyKwh × pricePerKwh` · `platformFee = base × commission%` (default 10%) · `tax = base × tax%` (default 0%) · `totalAmount = base + fee + tax` · `providerEarnings = base − fee` — all in **BDT**, rounded to 2 decimals.

**Capacity guard:** Σ `monthlyKwh` of non-cancelled subscriptions + new request must be ≤ `capacityKw × 120` kWh/month, else `409`.

### POST /subscriptions  *(CUSTOMER, ADMIN)*

**Body**

| Field | Type | Rules |
|-------|------|-------|
| listingId | string | required; listing must be `ACTIVE` |
| monthlyKwh | number | >0, required |
| startDate | string | `YYYY-MM-DD`, optional (default today) |

Creates subscription (`PENDING`) **and** the first period invoice. **Response `201`:** subscription object.

**Errors:** `404` listing not found/deleted · `400` listing inactive or bad kWh · `409` duplicate active subscription or capacity exceeded.

### GET /subscriptions  *(auth)*

List own subscriptions (CUSTOMER → own; PROVIDER → subscriptions on own listings). Query: `status` (optional), `limit` (default 20). **Response `200`:** paginated.

### GET /subscriptions/:id  *(auth)*

Subscription detail. Allowed for the customer, the provider, or ADMIN. `403` otherwise.

### POST /subscriptions/:id/cancel  *(auth)*

Cancel a non-cancelled subscription (customer, provider, or ADMIN). **Body:** `{ "reason"?: string (≤500) }`.

If the current-period payment is `PAID`, a refund is attempted (best-effort — failure does not block cancellation).

**Response `200`:**

```json
{ "subscriptionId": "...", "subscriptionStatus": "CANCELLED", "paymentStatus": "REFUNDED", "cancellationReason": "...", "cancelledBy": "user_...", "cancelledAt": "...", "refundAmount": 123.45 }
```

### POST /subscriptions/process-billing  *(ADMIN)*

Run the monthly billing cycle. **Body:** `{ "asOf"?: "YYYY-MM-DD" }`.

For every subscription whose `nextBillingDate` has arrived: creates the period invoice (idempotent — skips periods that already have a payment), advances `currentPeriod`/`nextBillingDate`, sets status `PAST_DUE`, and notifies both parties.

**Response `200`:** `{ "processed": <n>, "subscriptionIds": [...] }`

---

## Payments

All amounts server-authoritative; currency `BDT`. Payment statuses: `PENDING → PROCESSING → PAID | FAILED`, `PAID → REFUNDED`, `FAILED → PENDING|PROCESSING` (retry). Successful payment activates `PENDING` subscriptions and revives `PAST_DUE` ones; failure marks the subscription `PAST_DUE`.

### POST /payments  &  POST /payments/create  *(auth)*

Create (or return existing) payment for a subscription period.

**Body**

| Field | Type | Rules |
|-------|------|-------|
| subscriptionId | string | required |
| period | string | `YYYY-MM`, optional (default current period) |
| amount | number | **ignored** — server uses `subscription.totalAmount` |
| currency | string | optional, default `BDT` |

Customer or ADMIN only. Idempotent per (subscription, period). **Response `201`:** payment object.

### GET /payments/subscription/:subscriptionId  *(auth)*

All payments for a subscription, newest first. Customer, provider, or ADMIN.

### GET /payments/:id  *(auth)*

Single payment. Payer, subscription provider, or ADMIN.

### POST /payments/:id/process  &  POST /payments/:id/confirm  *(auth)*

Finalize a payment through the provider.

**Body:** `{ "providerRef"?, "force_failure"?, "failure_reason"? }` — `force_failure=true` simulates a decline (mock provider).

**Response `200`:** updated payment (`PAID` or `FAILED`).

### Refunds

No dedicated refund route — refunds are issued internally on subscription cancellation, or via the provider interface.

---

## Provider Payouts

### POST /provider/payouts  *(PROVIDER, ADMIN)*

Generate a payout for a period from paid subscription earnings.

**Body:** `{ "period"?: "YYYY-MM" (default current month), "subscriptionIds"?: string[] }`

Eligibility: non-cancelled subscriptions with a `PAID` payment for the period, not already included in a non-FAILED payout. Amount = Σ `providerEarnings`, rounded to 2 decimals. Payout is created with status `COMPLETED` (mock settlement).

**Response `201`:** payout object. `400` if no eligible earnings.

### GET /provider/payouts  *(PROVIDER)*

Own payouts, newest first (`limit` ≤ 50). **Response `200`:** paginated.

---

## Reviews

One review per subscription; only the subscribing customer; subscription must not be `PENDING`.

### POST /reviews  *(auth)*

**Body:** `{ "listingId": string, "subscriptionId": string, "rating": int 1–5, "comment": string 1–1000 }`

**Response `201`:** review. Side effects: listing `rating`/`reviewCount` recomputed (1-decimal average); provider notified.

**Errors:** `400` listing mismatch / PENDING subscription · `403` not the subscriber · `409` already reviewed.

### GET /reviews/listing/:listingId  *(public)*

Paginated reviews for a listing (query: `limit` ≤ 50).

### GET /reviews/me  *(auth)*

Own reviews → `{ items: [...] }`.

### GET /reviews/:id  *(public)*

Single review.

---

## Favorites

### POST /favorites/:listingId  *(auth)*

Add favorite. `201` → `{ "listingId": "...", "message": "Added to favorites" }`. `404` listing missing · `409` duplicate.

### DELETE /favorites/:listingId  *(auth)*

Remove favorite → `{ "message": "Removed from favorites" }`. `404` if not favorited.

### GET /favorites  *(auth)*

Own favorites enriched with listing summary → `{ items: [...] }`.

### GET /favorites/:listingId/check  *(auth)*

→ `{ "listingId": "...", "isFavorite": true|false }`

---

## Messaging

1:1 conversations between users; optional `listingId`/`subscriptionId` context.

### POST /conversations  *(auth)*

Get-or-create (idempotent) a conversation.

**Body:** `{ "otherUserId": string, "listingId"?, "subscriptionId"? }`

`400` self-conversation. **Response `201`:** conversation.

### GET /conversations  *(auth)*

Own visible conversations → `{ items: [...] }`, each enriched with `otherUser` profile and `listingTitle`. Threads hidden via DELETE are excluded.

### GET /conversations/:id  *(auth)*

Conversation detail — participants only (`403` otherwise).

### GET /conversations/:id/messages  *(auth)*

Message history, newest page up to `limit` (default 100) → `{ items: [...] }`.

### POST /conversations/:id/messages  *(auth)*

**Body:** `{ "content": string, 1–2000 chars }` → `201` message. Updates the conversation preview, re-opens the thread for both parties if hidden, and notifies the recipient (`NEW_MESSAGE`).

### DELETE /conversations/:id  *(auth)*

Hide conversation for the current user only → `{ "deleted": true }`. The other participant still sees it.

---

## Notifications

Types: `SUBSCRIPTION_CREATED`, `SUBSCRIPTION_CANCELLED`, `SUBSCRIPTION_RENEWED`, `PAYMENT_UPDATE`, `NEW_PROVIDER_SUBSCRIPTION`, `REVIEW_REMINDER`, `REVIEW_RECEIVED`, `DISPUTE_UPDATE`, `PAYOUT_UPDATE`, `NEW_MESSAGE`, `SYSTEM`.

### GET /notifications  *(auth)*

Own notifications, newest first. Query: `limit` (default 50) → `{ items, pagination }`.

### GET /notifications/unread-count  *(auth)*

→ `{ "unreadCount": <n> }`

### PATCH /notifications/:id/read  or  POST /notifications/:id/read  *(auth)*

Mark one as read → `{ "message": "..." }`. `404` if not owned.

### PATCH /notifications/read-all  *(auth)*

Mark all as read → `{ "message": "..." }`

---

## Disputes

Subscription disputes raised by the customer or provider; resolved/dismissed by ADMIN only.

Status machine: `OPEN → UNDER_REVIEW → RESOLVED | DISMISSED` (terminal).

### POST /disputes  *(auth)*

**Body:** `{ "subscriptionId": string, "reason": string ≤100, "description": string ≤2000, "evidence"?: string[] (URLs) }`

`400` cancelled subscription or duplicate open dispute · `403` not a subscription party. **Response `201`:** dispute (`status: "OPEN"`). Other party notified.

### GET /disputes  *(auth)*

Disputes filed by the current user → `{ items: [...] }`.

### GET /disputes/:id  *(auth)*

Reporter, subscription party, or ADMIN → dispute.

### PATCH /disputes/:id  *(auth)*

**Body:** `{ "status": "OPEN"|"UNDER_REVIEW"|"RESOLVED"|"DISMISSED", "resolution"?: string ≤2000 }`

Valid transitions only; `RESOLVED`/`DISMISSED` require ADMIN. Reporter notified on update.

---

## Reports

User reports for moderation (`LISTING` / `USER` / `SUBSCRIPTION` / `MESSAGE` targets).

### POST /reports  *(auth)*

**Body:** `{ "targetType": enum, "targetId": string, "reason": string ≤100, "description": string ≤2000 }` → `201` report (`status: "PENDING"`).

### GET /reports  *(auth)*

Reports visible to the current user → `{ items: [...] }`.

### GET /reports/me  *(auth)*

Own submitted reports → `{ items: [...] }`.

### GET /reports/all  *(auth — ADMIN)*

All reports; optional `?status=PENDING|REVIEWED|ACTIONED|DISMISSED`.

### GET /reports/:id  *(auth)*

Reporter or ADMIN.

### PATCH /reports/:id/status  *(auth — ADMIN)*

**Body:** `{ "status": "PENDING"|"REVIEWED"|"ACTIONED"|"DISMISSED" }` → updated report.

---

## Dashboards

### GET /provider/dashboard  *(PROVIDER)*

Aggregated provider metrics:

```json
{ "totalListings": n, "activeListings": n, "totalSubscriptions": n, "activeSubscriptions": n,
  "pastDueSubscriptions": n, "cancelledSubscriptions": n, "totalEarnings": n,
  "pendingEarnings": n, "averageRating": n,
  "recentSubscriptions": [...], "recentNotifications": [...] }
```

### GET /provider/listings-summary  *(PROVIDER)*

`{ items: [{ listingId, title, status, capacityKw, pricePerKwh, subscriptionCount, earnings, rating, reviewCount }] }`

### GET /provider/earnings  *(PROVIDER)*

Query `period`: `7d|30d|90d|12m|today|week|month|all` (default `30d`).

```json
{ "period": "30d", "grossRevenue": n, "platformFees": n, "netEarnings": n,
  "totalSubscriptions": n, "activeSubscriptions": n, "averageSubscriptionValue": n,
  "breakdown": [{ "date": "...", "subscriptions": n, "gross": n, "fees": n, "net": n }] }
```

### GET /customer/dashboard  *(CUSTOMER)*

```json
{ "activeSubscriptions": [...], "pastDueSubscriptions": [...], "upcomingBilling": [...],
  "totalSubscriptions": n, "cancelledSubscriptions": n, "favoriteCount": n,
  "unreadNotifications": n, "recentSubscriptions": [...], "recentNotifications": [...] }
```

---

## Admin

All admin endpoints require the `ADMIN` role (enforced in handlers via `assertAdmin`).

### GET /admin/dashboard  &  GET /admin/analytics

Platform-wide analytics (users by role, listings, subscriptions, revenue aggregates).

### GET /admin/activity

Recent platform activity feed.

### Users

| Method & Path | Description |
|---------------|-------------|
| `GET /admin/users` | List users. Query: `role`, `status`, `limit` (≤200, default 50) → `{ items }` |
| `GET /admin/users/:id` | User detail |
| `PATCH /admin/users/:id/status` | Body `{ "status": "ACTIVE"|"SUSPENDED"|"DELETED" }` → updated user |

### Listings

| Method & Path | Description |
|---------------|-------------|
| `GET /admin/listings` | List listings. Query: `status`, `area`, `limit` → `{ items }` |
| `GET /admin/listings/:id` | Listing detail |
| `PATCH /admin/listings/:id/status` | Body `{ "status": "ACTIVE"|"INACTIVE"|"SUSPENDED"|"DELETED" }` → updated listing |

### Subscriptions

| Method & Path | Description |
|---------------|-------------|
| `GET /admin/subscriptions` | List subscriptions. Query: `status`, `customerId`, `providerId`, `listingId`, `limit` → `{ items }` |

---

## Health

### GET /health

Liveness probe → `{ "status": "ok" }`-style response (no auth).

---

## Error Codes

| HTTP | Code | Meaning |
|------|------|---------|
| 400 | `VALIDATION_ERROR` | Zod/input validation failed (`details` has per-field messages) |
| 400 | — | Domain validation (e.g., inactive listing, invalid transition) |
| 401 | `UNAUTHORIZED` | Missing/invalid/expired JWT or bad credentials |
| 403 | `FORBIDDEN` | Authenticated but wrong role/owner |
| 404 | `*_NOT_FOUND` | Resource missing or soft-deleted |
| 409 | `CONFLICT` / `EMAIL_TAKEN` / `CAPACITY_CONFLICT` | Duplicate or capacity/state conflict |
| 500 | `INTERNAL_ERROR` | Unexpected server error (no stack leaked) |
| 503 | `LOCAL_DATABASE_BUSY` / `DATABASE_UNAVAILABLE` | Local SQLite is locked or the configured database is unavailable — retry shortly |
