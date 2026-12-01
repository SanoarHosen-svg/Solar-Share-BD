# Software Requirements Specification

## Document Information

| Field | Value |
|-------|-------|
| Project Name | SolarShare |
| Document Version | 1.0 |
| Date | 2026-12-01 |
| Author | Development Team |
| Status | Draft |

## Revision History

| Version | Date | Author | Description |
|---------|------|--------|-------------|
| 1.0 | 2026-11-25 | Development Team | Initial draft |
| 1.1 | 2026-12-01 | Development Team | Reconciled requirements and assumptions with current project documentation |

---

# 1. Introduction

## 1.1 Purpose

This Software Requirements Specification (SRS) document describes the functional and non-functional requirements for the SolarShare community solar marketplace system. This document is intended for:

- Development team members
- Quality assurance team
- Project stakeholders
- System architects
- Product managers

## 1.2 Scope

### 1.2.1 Product Name
SolarShare

### 1.2.2 Product Description
SolarShare is a web-based community solar marketplace that connects providers with customers who subscribe to monthly energy shares. Providers publish and manage listings; customers search, subscribe, pay, communicate, review, and track account activity; administrators manage platform accounts, listings, disputes, reports, and analytics. The current repository implements a local development application using a React/Vite frontend, Express API, SQLite persistence, JWT authentication, and a mock payment flow. Billing is initiated manually by an administrator; no production deployment or external payment settlement is configured.

### 1.2.3 Objectives
- Enable solar energy providers to monetize their excess solar capacity through a marketplace
- Allow customers to subscribe to renewable energy without installing solar panels
- Provide automated billing and payment processing for monthly energy subscriptions
- Facilitate communication between providers and customers through messaging
- Ensure transparent dispute resolution and review mechanisms
- Provide platform administrators with comprehensive management and analytics tools

### 1.2.4 Benefits
- **For Providers**: Additional revenue stream from solar installations, automated customer management
- **For Customers**: A marketplace for discovering and subscribing to renewable energy shares; the platform does not itself guarantee energy delivery or savings
- **For Platform**: Commission revenue from transactions, scalable marketplace model
- **For Environment**: Increased adoption of renewable energy sources

## 1.3 Definitions, Acronyms, and Abbreviations

| Term | Definition |
|------|------------|
| SRS | Software Requirements Specification |
| FR | Functional Requirement |
| NFR | Non-Functional Requirement |
| JWT | JSON Web Token |
| API | Application Programming Interface |
| REST | Representational State Transfer |
| kWh | Kilowatt-hour (unit of energy) |
| kW | Kilowatt (unit of power) |
| BDT | Bangladesh Taka (currency) |
| SQLite | Lightweight database engine |
| Node.js | JavaScript runtime environment |
| React | JavaScript library for building user interfaces |
| Express.js | Node.js web application framework |
| Zod | TypeScript-first schema validation library |

## 1.4 References

| Reference | Title | Version | Date |
|-----------|-------|---------|------|
| API_CONTRACT.md | SolarShare API Contract | 1.0 | 2026-11-25 |
| DATABASE_SCHEMA.md | SolarShare Database Schema | 1.0 | 2026-11-25 |
| LOCAL_DATABASE.md | Local Database and Services | 1.0 | 2026-11-25 |
| IEEE 830 | Recommended Practice for Software Requirements Specifications | 1998 | 1998-12-08 |

## 1.5 Overview

This document is organized as follows:
- **Section 1**: Introduction and document overview
- **Section 2**: Overall description of the product
- **Section 3**: Specific functional and non-functional requirements
- **Appendices**: Supporting materials and traceability

---

# 2. Overall Description

## 2.1 Product Perspective

### 2.1.1 System Context

SolarShare is a standalone web application that operates independently. It consists of a frontend React application and a backend Node.js API server, both communicating with a local SQLite database.

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Frontend      │     │   Backend API   │     │   SQLite DB     │
│   (React/Vite)  │<───>│   (Express.js)  │<───>│   (node:sqlite) │
│   Port: 5173    │     │   Port: 3001    │     │                 │
└─────────────────┘     └─────────────────┘     └─────────────────┘
```

### 2.1.2 System Interfaces

| Interface | System | Description | Protocol |
|-----------|--------|-------------|----------|
| UI-001 | Web Browser | User interface for web browsers | HTTP/HTTPS |
| API-001 | REST API | Backend API for frontend communication | HTTP/JSON |
| DB-001 | SQLite Database | Local database storage | SQL via node:sqlite |

### 2.1.3 User Interfaces

The system provides a browser-based user interface with role-specific pages for the following capabilities:

- **Responsive Design**: Works on desktop and mobile browsers
- **Authentication**: Login, registration, and password management
- **Dashboard**: Role-specific dashboards for customers, providers, and admins
- **Search Interface**: Advanced search and filtering for solar listings
- **Messaging Interface**: Conversation and message history; message delivery uses API requests and does not provide real-time push

### 2.1.4 Hardware Interfaces

No specific hardware interfaces are required. The system runs on standard web servers and client devices.

### 2.1.5 Software Interfaces

| Interface | Software | Version | Purpose |
|-----------|----------|---------|---------|
| Node.js | JavaScript Runtime | 22.13+ | Backend runtime environment |
| Express.js | Web Framework | 4.19+ | HTTP server and routing |
| React | UI Library | 19+ | Frontend user interface |
| Vite | Build Tool | 8+ | Frontend build and development server |
| SQLite | Database | node:sqlite | Local database storage |
| Zod | Validation Library | 4.6+ | Input validation and schema definition |

### 2.1.6 Communications Interfaces

- **Protocol**: HTTP/HTTPS
- **Data Format**: JSON
- **Authentication**: JWT Bearer tokens
- **CORS**: Enabled for frontend-backend communication

## 2.2 Product Functions

### High-Level Features

| Feature ID | Feature Name | Description |
|------------|--------------|-------------|
| F-001 | User Authentication | Registration, login, and profile management |
| F-002 | Solar Listings | Create, search, and manage solar energy offerings |
| F-003 | Subscriptions | Monthly kWh-based energy subscriptions |
| F-004 | Payments | Payment processing and invoicing |
| F-005 | Provider Payouts | Automated provider earnings calculation and payout |
| F-006 | Reviews | Customer reviews and ratings for listings |
| F-007 | Favorites | Bookmark and save listings for later |
| F-008 | Messaging | 1:1 communication between users |
| F-009 | Notifications | In-app notifications for system events |
| F-010 | Disputes | Subscription dispute resolution system |
| F-011 | Reports | User reporting and moderation system |
| F-012 | Dashboards | Role-specific analytics and metrics |
| F-013 | Admin Tools | Platform-wide administration and management |

### Feature Summary

```
[Use Case Diagram Placeholder]

Customer                    Provider                    Admin
   |                           |                           |
   |-- Browse Listings ------->|                           |
   |-- Subscribe to Energy --->|                           |
   |-- Make Payments --------->|                           |
   |-- Write Reviews ---------->|                           |
   |                           |-- Create Listings ------->|
   |                           |-- View Earnings --------->|
   |                           |                           |-- Manage Users
   |                           |                           |-- Resolve Disputes
   |                           |                           |-- View Analytics
   |<-- Receive Notifications -|<-- Receive Notifications -|
```

## 2.3 User Characteristics

### 2.3.1 User Classes

| User Class | Description | Technical Level | Frequency of Use |
|------------|-------------|-----------------|------------------|
| Customer | Individuals subscribing to solar energy | Basic to Intermediate | Daily/Weekly |
| Provider | Solar installation owners/operators | Intermediate to Advanced | Daily |
| Admin | Platform administrators | Advanced | Daily |

### 2.3.2 User Personas

**Customer Persona: John**
- Role: Residential solar energy subscriber
- Goals: Access affordable renewable energy, reduce electricity costs
- Pain Points: High upfront costs of solar installation, complex energy contracts
- Technical Skills: Basic computer skills, mobile app usage

**Provider Persona: Sarah**
- Role: Solar installation business owner
- Goals: Monetize excess solar capacity, manage customer subscriptions
- Pain Points: Manual billing processes, customer communication overhead
- Technical Skills: Business management, basic web applications

**Admin Persona: Michael**
- Role: Platform administrator
- Goals: Ensure platform integrity, resolve disputes, monitor analytics
- Pain Points: Manual user management, dispute resolution complexity
- Technical Skills: Advanced, system administration

## 2.4 Constraints

### 2.4.1 Regulatory Requirements

Applicable energy, consumer protection, payment, and privacy requirements have not been identified in the repository and require stakeholder/legal review before production use. This SRS does not claim regulatory certification.

### 2.4.2 Technical Constraints

- Node.js version 22.13 or higher required
- SQLite database file storage limitations
- Single-instance deployment (no horizontal scaling)
- Mock payment provider (no real payment integration)
- No automated billing scheduler (manual trigger required)

### 2.4.3 Business Constraints

- Currency: All monetary values in BDT (৳)
- Commission: Default 10% platform fee
- Capacity: Maximum subscription capacity based on solar installation size
- Timeline: Local development only, no production deployment specified

## 2.5 Assumptions and Dependencies

### Assumptions

| ID | Assumption | Impact if False |
|----|------------|-----------------|
| A-001 | Users have stable internet connection | System unusable without internet |
| A-002 | SQLite database file is accessible | System cannot store data |
| A-003 | JWT_SECRET is properly configured | Authentication fails |
| A-004 | Node.js 22.13+ is available | System cannot run |
| A-005 | Users have basic computer literacy | User adoption reduced |

### Dependencies

| ID | Dependency | Type | Impact |
|----|------------|------|--------|
| D-001 | Node.js runtime | Technical | System cannot run |
| D-002 | SQLite database | Technical | Data storage fails |
| D-003 | JWT secret configuration | Configuration | Authentication fails |
| D-004 | Payment provider (mock) | External | Payment processing unavailable |
| D-005 | Web browser compatibility | Technical | User interface may not work |

---

# 3. Specific Requirements

## 3.1 External Interface Requirements

### 3.1.1 User Interfaces

| UI-ID | Screen/Component | Description |
|-------|------------------|-------------|
| UI-001 | Login Page | User authentication interface |
| UI-002 | Registration Page | New user registration form |
| UI-003 | Dashboard | Role-specific dashboard with metrics |
| UI-004 | Solar Listings Page | Browse and search solar listings |
| UI-005 | Listing Detail Page | Detailed view of a solar listing |
| UI-006 | Subscription Management | Create and manage subscriptions |
| UI-007 | Payment History | View payment history and invoices |
| UI-008 | Messaging Interface | 1:1 chat between users |
| UI-009 | Notification Center | View and manage notifications |
| UI-010 | Admin Panel | Platform administration interface |

### 3.1.2 Hardware Interfaces

No specific hardware interfaces are required.

### 3.1.3 Software Interfaces

| SW-ID | Interface | Description |
|-------|-----------|-------------|
| SW-001 | REST API | Backend API for all operations |
| SW-002 | JWT Authentication | Token-based authentication |
| SW-003 | SQLite Database | Local data persistence |

### 3.1.4 Communications Interfaces

| COM-ID | Interface | Description |
|--------|-----------|-------------|
| COM-001 | HTTP/HTTPS | Web communication protocol |
| COM-002 | JSON | Data exchange format |
| COM-003 | JWT | Authentication token format |

## 3.2 Functional Requirements

### 3.2.1 Authentication and User Management

#### FR-AUTH-001: User Registration

| Attribute | Value |
|-----------|-------|
| **ID** | FR-AUTH-001 |
| **Description** | The system shall allow new users to register with name, email, password, and role |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- name (string, 2-120 chars)
- email (string, valid email)
- password (string, 8-128 chars)
- role (enum: CUSTOMER, PROVIDER, ADMIN)
- phone (string, optional, ≤30 chars)

**Processing:**
1. Validate input data
2. Check email uniqueness
3. Hash password with scrypt
4. Create user record
5. Generate JWT token

**Outputs:**
- User object (without password hash)
- JWT token

**Error Handling:**
- Email already exists: 409 EMAIL_TAKEN
- Invalid input: 400 VALIDATION_ERROR

**Acceptance Criteria:**
- [x] User can register with valid data
- [x] Duplicate email returns error
- [x] Password is securely hashed
- [x] JWT token is returned

---

#### FR-AUTH-002: User Login

| Attribute | Value |
|-----------|-------|
| **ID** | FR-AUTH-002 |
| **Description** | The system shall authenticate users with email and password |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- email (string)
- password (string)

**Processing:**
1. Find user by email
2. Verify password hash
3. Check user status (must be ACTIVE)
4. Generate JWT token

**Outputs:**
- User object
- JWT token

**Error Handling:**
- Invalid credentials: 401 UNAUTHORIZED
- Non-ACTIVE account: 401 UNAUTHORIZED

**Acceptance Criteria:**
- [x] Valid credentials return token
- [x] Invalid credentials return error
- [x] Suspended users cannot login

---

#### FR-AUTH-003: Profile Management

| Attribute | Value |
|-----------|-------|
| **ID** | FR-AUTH-003 |
| **Description** | The system shall allow authenticated users to view and update their profile |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- name (string, optional)
- phone (string, optional)
- profileImage (string, optional, URL or base64)

**Processing:**
1. Authenticate user
2. Update profile fields
3. Return updated user object

**Outputs:**
- Updated user profile

**Error Handling:**
- Unauthenticated: 401 UNAUTHORIZED
- Invalid input: 400 VALIDATION_ERROR

**Acceptance Criteria:**
- [x] Users can view their profile
- [x] Users can update profile fields
- [x] Password hash is never exposed

---

### 3.2.2 Solar Listings

#### FR-SOLAR-001: Create Solar Listing

| Attribute | Value |
|-----------|-------|
| **ID** | FR-SOLAR-001 |
| **Description** | The system shall allow providers to create solar energy listings |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- title (string, 3-150 chars)
- description (string, 10-2000 chars)
- address (string, 5-300 chars)
- area (string, 2-100 chars)
- city (string, 2-100 chars)
- latitude (number, -90 to 90)
- longitude (number, -180 to 180)
- systemType (enum: ROOFTOP, GROUND_MOUNT, COMMUNITY)
- capacityKw (number, >0 and ≤10000)
- pricePerKwh (number, ≥0)
- monthlyPrice (number, optional)
- features (string array, optional)
- photos (string array, optional)
- cancellationPolicy (enum: FLEXIBLE, MODERATE, STRICT, default MODERATE)

**Processing:**
1. Authenticate provider
2. Validate input data
3. Set providerId from auth token
4. Create listing with status ACTIVE
5. Initialize rating and reviewCount

**Outputs:**
- Created listing object

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Invalid role: 403 FORBIDDEN
- Invalid input: 400 VALIDATION_ERROR

**Acceptance Criteria:**
- [x] Providers can create listings
- [x] Customers cannot create listings
- [x] All required fields are validated
- [x] Listing status is set to ACTIVE

---

#### FR-SOLAR-002: Search Solar Listings

| Attribute | Value |
|-----------|-------|
| **ID** | FR-SOLAR-002 |
| **Description** | The system shall allow users to search and filter solar listings |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- area (string, optional)
- city (string, optional)
- lat, lng (number, optional)
- radius (number, optional, default 5 km)
- minPrice, maxPrice (number, optional)
- systemType (enum, optional)
- minCapacityKw, maxCapacityKw (number, optional)
- features (string, optional, comma-separated)
- rating (number, optional)
- sortBy (enum: price, rating, distance, optional)
- limit (integer, optional, default 20)

**Processing:**
1. Apply filters based on query parameters
2. Calculate distance for geo searches
3. Sort results based on sortBy parameter
4. Return paginated results

**Outputs:**
- Paginated list of listings with distance (if geo search)

**Error Handling:**
- Invalid parameters: 400 VALIDATION_ERROR

**Acceptance Criteria:**
- [x] Users can filter by multiple criteria
- [x] Geo search calculates distance
- [x] Results are sorted correctly
- [x] Pagination works

---

#### FR-SOLAR-003: Update Solar Listing

| Attribute | Value |
|-----------|-------|
| **ID** | FR-SOLAR-003 |
| **Description** | The system shall allow listing owners or admins to update listings |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- Any listing field (all optional)

**Processing:**
1. Authenticate user
2. Verify ownership or admin role
3. Update listing fields
4. Return updated listing

**Outputs:**
- Updated listing object

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not owner: 403 FORBIDDEN
- Invalid input: 400 VALIDATION_ERROR

**Acceptance Criteria:**
- [x] Owners can update their listings
- [x] Admins can update any listing
- [x] Customers cannot update listings

---

#### FR-SOLAR-004: Delete Solar Listing

| Attribute | Value |
|-----------|-------|
| **ID** | FR-SOLAR-004 |
| **Description** | The system shall allow listing owners or admins to soft-delete listings |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Processing:**
1. Authenticate user
2. Verify ownership or admin role
3. Set status to DELETED
4. Return success message

**Outputs:**
- Success message

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not owner: 403 FORBIDDEN

**Acceptance Criteria:**
- [x] Listings are soft-deleted (status = DELETED)
- [x] Deleted listings are not visible in search
- [x] Data is retained for audit

---

### 3.2.3 Subscriptions

#### FR-SUB-001: Create Subscription

| Attribute | Value |
|-----------|-------|
| **ID** | FR-SUB-001 |
| **Description** | The system shall allow customers to subscribe to monthly energy from listings |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- listingId (string, required)
- monthlyKwh (number, >0, required)
- startDate (string, optional, YYYY-MM-DD)

**Processing:**
1. Authenticate customer
2. Verify listing is ACTIVE
3. Check capacity constraints
4. Calculate pricing (baseAmount, platformFee, tax, totalAmount, providerEarnings)
5. Create subscription with status PENDING
6. Create first period invoice
7. Notify provider

**Outputs:**
- Subscription object

**Error Handling:**
- Listing not found: 404 LISTING_NOT_FOUND
- Listing inactive: 400 LISTING_INACTIVE
- Capacity exceeded: 409 CAPACITY_CONFLICT
- Duplicate subscription: 409 DUPLICATE_SUBSCRIPTION

**Acceptance Criteria:**
- [x] Customers can subscribe to active listings
- [x] Pricing is calculated correctly
- [x] Capacity limits are enforced
- [x] Duplicate subscriptions are prevented
- [x] First invoice is created

---

#### FR-SUB-002: Cancel Subscription

| Attribute | Value |
|-----------|-------|
| **ID** | FR-SUB-002 |
| **Description** | The system shall allow subscription cancellation with optional refund |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- reason (string, optional, ≤500 chars)

**Processing:**
1. Authenticate user (customer, provider, or admin)
2. Verify subscription is not cancelled
3. Set status to CANCELLED
4. If current period is PAID, attempt refund
5. Record cancellation details

**Outputs:**
- Cancellation details with refund amount

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not authorized: 403 FORBIDDEN
- Already cancelled: 400 SUBSCRIPTION_CANCELLED

**Acceptance Criteria:**
- [x] Customers can cancel their subscriptions
- [x] Providers can cancel subscriptions on their listings
- [x] Refunds are attempted for paid periods
- [x] Cancellation reason is recorded

---

#### FR-SUB-003: Process Billing

| Attribute | Value |
|-----------|-------|
| **ID** | FR-SUB-003 |
| **Description** | The system shall process monthly billing for all active subscriptions |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- asOf (string, optional, YYYY-MM-DD)

**Processing:**
1. Authenticate admin
2. Find subscriptions with nextBillingDate ≤ asOf
3. For each subscription:
   - Create period invoice
   - Advance currentPeriod and nextBillingDate
   - Set status to PAST_DUE
   - Notify both parties
4. Return processing summary

**Outputs:**
- Processing summary with count and subscription IDs

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not admin: 403 FORBIDDEN

**Acceptance Criteria:**
- [x] Only admins can trigger billing
- [x] Invoices are created idempotently
- [x] Billing dates are advanced correctly
- [x] Notifications are sent

---

### 3.2.4 Payments

#### FR-PAY-001: Create Payment

| Attribute | Value |
|-----------|-------|
| **ID** | FR-PAY-001 |
| **Description** | The system shall create payments for subscription periods |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- subscriptionId (string, required)
- period (string, optional, YYYY-MM)
- amount (number, ignored - server uses subscription.totalAmount)
- currency (string, optional, default BDT)

**Processing:**
1. Authenticate customer or admin
2. Verify subscription ownership
3. Check for existing payment (idempotent)
4. Create payment with status PENDING
5. Return payment object

**Outputs:**
- Payment object

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not authorized: 403 FORBIDDEN
- Subscription not found: 404 SUBSCRIPTION_NOT_FOUND

**Acceptance Criteria:**
- [x] Payments are created for valid subscriptions
- [x] Amount is server-authoritative
- [x] Duplicate payments are prevented
- [x] Payment status is PENDING

---

#### FR-PAY-002: Process Payment

| Attribute | Value |
|-----------|-------|
| **ID** | FR-PAY-002 |
| **Description** | The system shall process payments through the payment provider |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- providerRef (string, optional)
- force_failure (boolean, optional)
- failure_reason (string, optional)

**Processing:**
1. Authenticate user
2. Verify payment ownership
3. Process through payment provider (mock)
4. Update payment status (PAID or FAILED)
5. Update subscription status accordingly

**Outputs:**
- Updated payment object

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not authorized: 403 FORBIDDEN
- Payment not found: 404 PAYMENT_NOT_FOUND

**Acceptance Criteria:**
- [x] Payments can be processed successfully
- [x] Failed payments update subscription status
- [x] Successful payments activate subscriptions
- [x] Mock provider simulates real processing

---

### 3.2.5 Provider Payouts

#### FR-PAYOUT-001: Generate Payout

| Attribute | Value |
|-----------|-------|
| **ID** | FR-PAYOUT-001 |
| **Description** | The system shall generate payouts for provider earnings |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- period (string, optional, YYYY-MM, default current month)
- subscriptionIds (string array, optional)

**Processing:**
1. Authenticate provider or admin
2. Find eligible subscriptions (non-cancelled, PAID payments)
3. Calculate total providerEarnings
4. Create payout with status COMPLETED
5. Record included subscription IDs

**Outputs:**
- Payout object

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not provider: 403 FORBIDDEN
- No eligible earnings: 400 NO_ELIGIBLE_EARNINGS

**Acceptance Criteria:**
- [x] Providers can generate payouts
- [x] Only eligible subscriptions are included
- [x] Amount is calculated correctly
- [x] Duplicate payouts are prevented

---

### 3.2.6 Reviews

#### FR-REV-001: Create Review

| Attribute | Value |
|-----------|-------|
| **ID** | FR-REV-001 |
| **Description** | The system shall allow customers to review solar listings |
| **Priority** | Should |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- listingId (string, required)
- subscriptionId (string, required)
- rating (integer, 1-5, required)
- comment (string, 1-1000 chars, required)

**Processing:**
1. Authenticate customer
2. Verify subscription ownership
3. Verify subscription is not PENDING
4. Check for existing review (one per subscription)
5. Create review
6. Update listing rating and reviewCount
7. Notify provider

**Outputs:**
- Review object

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not subscriber: 403 FORBIDDEN
- Already reviewed: 409 ALREADY_REVIEWED
- Invalid subscription: 400 INVALID_SUBSCRIPTION

**Acceptance Criteria:**
- [x] Customers can review listings they subscribed to
- [x] One review per subscription
- [x] Listing rating is updated
- [x] Provider is notified

---

### 3.2.7 Messaging

#### FR-MSG-001: Create Conversation

| Attribute | Value |
|-----------|-------|
| **ID** | FR-MSG-001 |
| **Description** | The system shall allow users to create 1:1 conversations |
| **Priority** | Should |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- otherUserId (string, required)
- listingId (string, optional)
- subscriptionId (string, optional)

**Processing:**
1. Authenticate user
2. Verify other user exists
3. Check for existing conversation (idempotent)
4. Create conversation if not exists
5. Return conversation object

**Outputs:**
- Conversation object

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Self-conversation: 400 SELF_CONVERSATION
- User not found: 404 USER_NOT_FOUND

**Acceptance Criteria:**
- [x] Users can create conversations
- [x] Duplicate conversations are prevented
- [x] Optional context (listing, subscription) is supported

---

#### FR-MSG-002: Send Message

| Attribute | Value |
|-----------|-------|
| **ID** | FR-MSG-002 |
| **Description** | The system shall allow users to send messages in conversations |
| **Priority** | Should |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- content (string, 1-2000 chars, required)

**Processing:**
1. Authenticate user
2. Verify user is conversation participant
3. Create message
4. Update conversation preview
5. Re-open conversation if hidden
6. Notify recipient

**Outputs:**
- Message object

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not participant: 403 FORBIDDEN
- Invalid content: 400 VALIDATION_ERROR

**Acceptance Criteria:**
- [x] Participants can send messages
- [x] Non-participants cannot send messages
- [x] Conversation preview is updated
- [x] Recipient is notified

---

### 3.2.8 Notifications

#### FR-NOTIF-001: View Notifications

| Attribute | Value |
|-----------|-------|
| **ID** | FR-NOTIF-001 |
| **Description** | The system shall display notifications to users |
| **Priority** | Should |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- limit (integer, optional, default 50)

**Processing:**
1. Authenticate user
2. Retrieve user's notifications
3. Sort by creation date (newest first)
4. Return paginated results

**Outputs:**
- Paginated list of notifications

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED

**Acceptance Criteria:**
- [x] Users can view their notifications
- [x] Notifications are sorted by date
- [x] Pagination works

---

#### FR-NOTIF-002: Mark Notification as Read

| Attribute | Value |
|-----------|-------|
| **ID** | FR-NOTIF-002 |
| **Description** | The system shall allow users to mark notifications as read |
| **Priority** | Should |
| **Source** | API Contract |
| **Status** | Implemented |

**Processing:**
1. Authenticate user
2. Verify notification ownership
3. Mark as read
4. Return success message

**Outputs:**
- Success message

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not owned: 404 NOTIFICATION_NOT_FOUND

**Acceptance Criteria:**
- [x] Users can mark individual notifications as read
- [x] Users can mark all notifications as read
- [x] Only owners can mark notifications

---

### 3.2.9 Disputes

#### FR-DISP-001: Create Dispute

| Attribute | Value |
|-----------|-------|
| **ID** | FR-DISP-001 |
| **Description** | The system shall allow users to create disputes for subscriptions |
| **Priority** | Should |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- subscriptionId (string, required)
- reason (string, ≤100 chars, required)
- description (string, ≤2000 chars, required)
- evidence (string array, optional)

**Processing:**
1. Authenticate user
2. Verify user is subscription party
3. Check subscription is not cancelled
4. Check for existing open dispute
5. Create dispute with status OPEN
6. Notify other party

**Outputs:**
- Dispute object

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not party: 403 FORBIDDEN
- Cancelled subscription: 400 SUBSCRIPTION_CANCELLED
- Duplicate dispute: 409 DUPLICATE_DISPUTE

**Acceptance Criteria:**
- [x] Customers and providers can create disputes
- [x] Only one open dispute per subscription
- [x] Other party is notified

---

#### FR-DISP-002: Resolve Dispute

| Attribute | Value |
|-----------|-------|
| **ID** | FR-DISP-002 |
| **Description** | The system shall allow admins to resolve disputes |
| **Priority** | Should |
| **Source** | API Contract |
| **Status** | Implemented |

**Inputs:**
- status (enum: OPEN, UNDER_REVIEW, RESOLVED, DISMISSED)
- resolution (string, ≤2000 chars, optional)

**Processing:**
1. Authenticate admin
2. Verify dispute exists
3. Validate status transition
4. Update dispute status
5. Record resolution if provided
6. Notify reporter

**Outputs:**
- Updated dispute object

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not admin: 403 FORBIDDEN
- Invalid transition: 400 INVALID_TRANSITION

**Acceptance Criteria:**
- [x] Only admins can resolve disputes
- [x] Status transitions are validated
- [x] Reporter is notified

---

### 3.2.10 Favorites

#### FR-FAV-001: Manage Favorites

| Attribute | Value |
|-----------|-------|
| **ID** | FR-FAV-001 |
| **Description** | The system shall allow users to bookmark listings |
| **Priority** | Could |
| **Source** | API Contract |
| **Status** | Implemented |

**Processing:**
1. Authenticate user
2. Add/remove listing from favorites
3. Return success message

**Outputs:**
- Success message or favorites list

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Listing not found: 404 LISTING_NOT_FOUND
- Duplicate: 409 DUPLICATE_FAVORITE

**Acceptance Criteria:**
- [x] Users can add listings to favorites
- [x] Users can remove listings from favorites
- [x] Users can view their favorites

---

### 3.2.11 Dashboards

#### FR-DASH-001: Provider Dashboard

| Attribute | Value |
|-----------|-------|
| **ID** | FR-DASH-001 |
| **Description** | The system shall provide providers with analytics and metrics |
| **Priority** | Should |
| **Source** | API Contract |
| **Status** | Implemented |

**Outputs:**
- Total listings, active listings
- Total subscriptions, active subscriptions
- Past due and cancelled subscriptions
- Total earnings, pending earnings
- Average rating
- Recent subscriptions and notifications

**Acceptance Criteria:**
- [x] Providers can view comprehensive metrics
- [x] Data is accurate and up-to-date
- [x] Only providers can access their dashboard

---

#### FR-DASH-002: Customer Dashboard

| Attribute | Value |
|-----------|-------|
| **ID** | FR-DASH-002 |
| **Description** | The system shall provide customers with subscription overview |
| **Priority** | Should |
| **Source** | API Contract |
| **Status** | Implemented |

**Outputs:**
- Active subscriptions
- Past due subscriptions
- Upcoming billing
- Total subscriptions
- Cancelled subscriptions
- Favorite count
- Unread notifications
- Recent subscriptions and notifications

**Acceptance Criteria:**
- [x] Customers can view their subscription status
- [x] Upcoming billing is displayed
- [x] Only customers can access their dashboard

---

### 3.2.12 Admin Functions

#### FR-ADMIN-001: User Management

| Attribute | Value |
|-----------|-------|
| **ID** | FR-ADMIN-001 |
| **Description** | The system shall allow admins to manage users |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Processing:**
1. Authenticate admin
2. List users with filters (role, status)
3. View user details
4. Update user status (ACTIVE, SUSPENDED, DELETED)

**Outputs:**
- User list or updated user object

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not admin: 403 FORBIDDEN

**Acceptance Criteria:**
- [x] Admins can list all users
- [x] Admins can filter users by role and status
- [x] Admins can update user status
- [x] Only admins can access these functions

---

#### FR-ADMIN-002: Listing Management

| Attribute | Value |
|-----------|-------|
| **ID** | FR-ADMIN-002 |
| **Description** | The system shall allow admins to manage listings |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Processing:**
1. Authenticate admin
2. List listings with filters (status, area)
3. View listing details
4. Update listing status

**Outputs:**
- Listing list or updated listing object

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not admin: 403 FORBIDDEN

**Acceptance Criteria:**
- [x] Admins can list all listings
- [x] Admins can filter listings by status and area
- [x] Admins can update listing status
- [x] Only admins can access these functions

---

#### FR-ADMIN-003: Subscription Management

| Attribute | Value |
|-----------|-------|
| **ID** | FR-ADMIN-003 |
| **Description** | The system shall allow admins to view all subscriptions |
| **Priority** | Must |
| **Source** | API Contract |
| **Status** | Implemented |

**Processing:**
1. Authenticate admin
2. List subscriptions with filters (status, customerId, providerId, listingId)
3. Return subscription details

**Outputs:**
- Subscription list

**Error Handling:**
- Unauthorized: 401 UNAUTHORIZED
- Not admin: 403 FORBIDDEN

**Acceptance Criteria:**
- [x] Admins can list all subscriptions
- [x] Admins can filter subscriptions by multiple criteria
- [x] Only admins can access these functions

---

#### FR-ADMIN-004: Platform Analytics

| Attribute | Value |
|-----------|-------|
| **ID** | FR-ADMIN-004 |
| **Description** | The system shall provide admins with platform-wide analytics |
| **Priority** | Should |
| **Source** | API Contract |
| **Status** | Implemented |

**Outputs:**
- User statistics by role
- Listing statistics
- Subscription statistics
- Revenue aggregates
- Recent activity feed

**Acceptance Criteria:**
- [x] Admins can view comprehensive platform metrics
- [x] Analytics are returned from current stored platform records when requested; no real-time push guarantee applies
- [x] Only admins can access analytics

---

## 3.3 Non-Functional Requirements

### 3.3.1 Performance Requirements

#### NFR-PERF-001: API Response Time

| Attribute | Value |
|-----------|-------|
| **ID** | NFR-PERF-001 |
| **Description** | The system should meet the response-time target under defined measurement conditions; the repository does not include performance measurements |
| **Metric** | Response time |
| **Target** | < 3 seconds for 95% of requests |
| **Priority** | Should |

### 3.3.2 Security Requirements

#### NFR-SEC-001: Authentication Security

| Attribute | Value |
|-----------|-------|
| **ID** | NFR-SEC-001 |
| **Description** | The system shall implement secure authentication mechanisms |
| **Category** | Authentication |
| **Priority** | Must |

**Requirements:**
- Passwords must be hashed with scrypt
- JWT tokens must be signed with secure secret
- Token expiry must be enforced
- Failed login attempts should be logged

#### NFR-SEC-002: Authorization Security

| Attribute | Value |
|-----------|-------|
| **ID** | NFR-SEC-002 |
| **Description** | The system shall enforce role-based access control |
| **Category** | Authorization |
| **Priority** | Must |

**Requirements:**
- Users can only access their own data
- Role-based permissions must be enforced
- Admin functions require admin role
- Provider functions require provider role

#### NFR-SEC-003: Data Protection

| Attribute | Value |
|-----------|-------|
| **ID** | NFR-SEC-003 |
| **Description** | The system shall protect sensitive data |
| **Category** | Data Protection |
| **Priority** | Must |

**Requirements:**
- Password hashes must never be exposed via API
- Sensitive data must be transmitted over HTTPS in production
- SQL injection must be prevented
- Input validation must be comprehensive

### 3.3.3 Reliability Requirements

#### NFR-REL-001: System Availability

| Attribute | Value |
|-----------|-------|
| **ID** | NFR-REL-001 |
| **Description** | Availability target is pending operational definition; the local development configuration does not provide an uptime commitment |
| **Metric** | Uptime |
| **Target** | TBD by deployment owner |

#### NFR-REL-002: Data Integrity

| Attribute | Value |
|-----------|-------|
| **ID** | NFR-REL-002 |
| **Description** | The system shall maintain data integrity |
| **Metric** | Data consistency |
| **Target** | Billing periods are idempotent and monetary totals use server-computed amounts; additional service-level target TBD |

### 3.3.4 Usability Requirements

#### NFR-USA-001: User Interface Usability

| Attribute | Value |
|-----------|-------|
| **ID** | NFR-USA-001 |
| **Description** | The system should support completion of the principal customer, provider, and administrator workflows; usability target requires stakeholder validation |
| **Measure** | User task completion rate |
| **Target** | TBD through usability evaluation |

### 3.3.5 Maintainability Requirements

#### NFR-MAINT-001: Code Maintainability

| Attribute | Value |
|-----------|-------|
| **ID** | NFR-MAINT-001 |
| **Description** | The system shall be maintainable and extensible |
| **Measure** | Code coverage, documentation completeness |

**Requirements:**
- Code should follow consistent style guidelines
- API should be well-documented
- Database schema should be versioned
- Tests should cover critical functionality

## 3.4 Design Constraints

| ID | Constraint | Rationale |
|----|------------|-----------|
| CON-001 | Node.js 22.13+ required | node:sqlite module compatibility |
| CON-002 | SQLite database storage | Local development simplicity |
| CON-003 | Single-instance deployment | SQLite file locking limitations |
| CON-004 | Mock payment provider | No real payment integration in current version |
| CON-005 | Manual billing trigger | No automated scheduler in current version |
| CON-006 | BDT currency only | Bangladesh market focus |

## 3.5 Other Requirements

### 3.5.1 Database Requirements

- SQLite database file: `backend/data/solarshare.sqlite`
- Document store pattern with JSON storage
- 12 collections: users, solar, subscriptions, payments, payouts, reviews, favorites, notifications, conversations, messages, disputes, reports
- Indexed fields for performance optimization
- Soft delete support for data retention

### 3.5.2 Internationalization Requirements

- Currency: BDT (৳) for all monetary values
- Language: English (current implementation)
- Date format: ISO 8601
- Timezone: Local timezone (configurable)

### 3.5.3 Legal Requirements

- Applicable terms of service, privacy notices, payment obligations, and energy market requirements must be determined before public/production operation; their legal adequacy is outside the implemented system and this SRS.

---

# Appendix A: Glossary

| Term | Definition |
|------|------------|
| Community Solar | A solar energy project where multiple customers share the benefits of a single solar installation |
| kWh | Kilowatt-hour, unit of energy measurement |
| kW | Kilowatt, unit of power measurement |
| BDT | Bangladesh Taka, currency used for all transactions |
| JWT | JSON Web Token, used for authentication |
| Scrypt | Password hashing algorithm used for security |
| SQLite | Lightweight database engine used for local storage |
| Document Store | Database pattern storing JSON documents |
| Soft Delete | Marking records as deleted without removing from database |
| Platform Fee | Commission charged by SolarShare on transactions |
| Provider Earnings | Amount earned by solar provider after platform fee |

---

# Appendix B: Analysis Models

## B.1 Data Flow Diagrams

```
[Customer / Provider / Admin] --> [Browser UI] --> [REST API] --> [SQLite]
                                                   |
                                                   +--> [Mock payment adapter]
                                                   +--> [In-app notifications]
```

External email/SMS delivery and production payment settlement are not part of the currently evidenced configuration.

## B.2 Entity-Relationship Diagrams

```
User (1) ----< (N) Solar Listing
User (1) ----< (N) Subscription
User (1) ----< (N) Review
User (1) ----< (N) Favorite
User (1) ----< (N) Notification
User (1) ----< (N) Conversation
User (1) ----< (N) Dispute
User (1) ----< (N) Report

Solar Listing (1) ----< (N) Subscription
Solar Listing (1) ----< (N) Review
Solar Listing (1) ----< (N) Favorite

Subscription (1) ----< (N) Payment
Subscription (1) ----< (N) Dispute
Subscription (1) ----< (N) Review
```

## B.3 State Diagrams

### Subscription Status
```
PENDING --> ACTIVE --> PAST_DUE --> ACTIVE
    |           |           |
    |           v           v
    |       CANCELLED    CANCELLED
    |           |           |
    |           v           v
    |       DISPUTED     DISPUTED
    |           |           |
    |           v           v
    |       ACTIVE/CANCELLED
    |           |
    +-------> CANCELLED
```

### Payment Status
```
PENDING --> PROCESSING --> PAID --> REFUNDED
    |           |           |
    |           v           v
    |         FAILED      (terminal)
    |           |
    |           v
    |       PENDING/PROCESSING
    |           |
    +---------> (retry)
```

## B.4 Use Case Diagrams

```
[Customer]
  - Browse Solar Listings
  - Subscribe to Energy
  - Make Payments
  - Write Reviews
  - Send Messages
  - Manage Favorites
  - View Notifications
  - Create Disputes

[Provider]
  - Create Solar Listings
  - Manage Listings
  - View Earnings
  - Generate Payouts
  - Respond to Messages
  - View Reviews
  - Create Disputes

[Admin]
  - Manage Users
  - Manage Listings
  - Manage Subscriptions
  - Resolve Disputes
  - View Analytics
  - Process Reports
```

---

# Appendix C: Requirements Traceability Matrix

## C.1 Business Objective to Requirement Tracing

| Business Objective | Requirements |
|--------------------|--------------|
| Enable solar providers to monetize capacity | FR-SOLAR-001, FR-SOLAR-002, FR-PAYOUT-001 |
| Allow customers to subscribe to renewable energy | FR-SUB-001, FR-SUB-002, FR-PAY-001 |
| Provide automated billing | FR-SUB-003 |
| Facilitate communication | FR-MSG-001, FR-MSG-002 |
| Ensure dispute resolution | FR-DISP-001, FR-DISP-002 |
| Provide platform management | FR-ADMIN-001, FR-ADMIN-002, FR-ADMIN-003, FR-ADMIN-004 |
| Ensure security | NFR-SEC-001, NFR-SEC-002, NFR-SEC-003 |

## C.2 Requirement to Test Case Tracing

| Requirement | Test Cases |
|-------------|------------|
| FR-AUTH-001 | TC-AUTH-001, TC-AUTH-002 |
| FR-AUTH-002 | TC-AUTH-003, TC-AUTH-004 |
| FR-SOLAR-001 | TC-SOLAR-001, TC-SOLAR-002 |
| FR-SUB-001 | TC-SUB-001, TC-SUB-002, TC-SUB-003 |
| FR-PAY-001 | TC-PAY-001, TC-PAY-002 |

## C.3 Requirement Dependencies

| Requirement | Depends On | Depended By |
|-------------|------------|-------------|
| FR-SUB-001 | FR-AUTH-001, FR-SOLAR-001 | FR-PAY-001, FR-REV-001 |
| FR-PAY-001 | FR-SUB-001 | FR-PAYOUT-001 |
| FR-PAYOUT-001 | FR-PAY-001 | FR-DASH-001 |
| FR-REV-001 | FR-SUB-001 | FR-SOLAR-002 |
| FR-DISP-001 | FR-SUB-001 | FR-DISP-002 |

---

# Appendix D: Supporting Information

## D.1 Stakeholder Sign-Off

| Stakeholder | Role | Signature | Date |
|-------------|------|-----------|------|
| Product Manager | Product Owner | _________ | _______ |
| Technical Lead | Architecture | _________ | _______ |
| QA Lead | Quality Assurance | _________ | _______ |

## D.2 Change Request Process

Changes to this SRS should be managed through the following process:
1. Submit change request with justification
2. Review by technical lead and product manager
3. Update SRS document with new version
4. Notify all stakeholders of changes
5. Update traceability matrix

## D.3 Open Issues

| Issue ID | Description | Owner | Status |
|----------|-------------|-------|--------|
| ISSUE-001 | Real payment provider integration | Development Team | Open |
| ISSUE-002 | Automated billing scheduler | Development Team | Open |
| ISSUE-003 | Production database migration | Development Team | Open |
| ISSUE-004 | Email/SMS notification service | Development Team | Open |
| ISSUE-005 | File upload service for photos | Development Team | Open |
| ISSUE-006 | Remove ADMIN_BOOTSTRAP_KEY after creating the initial admin account | Deployment Owner | Open |
| ISSUE-007 | Define and measure production performance, availability, backup, and recovery targets | Product/Operations | Open |
| ISSUE-008 | Confirm applicable legal, privacy, consumer, and energy-market obligations | Product/Legal | Open |
