# SolarShare

Community solar energy marketplace — a full-stack application enabling solar providers to list their energy capacity and customers to subscribe to monthly energy shares.

**Team**: Development Team  
**On-call**: Not specified

## Overview

SolarShare is a community solar marketplace that connects solar energy providers with customers who want to subscribe to renewable energy. The platform supports solar providers in listing their installations and customers in subscribing to monthly energy shares with automated billing, payments, and provider payouts.

### Dependencies

- **Upstream**: None (standalone application)
- **Downstream**: None (standalone application)

## Local Development Setup

### Prerequisites

- Node.js 22.13 or higher
- npm package manager
- Git

### Environment Variables

| Variable | Description | Where to get it |
|----------|-------------|-----------------|
| `PORT` | Backend server port (default: 3001) | `backend/.env` |
| `NODE_ENV` | Environment mode (development/production) | `backend/.env` |
| `DATABASE_URL` | Optional PostgreSQL connection string; when absent, use local SQLite | `backend/.env` |
| `DATABASE_FILE` | Local SQLite database file path (default: `solarshare.sqlite`) | `backend/.env` |
| `JWT_SECRET` | Secret key for JWT token signing | `backend/.env` |
| `JWT_EXPIRES_IN` | JWT token expiry in seconds (default: 604800 / 7 days) | `backend/.env` |
| `ADMIN_BOOTSTRAP_KEY` | Temporary key required to create an admin account | `backend/.env` / Render |
| `FRONTEND_URL` | Allowed browser origin for backend CORS | `backend/.env` / Render |
| `PLATFORM_COMMISSION_PERCENT` | Platform commission percentage (default: 10) | `backend/.env` |
| `TAX_PERCENT` | Tax percentage (default: 0) | `backend/.env` |
| `PAYMENT_PROVIDER` | Payment provider selection (MOCK/RAZORPAY/STRIPE) | `backend/.env` |
| `VITE_API_BASE_URL` | Required frontend API origin (local example: `http://localhost:3001`) | `frontend/.env` |

### Running Locally

1. Install backend dependencies:
```bash
cd backend
npm install
```

2. Install frontend dependencies:
```bash
cd ../frontend
npm install
cp .env.example .env
```

Set `VITE_API_BASE_URL=http://localhost:3001` in `frontend/.env` for local development.

3. Start the backend server (Terminal 1):
```bash
cd backend
npm run dev
```
The backend will run on `http://localhost:3001`

4. Start the frontend development server (Terminal 2):
```bash
cd frontend
npm run dev
```
The frontend will run on `http://localhost:5173` (or the port shown in the terminal)

### Initial Setup

On first run without `DATABASE_URL`, the backend creates an empty SQLite database at `backend/data/solarshare.sqlite`. There is no seeded data. On Render, `DATABASE_URL` selects managed PostgreSQL.

Create user accounts via the API:
```bash
# Register a customer
curl -X POST http://localhost:3001/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"John Doe","email":"john@example.com","password":"password123","role":"CUSTOMER"}'

# Register a provider
curl -X POST http://localhost:3001/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"Solar Provider","email":"provider@example.com","password":"password123","role":"PROVIDER"}'

# Register an admin
curl -X POST http://localhost:3001/auth/signup \
  -H "Content-Type: application/json" \
  -H "x-admin-bootstrap-key: <ADMIN_BOOTSTRAP_KEY>" \
  -d '{"name":"Admin User","email":"admin@example.com","password":"password123","role":"ADMIN"}'
```

Set `ADMIN_BOOTSTRAP_KEY` in the backend environment before creating the first admin. Remove it after the account is created.

### Running Tests

Backend tests:
```bash
cd backend
npm test
```

Frontend type checking:
```bash
cd frontend
npm test
```

## Architecture

SolarShare follows a layered architecture with clear separation of concerns:

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Frontend      │     │   Backend API   │     │   SQLite DB     │
│   (React/Vite)  │<───>│   (Express.js)  │<───>│   (node:sqlite) │
└─────────────────┘     └─────────────────┘     └─────────────────┘
```

### Backend Layers
- **Handlers**: API route handlers for each domain (auth, solar, subscriptions, etc.)
- **Services**: Business logic and domain operations
- **Repositories**: Data access layer
- **Models**: Data model definitions
- **Validators**: Input validation schemas using Zod
- **Middleware**: Authentication, error handling, request processing

### Frontend Structure
- **Components**: Reusable UI components
- **Pages**: Page-level components for routing
- **API**: API client functions
- **Context**: React context providers for state management
- **Types**: TypeScript type definitions

### Key Files

| Path | Purpose |
|------|---------|
| `backend/src/app.ts` | Express application entry point |
| `backend/src/config/localDatabase.ts` | SQLite database configuration and document store |
| `backend/src/handlers/` | API route handlers organized by domain |
| `backend/src/services/` | Business logic services |
| `frontend/src/App.tsx` | Main React application component |
| `frontend/src/api/` | API client functions |
| `frontend/src/pages/` | Page components |
| `docs/API_CONTRACT.md` | Complete API documentation |
| `docs/DATABASE_SCHEMA.md` | Database schema documentation |

## Deployment

For a Vercel frontend deployment with a separately hosted API and persistent SQLite storage, follow the [Deployment Guide](docs/DEPLOYMENT.md). The current API stores data in a local SQLite file and is not suitable for a stateless/serverless filesystem without a persistent external storage strategy.

### Environments

| Environment | URL | Notes |
|-------------|-----|-------|
| Development | http://localhost:5173 | Local development with hot reload |
| Production | Not configured | Requires deployment setup |

## Runbooks

### Reset Database

To reset all local data:
1. Stop the backend server
2. Delete the database file:
```bash
rm backend/data/solarshare.sqlite
rm backend/data/solarshare.sqlite-wal
rm backend/data/solarshare.sqlite-shm
```
3. Restart the backend server

### Trigger Monthly Billing

To run the monthly billing cycle:
```bash
curl -X POST http://localhost:3001/subscriptions/process-billing \
  -H "Authorization: Bearer <admin-token>" \
  -H "Content-Type: application/json" \
  -d '{}'
```

### Generate Provider Payout

To generate a payout for the current month:
```bash
curl -X POST http://localhost:3001/provider/payouts \
  -H "Authorization: Bearer <provider-token>" \
  -H "Content-Type: application/json" \
  -d '{}'
```

## Troubleshooting

### Database Connection Issues

**Symptom**: `LOCAL_DATABASE_BUSY` error  
**Cause**: SQLite database is locked by another process  
**Fix**: Ensure only one backend instance is running, or wait and retry

### Authentication Errors

**Symptom**: `401 UNAUTHORIZED` errors  
**Cause**: Invalid or expired JWT token  
**Fix**: Log in again to get a fresh token

### Frontend Cannot Connect to Backend

**Symptom**: API requests failing from frontend  
**Cause**: Backend not running or CORS issues  
**Fix**: Ensure backend is running on port 3001 and `VITE_API_BASE_URL` is correctly set

## Contributing

This is an internal project. For contribution guidelines, please refer to the team documentation.

## Related Docs

- [API Contract](docs/API_CONTRACT.md) - Complete API documentation
- [Database Schema](docs/DATABASE_SCHEMA.md) - Database structure and business rules
- [Local Database](docs/LOCAL_DATABASE.md) - Local development setup guide
- [Deployment Guide](docs/DEPLOYMENT.md) - Vercel frontend and persistent backend setup
- [SRS](SRS.md) - Software Requirements Specification
