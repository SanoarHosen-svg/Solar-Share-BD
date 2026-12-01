# SolarShare Backend

> **Community Solar Marketplace** — Express.js and TypeScript backend with a persistent local SQLite document store.

## Architecture

```
Handler (HTTP) → Service (Business Logic) → Repository (Data Access) → SQLite
```

### Key Design Decisions

- **Source of Truth:** Backend owns all data — users, solar listings, subscriptions, payments, payouts, reviews, favorites, notifications, conversations, messages, disputes, and reports.
- **Auth:** Email + password signup/login; passwords hashed with scrypt; sessions via signed JWT bearer tokens (`Authorization: Bearer <token>`).
- **Pricing:** Server-side only — client-supplied amounts are ignored; platform fee and tax computed from subscription records.
- **Payments:** Isolated behind the `IPaymentProvider` interface — deterministic mock for local/demo use; Razorpay/Stripe slots exist but currently fall back to the mock.
- **Billing:** Monthly invoices generated per billing period; `POST /subscriptions/process-billing` (ADMIN) runs the billing cycle manually.
- **Capacity guard:** Aggregate subscribed kWh per listing is capped at `capacityKw × 120 kWh/month`.

## Setup

### Prerequisites

- Node.js 22.13+ (includes the built-in SQLite module)
- npm 9+

### Install

```bash
cd backend
npm install
```

### Environment

Copy `.env.example` to `.env` to change the port, SQLite file path, commission/tax rates, or JWT settings. No cloud credentials or database server are needed.

### Run Locally

```bash
npm run dev
```

Server reads `PORT` (default `3001`) and binds to `0.0.0.0`. Without `DATABASE_URL`, it creates or reuses a local SQLite database at `backend/data/solarshare.sqlite`; with `DATABASE_URL`, it uses PostgreSQL. There is no seed data — create customer/provider accounts via `POST /auth/signup`. Admin signup requires `ADMIN_BOOTSTRAP_KEY` in the `x-admin-bootstrap-key` header; remove the key after creating the first admin.

### Build

```bash
npm run build
```

### Test

```bash
npm test
```

### Lint / Type-check

```bash
npm run lint
```

## API Surface

| Mount | Domain |
|-------|--------|
| `/auth` | Signup, login, logout, profile, change password |
| `/solar` | Listing CRUD, status, search |
| `/subscriptions` | Subscription lifecycle + `/process-billing` (admin) |
| `/reviews` | Listing reviews |
| `/favorites` | Customer favorites |
| `/payments` | Payment create/process/refund, listing |
| `/provider` | Payout request/list (`/provider/payouts`) |
| `/provider/dashboard`, `/customer/dashboard` | Role dashboards |
| `/notifications` | Notification list, unread count, mark read |
| `/conversations` | 1:1 messaging |
| `/disputes` | Dispute lifecycle |
| `/reports` | User reports (moderation) |
| `/admin` | Admin dashboard, users, listings, subscriptions |
| `/health` | Liveness probe |

> See [docs/API_CONTRACT.md](../docs/API_CONTRACT.md) for the full endpoint reference and [docs/SRS.md](../docs/SRS.md) for the requirements baseline and known gaps.

## Database

See [docs/LOCAL_DATABASE.md](../docs/LOCAL_DATABASE.md) for SQLite persistence details. Domain models live in `src/models/`; collection names use the `solarshare-` prefix.

## Project Structure

```
backend/
├── src/
│   ├── app.ts                    # Express entry point
│   ├── config/                   # env.ts, localDatabase.ts (SQLite document store)
│   ├── handlers/                 # Route handlers by domain
│   │   ├── auth/                 # Signup, login, profile, password
│   │   ├── solar/                # Listing CRUD + search
│   │   ├── subscription/         # Subscriptions + billing run
│   │   ├── payment/              # Payments
│   │   ├── payout/               # Provider payouts
│   │   ├── review/               # Reviews
│   │   ├── favorite/             # Favorites
│   │   ├── notification/         # Notifications
│   │   ├── message/              # Conversations & messages
│   │   ├── dispute/              # Disputes
│   │   ├── report/               # Reports
│   │   ├── dashboard/            # Provider & customer dashboards
│   │   └── admin/                # Admin APIs
│   ├── services/                 # Business logic (solar, subscriptions, messaging, ...)
│   │   └── payment/              # IPaymentProvider, mock provider, factory
│   ├── repositories/             # Local document-store data access
│   ├── models/                   # TypeScript domain models
│   ├── middleware/               # Auth (JWT), role guards, validation, errors
│   ├── validators/               # Zod request schemas
│   └── utils/                    # Response, errors, dates, geo, JWT, password, pricing
├── tests/                        # Jest tests
├── scripts/                      # Utility scripts (e.g. geocode-listings.mjs)
├── package.json
├── tsconfig.json
└── .env.example
```

## Local Service Replacements

| Former AWS service | Local replacement |
|---------------------|--------------------|
| DynamoDB | Embedded SQLite document store (`node:sqlite`) |
| Cognito | Email/password auth + signed JWT bearer tokens |
| S3 | Listing photos / evidence remain regular image URLs |
| Bedrock / AI endpoints | Not implemented — no assistant features in the local runtime |
| Payment PSP | `MockPaymentProvider` behind `IPaymentProvider` |

## Environment Variables

| Variable | Description |
|----------|-------------|
| `PORT` | Server port (default: 3001) |
| `DATABASE_URL` | When set, use managed PostgreSQL; when unset, local SQLite is used |
| `DATABASE_FILE` | SQLite file name or path under `backend/data` (default: `solarshare.sqlite`) |
| `FRONTEND_URL` | Frontend origin used for CORS |
| `ADMIN_BOOTSTRAP_KEY` | Required in the `x-admin-bootstrap-key` header to create the first admin; remove after bootstrap |
| `PLATFORM_COMMISSION_PERCENT` | Platform fee % on subscriptions (default: 10) |
| `TAX_PERCENT` | Tax % on subscription base amount (default: 0) |
| `PAYMENT_PROVIDER` | Payment provider (default: `MOCK`; RAZORPAY/STRIPE fall back to mock) |
| `JWT_SECRET` | JWT signing secret — required in production; an ephemeral key is generated for local dev when unset |
| `JWT_EXPIRES_IN` | Token lifetime in seconds (default: 604800 = 7 days) |
| `NODE_ENV` | Environment (`development` / `production`) |
