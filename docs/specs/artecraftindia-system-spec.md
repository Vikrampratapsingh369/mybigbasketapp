# Arte Craft India — E-Commerce System Specification

**Version:** 1.0  
**Date:** 2026-04-18  
**Author:** Vikram Pratap Singh  
**Stack:** React 19 · Node.js / Express 5 · MongoDB (Mongoose 9)

---

## Table of Contents

1. [Product Requirements Document (PRD)](#1-product-requirements-document)
2. [High-Level Architecture](#2-high-level-architecture)
3. [Low-Level Design](#3-low-level-design)
4. [Database Schema](#4-database-schema)
5. [API Endpoints](#5-api-endpoints)
6. [Folder Structure](#6-folder-structure)
7. [Security Considerations](#7-security-considerations)

---

## 1. Product Requirements Document

### 1.1 Overview

Arte Craft India is a B2C e-commerce platform specialising in handcrafted fashion accessories — Pom Poms, Designer Laces, Beaded Patches, Beaded Necklines, Designer Tassels, and Designer Fringes. The platform enables retail customers to browse and purchase products, and provides admins with full inventory and order management.

### 1.2 Goals

| Goal | Description |
|------|-------------|
| Increase online revenue | Replace manual order-taking with a self-service storefront |
| Reduce operational overhead | Automate order confirmation, stock deduction, and invoicing |
| Build brand credibility | Professional catalogue with high-quality imagery and rich descriptions |
| Data-driven decisions | Dashboard analytics for sales, stock levels, and customer behaviour |

### 1.3 Stakeholders

- **Customers** — retail buyers browsing and purchasing products
- **Admin / Owner** — manages products, orders, and users
- **Warehouse Staff** — updates stock after dispatch
- **Finance** — views sales reports and invoices

### 1.4 User Roles

| Role | Permissions |
|------|-------------|
| Guest | Browse products, view product details |
| Customer | All guest + register/login, place orders, track orders, write reviews |
| Admin | All customer + manage products, manage orders, manage users, view analytics |
| Super Admin | All admin + manage admin accounts, platform settings |

### 1.5 Functional Requirements

#### Customer-Facing

- **FR-01** User registration with email verification
- **FR-02** Login / logout with JWT session management
- **FR-03** OAuth 2.0 login via Google
- **FR-04** Browse product catalogue with category filter, search, sort, and pagination
- **FR-05** Product detail page with image gallery, size/colour variants, stock indicator, and reviews
- **FR-06** Persistent shopping cart (synced to DB for logged-in users)
- **FR-07** Wishlist management
- **FR-08** Checkout flow: address → shipping method → payment → confirmation
- **FR-09** Payment gateway integration (Razorpay / Stripe)
- **FR-10** Order confirmation email (Nodemailer / SendGrid)
- **FR-11** Order tracking with status timeline
- **FR-12** Product reviews and star ratings
- **FR-13** Coupon / discount code redemption
- **FR-14** User profile: address book, order history, saved payment methods

#### Admin-Facing

- **FR-15** Product CRUD with multi-image upload (Cloudinary)
- **FR-16** Category and sub-category management
- **FR-17** Inventory management with low-stock alerts
- **FR-18** Order management: view, update status, generate invoice PDF
- **FR-19** Customer management: view, ban, reset password
- **FR-20** Coupon management: create, activate/deactivate
- **FR-21** Analytics dashboard: revenue, orders, top products, conversion rate
- **FR-22** Role-based access control (RBAC)

### 1.6 Non-Functional Requirements

| Category | Requirement |
|----------|-------------|
| Performance | Page load < 2 s (LCP); API response < 300 ms (p95) |
| Availability | 99.9 % uptime SLA |
| Scalability | Horizontal scaling via stateless API + managed MongoDB Atlas |
| Security | OWASP Top 10 compliance; PCI-DSS for payment data |
| SEO | Server-side rendering or pre-rendering for product/category pages |
| Accessibility | WCAG 2.1 AA |
| Mobile | Responsive; PWA-ready |
| Internationalisation | INR currency; English (extensible to Hindi) |

### 1.7 Out of Scope (v1)

- Multi-vendor marketplace
- Native mobile apps
- Subscription / recurring billing
- AI-powered recommendations

---

## 2. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                          Client Layer                           │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  React 19 SPA (Vite)                                     │  │
│  │  Redux Toolkit · React Router v7 · Axios · Bootstrap 5   │  │
│  └──────────────────────────────────────────────────────────┘  │
│                          │  HTTPS                               │
└──────────────────────────┼──────────────────────────────────────┘
                           │
                    ┌──────▼──────┐
                    │  CDN / WAF  │  (Cloudflare)
                    └──────┬──────┘
                           │
┌──────────────────────────▼──────────────────────────────────────┐
│                        API Gateway Layer                         │
│                                                                  │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  Express 5 REST API  (Node.js 20 LTS)                   │   │
│   │  • Auth middleware (JWT + cookie)                       │   │
│   │  • Rate limiter (express-rate-limit)                    │   │
│   │  • Request validation (Zod)                             │   │
│   │  • Helmet, CORS, compression                            │   │
│   └────────────────────┬────────────────────────────────────┘   │
│                        │                                         │
│   ┌────────────────────▼────────────────────────────────────┐   │
│   │               Service / Business Logic                  │   │
│   │  AuthService · ProductService · OrderService            │   │
│   │  PaymentService · EmailService · AnalyticsService       │   │
│   └────────────────────┬────────────────────────────────────┘   │
└────────────────────────┼─────────────────────────────────────────┘
                         │
          ┌──────────────┼──────────────┐
          │              │              │
   ┌──────▼──────┐  ┌────▼────┐  ┌─────▼──────┐
   │  MongoDB    │  │  Redis  │  │ Cloudinary  │
   │  (Atlas)    │  │ (cache/ │  │  (images)   │
   │  Mongoose 9 │  │  queue) │  └────────────┘
   └─────────────┘  └─────────┘
          │
   ┌──────▼──────┐  ┌────────────┐  ┌──────────────┐
   │  Razorpay / │  │  SendGrid  │  │  Sentry /    │
   │  Stripe     │  │  (email)   │  │  Datadog     │
   └─────────────┘  └────────────┘  └──────────────┘
```

### 2.1 Deployment Topology

```
GitHub Actions CI/CD
        │
        ├─── Frontend ──► Vercel (React SPA + CDN)
        │
        └─── Backend  ──► Railway / Render (Node.js container)
                               │
                               └── MongoDB Atlas (M10 cluster)
                               └── Redis Cloud (cache / sessions)
```

### 2.2 Communication Patterns

| Interaction | Protocol | Notes |
|-------------|----------|-------|
| Browser ↔ API | REST over HTTPS | JSON payloads |
| API ↔ MongoDB | Mongoose ODM | Connection pooling |
| API ↔ Redis | ioredis | Session store, rate-limit counters, cart cache |
| API ↔ Razorpay | HTTPS webhook + SDK | Verify signature server-side |
| API ↔ Cloudinary | SDK (server upload) | Signed uploads only |
| API ↔ SendGrid | HTTPS | Transactional email |

---

## 3. Low-Level Design

### 3.1 Frontend Component Hierarchy

```
App
├── Router (react-router-dom v7)
│   ├── PublicLayout
│   │   ├── NavBar
│   │   │   ├── Logo
│   │   │   ├── SearchBar
│   │   │   ├── CartIcon (badge from Redux)
│   │   │   └── AuthMenu
│   │   ├── Footer
│   │   └── <Outlet />
│   │       ├── Home
│   │       │   ├── HeroBanner (carousel)
│   │       │   ├── CategoryGrid
│   │       │   └── FeaturedProducts
│   │       ├── ProductList
│   │       │   ├── FilterSidebar (category, price range, rating)
│   │       │   ├── SortBar
│   │       │   ├── ProductCard[]
│   │       │   └── Pagination
│   │       ├── ProductDetail
│   │       │   ├── ImageGallery
│   │       │   ├── ProductInfo (variants, qty, add-to-cart)
│   │       │   └── ReviewSection
│   │       ├── Cart
│   │       ├── Checkout
│   │       │   ├── AddressStep
│   │       │   ├── ShippingStep
│   │       │   └── PaymentStep (Razorpay embed)
│   │       ├── OrderConfirmation
│   │       ├── OrderHistory
│   │       └── Profile
│   │
│   └── AdminLayout (protected: role === 'admin')
│       ├── Sidebar
│       └── <Outlet />
│           ├── Dashboard (charts: recharts)
│           ├── ProductAdmin
│           │   ├── ProductTable (search, sort, paginate)
│           │   ├── AddProduct (form + Cloudinary upload)
│           │   └── EditProduct
│           ├── OrderAdmin (status updates, invoice PDF)
│           ├── CustomerAdmin
│           └── CouponAdmin
```

### 3.2 Redux Store Design

```typescript
// Store shape
{
  auth: {
    user: User | null,
    token: string | null,
    loading: boolean,
    error: string
  },
  products: {
    list: Product[],
    selected: Product | null,
    total: number,
    page: number,
    loading: boolean,
    error: string
  },
  cart: {
    items: CartItem[],        // { product, qty, variant }
    coupon: Coupon | null,
    loading: boolean
  },
  orders: {
    list: Order[],
    selected: Order | null,
    loading: boolean,
    error: string
  },
  ui: {
    toast: { message: string, type: 'success'|'error'|'info' } | null,
    modalOpen: string | null
  }
}
```

### 3.3 Backend Module Design

```
server/
├── app.ts                  # Express app factory (no listen here)
├── server.ts               # Entry: connect DB, start HTTP server
├── config/
│   ├── env.ts              # Zod-validated env vars
│   └── db.ts               # Mongoose connect
├── middleware/
│   ├── auth.ts             # verifyJWT, requireRole
│   ├── errorHandler.ts     # Global error handler
│   ├── validate.ts         # Zod request validation factory
│   └── rateLimiter.ts
├── modules/
│   ├── auth/
│   │   ├── auth.router.ts
│   │   ├── auth.controller.ts
│   │   ├── auth.service.ts
│   │   └── auth.schema.ts  # Zod schemas
│   ├── products/
│   │   ├── product.router.ts
│   │   ├── product.controller.ts
│   │   ├── product.service.ts
│   │   └── product.schema.ts
│   ├── orders/
│   ├── cart/
│   ├── reviews/
│   ├── coupons/
│   └── analytics/
├── database/
│   ├── models/             # TypeScript interfaces
│   └── schemas/            # Mongoose schemas
└── utils/
    ├── jwt.ts
    ├── email.ts
    ├── cloudinary.ts
    └── razorpay.ts
```

### 3.4 Key Sequence Diagrams

#### Checkout Flow

```
Customer         React          Redux           API             Razorpay        MongoDB
   │               │               │              │                 │               │
   │──place order──►               │              │                 │               │
   │               │──dispatch──►  │              │                 │               │
   │               │          createOrder()       │                 │               │
   │               │               │──POST /orders►               │               │
   │               │               │              │──create order──────────────────►│
   │               │               │              │◄── orderId ────────────────────│
   │               │               │              │──initiate payment──►           │
   │               │               │              │◄── razorpay_order_id ──────────│
   │               │◄── order + razorpay_id ──────│                 │               │
   │◄── Razorpay modal ────────────│              │                 │               │
   │──pay──────────────────────────────────────────────────────────►│               │
   │◄── payment_id + signature ────────────────────────────────────│               │
   │               │──dispatch verifyPayment()──► │                 │               │
   │               │               │──POST /orders/:id/verify ─────►               │
   │               │               │              │──verify sig────►│               │
   │               │               │              │──update order PAID ────────────►│
   │               │               │◄── success ──│                 │               │
   │◄── Order Confirmed page ──────│              │                 │               │
```

---

## 4. Database Schema

### 4.1 Users

```typescript
// Collection: users
{
  _id: ObjectId,
  name: string,                         // required
  email: string,                        // unique, required
  passwordHash: string,                 // bcrypt; null for OAuth users
  googleId: string,                     // OAuth
  role: 'customer' | 'admin' | 'superadmin',  // default: 'customer'
  isVerified: boolean,                  // email verification
  verificationToken: string,
  resetPasswordToken: string,
  resetPasswordExpiry: Date,
  avatar: string,                       // Cloudinary URL
  addresses: [
    {
      _id: ObjectId,
      label: string,                    // 'Home', 'Office'
      fullName: string,
      phone: string,
      addressLine1: string,
      addressLine2: string,
      city: string,
      state: string,
      pincode: string,
      isDefault: boolean
    }
  ],
  wishlist: [ObjectId],                 // ref: products
  createdAt: Date,
  updatedAt: Date
}

// Indexes
{ email: 1 }              unique
{ googleId: 1 }           sparse
{ role: 1 }
```

### 4.2 Categories

```typescript
// Collection: categories
{
  _id: ObjectId,
  name: string,                         // 'Pom Poms', 'Designer Laces'
  slug: string,                         // unique, URL-safe
  description: string,
  image: string,                        // Cloudinary URL
  parent: ObjectId | null,              // ref: categories (sub-category support)
  isActive: boolean,
  sortOrder: number,
  createdAt: Date,
  updatedAt: Date
}

// Indexes
{ slug: 1 }       unique
{ parent: 1 }
```

### 4.3 Products

```typescript
// Collection: products
{
  _id: ObjectId,
  name: string,
  slug: string,                         // unique
  description: string,
  shortDescription: string,
  category: ObjectId,                   // ref: categories
  images: [string],                     // Cloudinary URLs (first = primary)
  variants: [
    {
      _id: ObjectId,
      color: string,
      size: string,
      sku: string,                      // unique per variant
      price: number,                    // in paise (INR)
      mrp: number,
      stock: number,
      weight: number                    // grams, for shipping calc
    }
  ],
  tags: [string],
  ratings: {
    average: number,                    // 0–5, recomputed on review save
    count: number
  },
  isFeatured: boolean,
  isActive: boolean,
  metaTitle: string,
  metaDescription: string,
  createdAt: Date,
  updatedAt: Date
}

// Indexes
{ slug: 1 }                 unique
{ category: 1 }
{ 'variants.sku': 1 }       unique, sparse
{ isFeatured: 1, isActive: 1 }
{ name: 'text', description: 'text', tags: 'text' }   // full-text search
```

### 4.4 Carts

```typescript
// Collection: carts
{
  _id: ObjectId,
  user: ObjectId,                       // ref: users; sparse (guest cart uses sessionId)
  sessionId: string,                    // for guest carts
  items: [
    {
      product: ObjectId,                // ref: products
      variantId: ObjectId,
      name: string,                     // snapshot at add time
      image: string,
      price: number,
      qty: number
    }
  ],
  coupon: ObjectId | null,              // ref: coupons
  expiresAt: Date,                      // TTL index (30 days for guest)
  createdAt: Date,
  updatedAt: Date
}

// Indexes
{ user: 1 }         sparse
{ sessionId: 1 }    sparse
{ expiresAt: 1 }    TTL index
```

### 4.5 Orders

```typescript
// Collection: orders
{
  _id: ObjectId,
  orderNumber: string,                  // 'ACI-20260418-0001', unique
  user: ObjectId,                       // ref: users
  items: [
    {
      product: ObjectId,
      variantId: ObjectId,
      name: string,                     // snapshot
      image: string,
      sku: string,
      price: number,
      qty: number,
      total: number
    }
  ],
  shippingAddress: {                    // snapshot (not a ref)
    fullName: string,
    phone: string,
    addressLine1: string,
    addressLine2: string,
    city: string,
    state: string,
    pincode: string
  },
  pricing: {
    subtotal: number,
    discount: number,
    shippingCharge: number,
    tax: number,                        // GST 18%
    total: number
  },
  coupon: {
    code: string,
    discountAmount: number
  } | null,
  payment: {
    method: 'razorpay' | 'cod',
    status: 'pending' | 'paid' | 'failed' | 'refunded',
    razorpayOrderId: string,
    razorpayPaymentId: string,
    razorpaySignature: string,
    paidAt: Date
  },
  status: 'placed' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'returned',
  statusHistory: [
    { status: string, note: string, updatedAt: Date, updatedBy: ObjectId }
  ],
  tracking: {
    carrier: string,
    trackingNumber: string,
    trackingUrl: string
  } | null,
  notes: string,
  invoiceUrl: string,                   // generated PDF on Cloudinary
  createdAt: Date,
  updatedAt: Date
}

// Indexes
{ orderNumber: 1 }    unique
{ user: 1 }
{ status: 1 }
{ 'payment.razorpayOrderId': 1 }  sparse
{ createdAt: -1 }
```

### 4.6 Reviews

```typescript
// Collection: reviews
{
  _id: ObjectId,
  product: ObjectId,                    // ref: products
  user: ObjectId,                       // ref: users
  order: ObjectId,                      // ref: orders (verified purchase)
  rating: number,                       // 1–5
  title: string,
  body: string,
  images: [string],
  isApproved: boolean,
  createdAt: Date,
  updatedAt: Date
}

// Indexes
{ product: 1, isApproved: 1 }
{ user: 1 }
{ product: 1, user: 1 }    unique (one review per product per user)
```

### 4.7 Coupons

```typescript
// Collection: coupons
{
  _id: ObjectId,
  code: string,                         // unique, uppercase
  type: 'percentage' | 'flat',
  value: number,                        // % or flat INR amount
  minOrderValue: number,
  maxDiscount: number | null,           // cap for percentage coupons
  usageLimit: number | null,            // null = unlimited
  usedCount: number,
  perUserLimit: number,
  applicableCategories: [ObjectId],     // empty = all
  expiresAt: Date | null,
  isActive: boolean,
  createdAt: Date,
  updatedAt: Date
}

// Indexes
{ code: 1 }    unique
{ isActive: 1, expiresAt: 1 }
```

---

## 5. API Endpoints

Base URL: `https://api.artecraftindia.com/api/v1`

All protected routes require `Authorization: Bearer <token>` header.  
Admin routes additionally require `role: admin | superadmin`.

### 5.1 Auth

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/auth/register` | Public | Register with email + password |
| POST | `/auth/login` | Public | Login, returns JWT |
| POST | `/auth/logout` | Customer | Invalidate refresh token |
| POST | `/auth/refresh` | Public | Exchange refresh token for new access token |
| GET | `/auth/verify-email/:token` | Public | Verify email address |
| POST | `/auth/forgot-password` | Public | Send reset link |
| POST | `/auth/reset-password/:token` | Public | Reset password |
| GET | `/auth/google` | Public | Initiate Google OAuth |
| GET | `/auth/google/callback` | Public | OAuth callback |
| GET | `/auth/me` | Customer | Get current user profile |
| PUT | `/auth/me` | Customer | Update profile |
| PUT | `/auth/me/password` | Customer | Change password |

### 5.2 Products

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/products` | Public | List products (filter, sort, paginate, search) |
| GET | `/products/featured` | Public | Featured products (homepage) |
| GET | `/products/:slug` | Public | Product detail by slug |
| POST | `/products` | Admin | Create product |
| PUT | `/products/:id` | Admin | Update product |
| DELETE | `/products/:id` | Admin | Soft-delete product |
| POST | `/products/:id/images` | Admin | Upload images to Cloudinary |
| DELETE | `/products/:id/images/:imageId` | Admin | Remove image |

**GET /products — Query Parameters:**

```
?category=<slug>
&search=<text>        full-text search
&minPrice=<number>
&maxPrice=<number>
&rating=<1-5>
&sort=price_asc | price_desc | newest | rating
&page=<number>        default: 1
&limit=<number>       default: 20, max: 100
```

### 5.3 Categories

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/categories` | Public | List all active categories |
| GET | `/categories/:slug` | Public | Category detail |
| POST | `/categories` | Admin | Create category |
| PUT | `/categories/:id` | Admin | Update category |
| DELETE | `/categories/:id` | Admin | Delete category |

### 5.4 Cart

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/cart` | Customer | Get current cart |
| POST | `/cart/items` | Customer | Add item `{ productId, variantId, qty }` |
| PUT | `/cart/items/:itemId` | Customer | Update qty |
| DELETE | `/cart/items/:itemId` | Customer | Remove item |
| DELETE | `/cart` | Customer | Clear cart |
| POST | `/cart/coupon` | Customer | Apply coupon `{ code }` |
| DELETE | `/cart/coupon` | Customer | Remove coupon |

### 5.5 Orders

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/orders` | Customer | Place order, returns Razorpay order ID |
| POST | `/orders/:id/verify` | Customer | Verify Razorpay payment signature |
| GET | `/orders/my` | Customer | Customer's order history |
| GET | `/orders/my/:id` | Customer | Order detail |
| POST | `/orders/:id/cancel` | Customer | Cancel order (if status ≤ confirmed) |
| GET | `/orders` | Admin | List all orders (filter by status, date) |
| GET | `/orders/:id` | Admin | Order detail |
| PUT | `/orders/:id/status` | Admin | Update order status + optional note |
| PUT | `/orders/:id/tracking` | Admin | Set tracking info |
| GET | `/orders/:id/invoice` | Admin | Download invoice PDF |

### 5.6 Reviews

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/products/:id/reviews` | Public | List approved reviews (paginated) |
| POST | `/products/:id/reviews` | Customer | Create review (verified purchase check) |
| PUT | `/reviews/:id` | Customer | Update own review |
| DELETE | `/reviews/:id` | Customer | Delete own review |
| PUT | `/reviews/:id/approve` | Admin | Approve / reject review |

### 5.7 Users (Admin)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/users` | Admin | List users (search, filter by role) |
| GET | `/users/:id` | Admin | User detail |
| PUT | `/users/:id` | Admin | Update user (role, ban status) |
| DELETE | `/users/:id` | SuperAdmin | Delete user |

### 5.8 Coupons (Admin)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/coupons` | Admin | List coupons |
| POST | `/coupons` | Admin | Create coupon |
| PUT | `/coupons/:id` | Admin | Update coupon |
| DELETE | `/coupons/:id` | Admin | Delete coupon |
| POST | `/coupons/validate` | Customer | Validate coupon `{ code, cartTotal }` |

### 5.9 Analytics (Admin)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/analytics/summary` | Admin | Revenue, orders, customers (date range) |
| GET | `/analytics/top-products` | Admin | Best-selling products |
| GET | `/analytics/sales-chart` | Admin | Daily/weekly/monthly sales series |
| GET | `/analytics/stock-alerts` | Admin | Products with stock < threshold |

### 5.10 Webhooks

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/webhooks/razorpay` | HMAC sig | Payment events from Razorpay |

### 5.11 Standard Response Envelopes

**Success:**
```json
{
  "success": true,
  "data": { ... },
  "meta": { "page": 1, "total": 120, "limit": 20 }
}
```

**Error:**
```json
{
  "success": false,
  "error": {
    "code": "PRODUCT_NOT_FOUND",
    "message": "No product found with the given identifier.",
    "details": []
  }
}
```

---

## 6. Folder Structure

```
artecraftindia/
├── client/                             # React frontend
│   ├── public/
│   │   ├── index.html
│   │   └── favicon.ico
│   ├── src/
│   │   ├── assets/                     # Static images, fonts
│   │   ├── components/                 # Shared/generic components
│   │   │   ├── ui/                     # Button, Input, Modal, Badge, Toast
│   │   │   ├── layout/
│   │   │   │   ├── NavBar.tsx
│   │   │   │   ├── Footer.tsx
│   │   │   │   └── Spinner.tsx
│   │   │   └── guards/
│   │   │       ├── AuthGuard.tsx       # Redirect if not logged in
│   │   │       └── AdminGuard.tsx      # Redirect if not admin
│   │   ├── modules/
│   │   │   ├── home/
│   │   │   │   ├── Home.tsx
│   │   │   │   ├── HeroBanner.tsx
│   │   │   │   └── CategoryGrid.tsx
│   │   │   ├── products/
│   │   │   │   ├── ProductList.tsx
│   │   │   │   ├── ProductCard.tsx
│   │   │   │   ├── ProductDetail.tsx
│   │   │   │   ├── FilterSidebar.tsx
│   │   │   │   └── ImageGallery.tsx
│   │   │   ├── cart/
│   │   │   │   └── Cart.tsx
│   │   │   ├── checkout/
│   │   │   │   ├── Checkout.tsx
│   │   │   │   ├── AddressStep.tsx
│   │   │   │   ├── ShippingStep.tsx
│   │   │   │   └── PaymentStep.tsx
│   │   │   ├── orders/
│   │   │   │   ├── OrderHistory.tsx
│   │   │   │   └── OrderDetail.tsx
│   │   │   ├── auth/
│   │   │   │   ├── Login.tsx
│   │   │   │   ├── Register.tsx
│   │   │   │   └── ForgotPassword.tsx
│   │   │   ├── profile/
│   │   │   │   └── Profile.tsx
│   │   │   └── admin/
│   │   │       ├── Dashboard.tsx
│   │   │       ├── ProductAdmin.tsx
│   │   │       ├── OrderAdmin.tsx
│   │   │       ├── CustomerAdmin.tsx
│   │   │       └── CouponAdmin.tsx
│   │   ├── redux/
│   │   │   ├── store.ts
│   │   │   ├── rootReducer.ts
│   │   │   ├── hooks.ts                # Typed useAppDispatch / useAppSelector
│   │   │   └── slices/
│   │   │       ├── authSlice.ts
│   │   │       ├── productSlice.ts
│   │   │       ├── cartSlice.ts
│   │   │       └── orderSlice.ts
│   │   ├── services/                   # Axios instances + API call helpers
│   │   │   ├── api.ts                  # Axios base instance with interceptors
│   │   │   ├── authService.ts
│   │   │   ├── productService.ts
│   │   │   ├── cartService.ts
│   │   │   └── orderService.ts
│   │   ├── hooks/                      # Custom React hooks
│   │   │   ├── useDebounce.ts
│   │   │   └── useIntersectionObserver.ts
│   │   ├── utils/
│   │   │   ├── currency.ts             # formatINR(paise)
│   │   │   └── validators.ts
│   │   ├── types/
│   │   │   └── index.ts                # Shared TypeScript interfaces
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
│
├── server/                             # Express backend
│   ├── src/
│   │   ├── app.ts
│   │   ├── server.ts
│   │   ├── config/
│   │   │   ├── env.ts
│   │   │   └── db.ts
│   │   ├── middleware/
│   │   │   ├── auth.ts
│   │   │   ├── validate.ts
│   │   │   ├── errorHandler.ts
│   │   │   └── rateLimiter.ts
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   │   ├── auth.router.ts
│   │   │   │   ├── auth.controller.ts
│   │   │   │   ├── auth.service.ts
│   │   │   │   └── auth.schema.ts
│   │   │   ├── products/
│   │   │   │   ├── product.router.ts
│   │   │   │   ├── product.controller.ts
│   │   │   │   ├── product.service.ts
│   │   │   │   └── product.schema.ts
│   │   │   ├── categories/
│   │   │   ├── cart/
│   │   │   ├── orders/
│   │   │   ├── reviews/
│   │   │   ├── coupons/
│   │   │   ├── users/
│   │   │   └── analytics/
│   │   ├── database/
│   │   │   ├── schemas/
│   │   │   │   ├── user.schema.ts
│   │   │   │   ├── product.schema.ts
│   │   │   │   ├── category.schema.ts
│   │   │   │   ├── cart.schema.ts
│   │   │   │   ├── order.schema.ts
│   │   │   │   ├── review.schema.ts
│   │   │   │   └── coupon.schema.ts
│   │   │   └── models/
│   │   │       └── index.ts            # Export all Mongoose models
│   │   └── utils/
│   │       ├── jwt.ts
│   │       ├── email.ts
│   │       ├── cloudinary.ts
│   │       ├── razorpay.ts
│   │       └── pdfGenerator.ts
│   ├── .env
│   ├── package.json
│   └── tsconfig.json
│
├── docs/
│   └── specs/
│       └── artecraftindia-system-spec.md
│
├── .github/
│   └── workflows/
│       ├── ci.yml                      # Lint + test on PR
│       └── deploy.yml                  # Deploy on merge to main
│
└── README.md
```

---

## 7. Security Considerations

### 7.1 Authentication & Session Management

| Control | Implementation |
|---------|---------------|
| Password hashing | bcrypt with cost factor 12 |
| JWT access token | Short-lived (15 min), signed with RS256 |
| JWT refresh token | Long-lived (7 days), stored as HttpOnly, Secure, SameSite=Strict cookie |
| Token rotation | New refresh token issued on each refresh; old one invalidated (Redis blocklist) |
| Email verification | Cryptographically random token (crypto.randomBytes), expires 24 h |
| Password reset | Same as above, single-use, expires 1 h |
| OAuth | Server-side flow only; state param CSRF protection |
| Session fixation | Regenerate session ID on privilege escalation |

### 7.2 Authorisation

- Role hierarchy enforced server-side via middleware — never trust client-sent role claims.
- Resource ownership checks: customers can only access their own orders, cart, reviews.
- Admin actions log the acting user ID in `statusHistory` / audit trails.

### 7.3 Input Validation & Injection Prevention

| Threat | Mitigation |
|--------|-----------|
| NoSQL Injection | Zod schema validation strips unknown fields; use Mongoose typed queries (no `$where`) |
| XSS | React escapes output by default; DOMPurify for any dangerouslySetInnerHTML; Content-Security-Policy header |
| SQL Injection | N/A (MongoDB); Mongoose query builder prevents raw string interpolation |
| Path Traversal | Validate file names before Cloudinary upload |
| Mass Assignment | Whitelist allowed fields in each update endpoint |

### 7.4 Transport Security

- TLS 1.2+ enforced at CDN (Cloudflare) and load balancer.
- HSTS header with `max-age=31536000; includeSubDomains`.
- All cookies: `Secure; HttpOnly; SameSite=Strict`.
- API responds with `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`.

### 7.5 Rate Limiting & DoS Protection

```
Global:           100 req / 15 min per IP
Auth endpoints:   10 req / 15 min per IP  (prevent brute-force)
Payment verify:   5 req / min per user
Webhooks:         IP allowlist (Razorpay IPs only)
```

- Cloudflare WAF rules block known bad actors at edge.
- `express-rate-limit` + Redis store for distributed rate limiting.

### 7.6 Payment Security

- Razorpay order is created server-side; amount is never trusted from the client.
- Payment signature verified server-side using HMAC-SHA256 before order is marked `paid`.
- Raw Razorpay webhook payload verified with `X-Razorpay-Signature` header before processing.
- No raw card data touches the server (PCI-DSS SAQ A eligible).

### 7.7 File Upload Security

- Uploads go directly to Cloudinary via signed upload URLs — never stored on the API server.
- Allowed MIME types: `image/jpeg`, `image/png`, `image/webp`.
- Max file size: 5 MB enforced both client-side and via Cloudinary upload preset.
- Cloudinary auto-strips EXIF metadata.

### 7.8 Dependency Security

- `npm audit` runs in CI; builds fail on high/critical vulnerabilities.
- Dependabot enabled for automated dependency PRs.
- `.npmrc` set to `package-lock=true`; lock file committed.
- Production images built from `node:20-alpine` minimal base.

### 7.9 Secrets Management

- No secrets in source code or logs.
- `.env` files git-ignored; `.env.example` committed with placeholder values.
- Production secrets managed via Railway / Render environment variable vault.
- JWT private key stored as PEM in environment variable (not file).
- Secrets rotation procedure documented and tested quarterly.

### 7.10 Logging & Monitoring

- Structured JSON logs (pino) — no PII (email, phone, payment IDs) in log bodies.
- Sentry for error tracking (frontend + backend).
- Datadog APM for latency monitoring and alerting.
- Failed login attempts and password reset requests logged with IP for forensics.
- Audit log collection: admin actions (product changes, order updates, user bans).

### 7.11 GDPR / Data Privacy

- Users can download their data (GET `/auth/me/export`) and request deletion (DELETE `/auth/me`).
- Soft-delete users: anonymise PII fields rather than hard-delete to preserve order history integrity.
- Cookie consent banner before setting any non-essential cookies.
- Privacy Policy and Terms linked in footer and during registration.

---

*End of Specification — Arte Craft India v1.0*
