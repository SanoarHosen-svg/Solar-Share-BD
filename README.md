# SolarShare BD

**Community solar energy marketplace** — a full-stack platform that connects solar energy providers with customers who subscribe to monthly energy shares, with automated billing, payments, and provider payouts.

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Express](https://img.shields.io/badge/Express.js-4.x-000000?logo=express&logoColor=white)](https://expressjs.com)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522.13-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-supported-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)

**Development Team**: Sanoar Hosen · Ahammad Ullah

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Environment Variables](#environment-variables)
  - [Installation & Running Locally](#installation--running-locally)
  - [Creating Accounts](#creating-accounts)
- [Testing](#testing)
- [Architecture](#architecture)
- [Deployment](#deployment)
- [Runbooks](#runbooks)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [Documentation](#documentation)

## Overview

SolarShare BD is a community solar marketplace that enables solar energy providers to list their installations and capacity, and customers to subscribe to monthly energy shares. The platform handles the full lifecycle — discovery, subscription, billing, payments, and provider payouts — across three user roles:

| Role | Capabilities |
|------|-------------|
| **Customer** | Browse and search listings, subscribe to energy shares, manage favorites, messages, notifications, and payments |
| **Provider** | Create and manage solar listings, track subscriptions, earnings, and payouts |
| **Admin** | Moderate users and listings, resolve disputes and reports, run the monthly billing cycle |

### Features

- Solar listing search and discovery with filters and map view
- Monthly energy-share subscriptions with server-side pricing (platform commission + tax)
- Provider-agnostic payments (`IPaymentProvider`; mock by default, Razorpay/Stripe slots)
- Monthly billing cycle and provider payout generation
- Reviews and ratings, favorites, in-app notifications
- 1:1 messaging between customers and providers
- Disputes and content reporting with admin moderation
- Role-based dashboards for customers, providers, and admins

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS 4, React Router 7, Lucide icons |
| **Backend** | Node.js, Express.js, TypeScript, Zod validation |
| **Auth** | Email + password, scrypt hashing, JWT bearer tokens |
| **Storage** | SQLite (`node:sqlite`) locally · PostgreSQL (`pg`) when `DATABASE_URL` is set |
| **Payments** | `IPaymentProvider` interface — deterministic mock; Razorpay/Stripe supported via config |
| **Deployment** | Vercel (frontend) · Render + managed PostgreSQL (backend) |

## Project Structure

```
solar-share/
├── backend/                  # Express API (TypeScript)
│   └── src/
│       ├── handlers/         # Domain routers + handlers (auth, solar, subscriptions, ...)
│       ├── services/         # Business logic (billing, payments, payouts, disputes, ...)
│       ├── repositories/     # Data access layer (one repo per collection)
│       ├── models/           # Domain model definitions
│       ├── validators/       # Zod input-validation schemas
│       ├── middleware/       # JWT auth, role guards, validation, error handling
│       ├── config/           # Env, database facade, SQLite document store
│       └── utils/            # JWT, password hashing, pricing, geo, response envelope
├── frontend/                 # React SPA (Vite + TypeScript)
│   └── src/
│       ├── api/              # Typed API clients per domain
│       ├── components/       # common/, layout/, search/, solar/, subscription/, ui/
│       ├── context/          # AuthContext, BookingContext, ToastContext
│       ├── pages/            # public/, auth/, customer/, provider/, admin/, shared/
│       └── types/            # API/domain TypeScript types
├── docs/                     # API contract, DB schema, deployment guide
├── render.yaml               # Render Blueprint (API + managed Postgres)
└── README.md
```

## Getting Started

### Prerequisites

- Node.js **22.13+** (required for the built-in `node:sqlite` module)
- npm
- Git

### Environment Variables

**Backend** (`backend/.env` — copy from `backend/.env.example`):

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Backend server port | `3001` |
| `NODE_ENV` | `development` / `production` | `development` |
| `DATABASE_URL` | PostgreSQL connection string; when absent, local SQLite is used | — |
| `DATABASE_FILE` | Local SQLite file path | `data/solarshare.sqlite` |
| `JWT_SECRET` | JWT signing secret | — |
| `JWT_EXPIRES_IN` | Token expiry in seconds | `604800` (7 days) |
| `ADMIN_BOOTSTRAP_KEY` | Temporary key required to create the first admin | — |
| `FRONTEND_URL` | Allowed browser origin for CORS | — |
| `PLATFORM_COMMISSION_PERCENT` | Platform commission % | `10` |
| `TAX_PERCENT` | Tax % | `0` |
| `PAYMENT_PROVIDER` | `MOCK` / `RAZORPAY` / `STRIPE` | `MOCK` |

**Frontend** (`frontend/.env` — copy from `frontend/.env.example`):

| Variable | Description | Example |
|----------|-------------|---------|
| `VITE_API_BASE_URL` | Backend API origin (required) | `http://localhost:3001` |

### Installation & Running Locally

**1. Install dependencies**

```bash
cd backend && npm install
cd ../frontend && npm install
```

**2. Configure environment**

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Set `VITE_API_BASE_URL=http://localhost:3001` in `frontend/.env`.

**3. Start the servers** (two terminals)

```bash
# Terminal 1 — API on http://localhost:3001
cd backend && npm run dev

# Terminal 2 — Web app on http://localhost:5173
cd frontend && npm run dev
```

On first run, the backend creates an empty SQLite database at `backend/data/solarshare.sqlite`. There is no seeded data — create accounts via the API (see below). When `DATABASE_URL` is set, the same code runs against managed PostgreSQL.

### Creating Accounts

```bash
# Customer
curl -X POST http://localhost:3001/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"John Doe","email":"john@example.com","password":"password123","role":"CUSTOMER"}'

# Provider
curl -X POST http://localhost:3001/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"Solar Provider","email":"provider@example.com","password":"password123","role":"PROVIDER"}'

# Admin (requires ADMIN_BOOTSTRAP_KEY)
curl -X POST http://localhost:3001/auth/signup \
  -H "Content-Type: application/json" \
  -H "x-admin-bootstrap-key: <ADMIN_BOOTSTRAP_KEY>" \
  -d '{"name":"Admin User","email":"admin@example.com","password":"password123","role":"ADMIN"}'
```

> Set `ADMIN_BOOTSTRAP_KEY` before creating the first admin, and remove it afterward.

## Testing

```bash
# Backend unit/integration tests (Jest + Supertest)
cd backend && npm test

# Frontend type checking
cd frontend && npm test        # tsc --noEmit
cd frontend && npm run lint    # oxlint
```

## Architecture

The backend follows a layered, domain-driven structure — requests flow through **middleware → router → handler → service → repository → document store**:

```
┌──────────────────────────┐        ┌──────────────────────────┐        ┌──────────────────────────┐
│   Frontend (React/Vite)  │<──────>│   Backend API (Express)  │<──────>│   Storage                │
│   port 5173              │  REST  │   port 3001              │  repo  │   SQLite (node:sqlite)   │
└──────────────────────────┘        └──────────────────────────┘        │   or PostgreSQL (pg)     │
                                                                        └──────────────────────────┘
```

### Backend Layers (`backend/src/`)

- **`app.ts`** — Express entry point: CORS allowlist (`FRONTEND_URL`), JSON parsing, `GET /health` (reports active storage), route mounting, 404 + global error handlers.
- **`handlers/<domain>/`** — Domain modules split into `routes.ts` + `handlers.ts`: `auth`, `solar`, `subscription`, `review`, `favorite`, `payment`, `payout`, `notification`, `message`, `dispute`, `report`, `dashboard`, `admin`.
- **`services/`** — Business logic: billing/pricing, payments (provider factory + mock behind `IPaymentProvider`), payouts, disputes, messaging, notifications, reviews, search, admin, dashboard.
- **`repositories/`** — Data access layer with a shared `baseRepository`; one repository per collection.
- **`models/`** — Domain model definitions per collection.
- **`validators/`** — Zod input-validation schemas per domain.
- **`middleware/`** — `auth` (JWT verification), `role` (role guards), `validation` (Zod checks), `errorHandler`.
- **`config/`** — `env`, `database` (`docClient` facade selecting SQLite vs Postgres), `localDatabase` (SQLite document store).
- **`utils/`** — JWT, scrypt hashing, dates, geo helpers, pricing, response envelope.

### Frontend Structure (`frontend/src/`)

- **`pages/`** — Role-based routing: `public/`, `auth/`, `customer/`, `provider/`, `admin/`, `shared/`, `user/`.
- **`api/`** — Typed client per backend domain plus shared `client.ts` (base URL + auth token injection).
- **`components/`** — `common/`, `layout/` (dashboard shell), `search/`, `solar/`, `subscription/`, `ui/`.
- **`context/`** — `AuthContext`, `BookingContext`, `ToastContext`.
- **`types/`** — TypeScript interfaces mirroring the API contract.

### Key Files

| Path | Purpose |
|------|---------|
| `backend/src/app.ts` | Express entry point and route mounting |
| `backend/src/config/database.ts` | `docClient` facade (SQLite ↔ PostgreSQL) |
| `backend/src/config/localDatabase.ts` | SQLite document store (`node:sqlite`) |
| `backend/src/handlers/` | Domain routers and handlers |
| `backend/src/services/` | Business logic layer |
| `backend/src/repositories/` | Data access layer |
| `backend/src/middleware/` | Auth, roles, validation, errors |
| `frontend/src/App.tsx` | React root component and router |
| `frontend/src/api/client.ts` | Shared API client (base URL, auth headers) |
| `frontend/src/context/AuthContext.tsx` | Auth state and token management |
| `frontend/src/pages/` | Role-based page components |
| `render.yaml` | Render Blueprint (API + managed Postgres) |
| `docs/API_CONTRACT.md` | Complete API documentation |
| `docs/DATABASE_SCHEMA.md` | Database schema documentation |
| `docs/LOCAL_DATABASE.md` | Local storage model |

## Deployment

The project deploys as two services:

- **Frontend** — React/Vite SPA on **Vercel** (`frontend/vercel.json` configures the build and SPA route rewrites).
- **Backend** — Express API on **Render** via the root `render.yaml` Blueprint, which provisions the API service plus managed PostgreSQL and wires `DATABASE_URL` automatically.

See the [Deployment Guide](docs/DEPLOYMENT.md) for the full setup: Blueprint creation, environment variables, `FRONTEND_URL` CORS update, and first-admin bootstrap.

### Environments

| Environment | Frontend | Backend | Database |
|-------------|----------|---------|----------|
| Development | `http://localhost:5173` | `http://localhost:3001` | Local SQLite |
| Production | Vercel | Render | Managed PostgreSQL |

## Runbooks

### Reset the local database

```bash
# 1. Stop the backend server
# 2. Delete the database files
rm backend/data/solarshare.sqlite backend/data/solarshare.sqlite-wal backend/data/solarshare.sqlite-shm
# 3. Restart the backend — the database is recreated empty
```

### Trigger the monthly billing cycle (admin)

```bash
curl -X POST http://localhost:3001/subscriptions/process-billing \
  -H "Authorization: Bearer <admin-token>" \
  -H "Content-Type: application/json" \
  -d '{}'
```

### Generate a provider payout (provider)

```bash
curl -X POST http://localhost:3001/provider/payouts \
  -H "Authorization: Bearer <provider-token>" \
  -H "Content-Type: application/json" \
  -d '{}'
```

## Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `LOCAL_DATABASE_BUSY` | SQLite locked by another process | Run only one backend instance, or wait and retry |
| `401 UNAUTHORIZED` | Invalid or expired JWT | Log in again to get a fresh token |
| Frontend API calls fail | Backend down or CORS misconfiguration | Ensure backend runs on port 3001 and `VITE_API_BASE_URL`/`FRONTEND_URL` are correct |

## Contributing

This is an internal project maintained by the development team. Please follow the existing code conventions: TypeScript strict mode, Zod validation at the API boundary, and the handler → service → repository layering on the backend.

## Documentation

- [API Contract](docs/API_CONTRACT.md) — complete endpoint reference
- [Database Schema](docs/DATABASE_SCHEMA.md) — collections and business rules
- [Local Database](docs/LOCAL_DATABASE.md) — local storage model and replacements
- [Deployment Guide](docs/DEPLOYMENT.md) — Vercel + Render setup
- [SRS](docs/SRS.md) — Software Requirements Specification
