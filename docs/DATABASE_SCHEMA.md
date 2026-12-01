# SolarShare — Database Schema (Local SQLite)

> **Local storage:** Node.js built-in `node:sqlite` (`DatabaseSync`), single file at `backend/data/solarshare.sqlite` (override via `DATABASE_FILE`).
> **Hosted storage:** When `DATABASE_URL` is set, the same document-store interface uses a PostgreSQL `JSONB` table. Render supplies this variable from the managed Postgres database in `render.yaml`.
> **Access layer:** `backend/src/config/localDatabase.ts` implements the document store commands over SQLite for local development and PostgreSQL for hosted use.
> **Source of truth for fields:** `backend/src/models/*.ts`.

> ⚠️ The previous version of this document described the retired **ParkKaro** DynamoDB schema and no longer applies.

---

## Table of Contents

1. [Overview](#overview)
2. [users](#1-users)
3. [solar](#2-solar)
4. [subscriptions](#3-subscriptions)
5. [payments](#4-payments)
6. [payouts](#5-payouts)
7. [reviews](#6-reviews)
8. [favorites](#7-favorites)
9. [notifications](#8-notifications)
10. [conversations](#9-conversations)
11. [messages](#10-messages)
12. [disputes](#11-disputes)
13. [reports](#12-reports)
14. [Enumerations](#enumerations)
15. [Key Business Rules](#key-business-rules)

---

## Overview

Each collection is a SQLite table; documents are stored as JSON with a primary-key column derived from the model's key fields. Collections and primary keys (from `localDatabase.ts`):

| # | Collection | Primary Key | Entity |
|---|-----------|-------------|--------|
| 1 | `users` | `userId` | User account |
| 2 | `solar` | `listingId` | Solar energy-share listing |
| 3 | `subscriptions` | `subscriptionId` | Monthly kWh subscription |
| 4 | `payments` | `paymentId` | Period invoice/payment |
| 5 | `payouts` | `payoutId` | Provider payout |
| 6 | `reviews` | `reviewId` | Listing review |
| 7 | `favorites` | `userId` + `listingId` | Bookmark (composite key) |
| 8 | `notifications` | `userId` + `notificationId` | In-app notification |
| 9 | `conversations` | `conversationId` | 1:1 conversation |
| 10 | `messages` | `conversationId` + `messageId` | Chat message |
| 11 | `disputes` | `disputeId` | Subscription dispute |
| 12 | `reports` | `reportId` | Moderation report |

Index sort fields include `providerId-index`, `area-price-index`, `city-index`, `status-index`, `customerId-index`, `listingId-index`, `subscriptionId-index`, `participant1-index`, `participant2-index`, `email-index`, `role-index`, `reportedBy-index` (see `indexSortFields` in `localDatabase.ts`).

---

## 1. users

| Field | Type | Description |
|-------|------|-------------|
| userId | string (PK) | `user_<uuid>` |
| email | string | Unique, stored lowercase |
| name | string | 2–120 chars |
| phone | string? | ≤30 chars |
| role | enum | `CUSTOMER` / `PROVIDER` / `ADMIN` |
| profileImage | string? | URL or base64 data URL |
| status | enum | `ACTIVE` / `SUSPENDED` / `DELETED` |
| passwordHash | string? | `scrypt:<salt-hex>:<hash-hex>` — never exposed via API |
| createdAt / updatedAt | ISO 8601 | Timestamps |

---

## 2. solar

A provider's solar energy-share offering.

| Field | Type | Description |
|-------|------|-------------|
| listingId | string (PK) | `listing_<id12>` |
| providerId | string | Owner `userId` |
| title | string | 3–150 chars |
| description | string | 10–2000 chars |
| address / area / city | string | Location fields |
| latitude / longitude | number | Validated ranges; required for search visibility |
| systemType | enum | `ROOFTOP` / `GROUND_MOUNT` / `COMMUNITY` |
| capacityKw | number | >0, ≤10000 — drives the subscription capacity guard |
| pricePerKwh | number | ≥0, BDT per kWh |
| monthlyPrice | number? | Optional flat monthly price (overrides per-kWh base) |
| features | string[] | `batteryStorage, netMetering, evCharging, remoteMonitoring, installation, maintenance, gridExport` |
| photos | string[] | Image URLs |
| cancellationPolicy | enum | `FLEXIBLE` / `MODERATE` / `STRICT` (default `MODERATE`) |
| rating | number | Average review rating (1 decimal), default 0 |
| reviewCount | number | Total reviews, default 0 |
| status | enum | `ACTIVE` / `INACTIVE` / `SUSPENDED` / `DELETED` / `AVAILABLE` |
| createdAt / updatedAt | ISO 8601 | Timestamps |

---

## 3. subscriptions

A customer's recurring monthly purchase of energy from a listing.

| Field | Type | Description |
|-------|------|-------------|
| subscriptionId | string (PK) | `sub_<id12>` |
| listingId | string | Referenced listing |
| providerId | string | Denormalized from listing at creation |
| customerId | string | Subscriber `userId` |
| listingTitle / listingAddress | string? | Denormalized display fields |
| monthlyKwh | number | Energy share per month (>0) |
| baseAmount | number | `monthlyPrice ?? monthlyKwh × pricePerKwh` |
| platformFee | number | `baseAmount × commission%` (default 10%) |
| tax | number | `baseAmount × tax%` (default 0%) |
| totalAmount | number | `base + fee + tax` — what the customer pays |
| providerEarnings | number | `baseAmount − platformFee` |
| currentPeriod | string | `YYYY-MM` of current billing period |
| startDate | ISO 8601 | Subscription start |
| nextBillingDate | ISO 8601 | Next invoice generation date |
| subscriptionStatus | enum | `PENDING` / `ACTIVE` / `PAST_DUE` / `CANCELLED` / `DISPUTED` |
| paymentStatus | enum | `PENDING` / `PROCESSING` / `PAID` / `FAILED` / `REFUNDED` |
| cancellationReason / cancelledBy / cancelledAt | string? | Set on cancellation |
| createdAt / updatedAt | ISO 8601 | Timestamps |

**Valid status transitions** (`VALID_SUBSCRIPTION_TRANSITIONS`):
`PENDING → ACTIVE|CANCELLED` · `ACTIVE → PAST_DUE|CANCELLED|DISPUTED` · `PAST_DUE → ACTIVE|CANCELLED|DISPUTED` · `DISPUTED → ACTIVE|CANCELLED` · `CANCELLED → ∅` (terminal)

---

## 4. payments

One invoice per subscription per billing period.

| Field | Type | Description |
|-------|------|-------------|
| paymentId | string (PK) | `pay_<id12>` |
| subscriptionId | string | Parent subscription |
| userId | string | Payer (customer) |
| amount | number | Server-authoritative = `subscription.totalAmount` |
| currency | string | `BDT` |
| period | string | `YYYY-MM` billing period covered |
| status | enum | `PENDING` / `PROCESSING` / `PAID` / `FAILED` / `REFUNDED` |
| provider | enum | `MOCK` / `RAZORPAY` / `STRIPE` |
| providerRef | string? | Provider transaction reference |
| createdAt / updatedAt | ISO 8601 | Timestamps |

**Valid transitions** (`VALID_PAYMENT_TRANSITIONS`):
`PENDING → PROCESSING|PAID|FAILED` · `PROCESSING → PAID|FAILED` · `PAID → REFUNDED` · `FAILED → PENDING|PROCESSING` · `REFUNDED → ∅`

---

## 5. payouts

Monthly provider earnings payout.

| Field | Type | Description |
|-------|------|-------------|
| payoutId | string (PK) | `payout_<id12>` |
| providerId | string | Recipient provider |
| amount | number | Σ `providerEarnings` of eligible subscriptions, 2 decimals |
| currency | string | `BDT` |
| status | enum | `PENDING` / `PROCESSING` / `COMPLETED` / `FAILED` (only `COMPLETED` produced by mock flow) |
| period | string | `YYYY-MM` |
| subscriptionIds | string[] | Subscriptions included (prevents double-payout) |
| createdAt / updatedAt | ISO 8601 | Timestamps |

---

## 6. reviews

| Field | Type | Description |
|-------|------|-------------|
| reviewId | string (PK) | `review_<id12>` |
| listingId | string | Reviewed listing (must match subscription's) |
| subscriptionId | string | Unique per subscription (no duplicates) |
| userId | string | Reviewer (must be the subscribing customer) |
| rating | number | Integer 1–5 |
| comment | string | 1–1000 chars |
| createdAt | ISO 8601 | Timestamp |

On creation, `solar.rating`/`solar.reviewCount` are recomputed as the 1-decimal average.

---

## 7. favorites

Composite key `(userId, listingId)` — one row per bookmark.

| Field | Type | Description |
|-------|------|-------------|
| userId | string (PK) | Owner |
| listingId | string (PK) | Favorited listing |
| createdAt | ISO 8601 | Timestamp |

---

## 8. notifications

Composite key `(userId, notificationId)`; `notificationId` = `{timestamp}#{uuid}` for chronological ordering.

| Field | Type | Description |
|-------|------|-------------|
| userId | string (PK) | Recipient |
| notificationId | string (SK) | Time-ordered ID |
| type | enum | `SUBSCRIPTION_CREATED`, `SUBSCRIPTION_CANCELLED`, `SUBSCRIPTION_RENEWED`, `PAYMENT_UPDATE`, `NEW_PROVIDER_SUBSCRIPTION`, `REVIEW_REMINDER`, `REVIEW_RECEIVED`, `DISPUTE_UPDATE`, `PAYOUT_UPDATE`, `NEW_MESSAGE`, `SYSTEM` |
| title / message | string | Display text |
| data | object? | Related IDs (subscriptionId, paymentId, …) |
| read | boolean | Read flag |
| createdAt | ISO 8601 | Timestamp |

---

## 9. conversations

| Field | Type | Description |
|-------|------|-------------|
| conversationId | string (PK) | `conv_<id12>` |
| participants | string[] | Exactly 2 userIds |
| participant1 / participant2 | string | Denormalized for participant indexes |
| listingId / subscriptionId | string? | Optional context links |
| lastMessageAt | ISO 8601 | For sorting |
| lastMessagePreview | string | ≤80 chars + ellipsis |
| hiddenBy | string[]? | Users who deleted the thread (per-user hide) |
| createdAt | ISO 8601 | Timestamp |

---

## 10. messages

Composite key `(conversationId, messageId)`; `messageId` = `{timestamp}#{uuid}`.

| Field | Type | Description |
|-------|------|-------------|
| conversationId | string (PK) | Parent conversation |
| messageId | string (SK) | Time-ordered ID |
| senderId | string | Author (must be participant) |
| content | string | 1–2000 chars |
| createdAt | ISO 8601 | Timestamp |

---

## 11. disputes

| Field | Type | Description |
|-------|------|-------------|
| disputeId | string (PK) | `dispute_<id12>` |
| subscriptionId | string | Disputed subscription |
| reportedBy | string | Filing user (customer or provider) |
| reason | string | ≤100 chars |
| description | string | ≤2000 chars |
| evidence | string[] | URLs (optional) |
| status | enum | `OPEN` / `UNDER_REVIEW` / `RESOLVED` / `DISMISSED` |
| resolution | string? | ≤2000 chars, set by admin |
| resolvedBy | string? | Admin userId |
| createdAt / updatedAt | ISO 8601 | Timestamps |

At most one `OPEN`/`UNDER_REVIEW` dispute per subscription. `RESOLVED`/`DISMISSED` are ADMIN-only.

---

## 12. reports

| Field | Type | Description |
|-------|------|-------------|
| reportId | string (PK) | `report_<id12>` |
| reportedBy | string | Reporter userId |
| targetType | enum | `LISTING` / `USER` / `SUBSCRIPTION` / `MESSAGE` |
| targetId | string | ID of reported entity |
| reason | string | ≤100 chars |
| description | string | ≤2000 chars |
| status | enum | `PENDING` / `REVIEWED` / `ACTIONED` / `DISMISSED` |
| reviewedBy | string? | Admin userId |
| createdAt / updatedAt | ISO 8601 | Timestamps |

---

## Enumerations

| Enum | Values |
|------|--------|
| UserRole | `CUSTOMER`, `PROVIDER`, `ADMIN` |
| UserStatus | `ACTIVE`, `SUSPENDED`, `DELETED` |
| SystemType | `ROOFTOP`, `GROUND_MOUNT`, `COMMUNITY` |
| SolarFeature | `batteryStorage`, `netMetering`, `evCharging`, `remoteMonitoring`, `installation`, `maintenance`, `gridExport` |
| CancellationPolicy | `FLEXIBLE`, `MODERATE`, `STRICT` |
| ListingStatus | `ACTIVE`, `INACTIVE`, `SUSPENDED`, `DELETED`, `AVAILABLE` |
| SubscriptionStatus | `PENDING`, `ACTIVE`, `PAST_DUE`, `CANCELLED`, `DISPUTED` |
| PaymentStatus | `PENDING`, `PROCESSING`, `PAID`, `FAILED`, `REFUNDED` |
| PaymentProvider | `MOCK`, `RAZORPAY`, `STRIPE` |
| PayoutStatus | `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED` |
| DisputeStatus | `OPEN`, `UNDER_REVIEW`, `RESOLVED`, `DISMISSED` |
| ReportTargetType | `LISTING`, `USER`, `SUBSCRIPTION`, `MESSAGE` |
| ReportStatus | `PENDING`, `REVIEWED`, `ACTIONED`, `DISMISSED` |
| NotificationType | `SUBSCRIPTION_CREATED`, `SUBSCRIPTION_CANCELLED`, `SUBSCRIPTION_RENEWED`, `PAYMENT_UPDATE`, `NEW_PROVIDER_SUBSCRIPTION`, `REVIEW_REMINDER`, `REVIEW_RECEIVED`, `DISPUTE_UPDATE`, `PAYOUT_UPDATE`, `NEW_MESSAGE`, `SYSTEM` |

---

## Key Business Rules

1. **Capacity guard** — Σ non-cancelled `monthlyKwh` per listing ≤ `capacityKw × 120` kWh/month (`ESTIMATED_MONTHLY_KWH_PER_KW` in `subscriptionService.ts`).
2. **No duplicate subscriptions** — one non-cancelled subscription per (customer, listing).
3. **Server-authoritative amounts** — payment amounts always come from `subscription.totalAmount`; client input ignored.
4. **Idempotent billing** — one payment per (subscription, `YYYY-MM` period); re-runs skip existing invoices.
5. **Payout eligibility** — non-cancelled subscriptions with a `PAID` period payment not already in a non-FAILED payout.
6. **One review per subscription**, only by the subscribing customer, only after the subscription leaves `PENDING`.
7. **Soft deletes** — listings use `status = DELETED`; rows are retained.
8. **Per-user conversation hide** — `hiddenBy` array; a new message clears the hide for both participants.
9. **Currency** — all monetary values are BDT (৳); amounts rounded to 2 decimals.
