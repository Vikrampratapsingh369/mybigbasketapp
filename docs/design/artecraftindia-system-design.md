# Arte Craft India — System Design Document

**Version:** 1.0  
**Date:** 2026-04-18  
**Author:** Vikram Pratap Singh  
**Based on Spec:** `docs/specs/artecraftindia-system-spec.md v1.0`  
**Stack:** React 19 · Express 5 · MongoDB (Mongoose 9) · Redis · Cloudinary · Razorpay

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Architecture Deep Dive](#2-architecture-deep-dive)
3. [Frontend Design](#3-frontend-design)
4. [Backend Design](#4-backend-design)
5. [Data Layer Design](#5-data-layer-design)
6. [Caching Strategy](#6-caching-strategy)
7. [Authentication & Authorisation Flow](#7-authentication--authorisation-flow)
8. [Payment Integration Design](#8-payment-integration-design)
9. [File Upload Pipeline](#9-file-upload-pipeline)
10. [Email Notification System](#10-email-notification-system)
11. [Search Design](#11-search-design)
12. [Analytics Pipeline](#12-analytics-pipeline)
13. [Error Handling Strategy](#13-error-handling-strategy)
14. [Testing Strategy](#14-testing-strategy)
15. [CI/CD Pipeline](#15-cicd-pipeline)
16. [Scalability & Performance Design](#16-scalability--performance-design)
17. [Observability & Monitoring](#17-observability--monitoring)
18. [Disaster Recovery & Backup](#18-disaster-recovery--backup)
19. [Environment Configuration](#19-environment-configuration)
20. [Third-Party Integrations](#20-third-party-integrations)
21. [Design Decisions & Trade-offs](#21-design-decisions--trade-offs)

---

## 1. System Overview

### 1.1 Purpose

This document translates the Arte Craft India PRD and specification into concrete implementation decisions. It describes **how** every subsystem is built — data flows, module boundaries, state machines, caching layers, and deployment topology — so that any engineer can begin implementation with unambiguous guidance.

### 1.2 System Context Diagram

```
                        ┌──────────────────────┐
                        │   External Users      │
                        │  (Browser / Mobile)   │
                        └──────────┬───────────┘
                                   │ HTTPS
                        ┌──────────▼───────────┐
                        │   Cloudflare (CDN +   │
                        │   WAF + DDoS shield)  │
                        └──────┬────────┬───────┘
                               │        │
              ┌────────────────▼──┐  ┌──▼────────────────────┐
              │  Vercel CDN Edge  │  │  Railway (API Server)  │
              │  React 19 SPA     │  │  Express 5 / Node 20   │
              │  Static assets    │  │  Port 5000             │
              └───────────────────┘  └──┬──────────┬──────────┘
                                        │          │
                          ┌─────────────▼──┐  ┌───▼──────────┐
                          │  MongoDB Atlas  │  │  Redis Cloud │
                          │  M10 cluster   │  │  (cache +    │
                          │  3-node replica│  │   sessions)  │
                          └────────────────┘  └──────────────┘
                                        │
              ┌─────────────────────────┼────────────────────────┐
              │                         │                         │
    ┌─────────▼────────┐  ┌────────────▼──────┐  ┌──────────────▼──┐
    │  Cloudinary      │  │  Razorpay          │  │  SendGrid        │
    │  (images/PDFs)   │  │  (payments)        │  │  (transactional  │
    └──────────────────┘  └───────────────────┘  │   email)         │
                                                  └─────────────────┘
              ┌──────────────┐   ┌───────────────┐
              │  Sentry      │   │  Datadog APM  │
              │  (errors)    │   │  (metrics)    │
              └──────────────┘   └───────────────┘
```

### 1.3 Key Design Principles

| Principle | Application |
|-----------|-------------|
| Stateless API | All session state in Redis; API instances are identical and interchangeable |
| Fail-fast validation | Zod validates every request at the router boundary before business logic runs |
| Optimistic UI | Cart and wishlist updates applied immediately in Redux, rolled back on API error |
| Idempotency | Payment verification and webhook handlers are idempotent (safe to retry) |
| Immutable order snapshots | Product name/price copied into order at checkout time; never references live product |
| Separation of concerns | Controller (HTTP) → Service (business logic) → Repository (DB) — no Mongoose calls in controllers |

---

## 2. Architecture Deep Dive

### 2.1 Request Lifecycle

```
Browser
  │
  │ 1. HTTPS request
  ▼
Cloudflare WAF
  │ 2. Threat check, rate-limit at edge, TLS termination
  ▼
Vercel Edge (static) ──OR── Railway (API)
  │                               │
  │ (SPA assets served            │ 3. express middleware stack:
  │  from CDN for <2ms)           │    helmet → cors → compression
  │                               │    → rateLimiter → bodyParser
  │                               │    → verifyJWT (if protected)
  │                               │
  │                               │ 4. Router → Controller
  │                               │    (Zod validation)
  │                               │
  │                               │ 5. Service layer
  │                               │    (business logic + Redis cache check)
  │                               │
  │                               │ 6. Repository (Mongoose query)
  │                               │
  │                               │ 7. Response serialisation
  │                               │    → JSON envelope
  ◄───────────────────────────────┘
  8. React updates Redux store
  9. Component re-renders
```

### 2.2 Middleware Stack (Express)

```typescript
// Execution order in app.ts
app.use(helmet())                    // Security headers
app.use(cors(corsOptions))           // CORS whitelist
app.use(compression())               // gzip responses
app.use(express.json({ limit: '10kb' }))
app.use(cookieParser())
app.use(requestLogger)               // pino-http — logs method, path, statusCode, ms

// Routes
app.use('/api/v1/auth',     globalRateLimiter, authRouter)
app.use('/api/v1/products', productRouter)
app.use('/api/v1/cart',     verifyJWT, cartRouter)
app.use('/api/v1/orders',   verifyJWT, orderRouter)
app.use('/api/v1/reviews',  reviewRouter)
app.use('/api/v1/users',    verifyJWT, requireRole('admin'), userRouter)
app.use('/api/v1/coupons',  couponRouter)
app.use('/api/v1/analytics',verifyJWT, requireRole('admin'), analyticsRouter)
app.use('/webhooks',        webhookRouter)    // raw body parser for sig verification

// Must be last
app.use(notFoundHandler)
app.use(globalErrorHandler)
```

### 2.3 Environment Tiers

| Tier | Frontend | Backend | Database | Purpose |
|------|----------|---------|----------|---------|
| Local | `localhost:3000` (Vite) | `localhost:5000` | MongoDB local | Development |
| Staging | Vercel preview URL | Railway staging service | Atlas M0 (free) | Integration testing |
| Production | `artecraftindia.com` (Vercel) | `api.artecraftindia.com` (Railway) | Atlas M10 | Live traffic |

---

## 3. Frontend Design

### 3.1 Routing Architecture

```typescript
// App.tsx — route structure
<BrowserRouter>
  <Routes>
    {/* Public routes */}
    <Route element={<PublicLayout />}>
      <Route path="/"                   element={<Home />} />
      <Route path="/products"           element={<ProductList />} />
      <Route path="/products/:slug"     element={<ProductDetail />} />
      <Route path="/login"              element={<Login />} />
      <Route path="/register"           element={<Register />} />
      <Route path="/forgot-password"    element={<ForgotPassword />} />
      <Route path="/verify-email/:token" element={<VerifyEmail />} />
    </Route>

    {/* Protected customer routes */}
    <Route element={<AuthGuard><PublicLayout /></AuthGuard>}>
      <Route path="/cart"               element={<Cart />} />
      <Route path="/checkout"           element={<Checkout />} />
      <Route path="/order-confirmation/:id" element={<OrderConfirmation />} />
      <Route path="/orders"             element={<OrderHistory />} />
      <Route path="/orders/:id"         element={<OrderDetail />} />
      <Route path="/profile"            element={<Profile />} />
    </Route>

    {/* Admin routes */}
    <Route element={<AdminGuard><AdminLayout /></AdminGuard>}>
      <Route path="/admin"              element={<Navigate to="/admin/dashboard" />} />
      <Route path="/admin/dashboard"    element={<Dashboard />} />
      <Route path="/admin/products"     element={<ProductAdmin />} />
      <Route path="/admin/products/add" element={<AddProduct />} />
      <Route path="/admin/products/:id" element={<EditProduct />} />
      <Route path="/admin/orders"       element={<OrderAdmin />} />
      <Route path="/admin/customers"    element={<CustomerAdmin />} />
      <Route path="/admin/coupons"      element={<CouponAdmin />} />
    </Route>

    <Route path="*" element={<NotFound />} />
  </Routes>
</BrowserRouter>
```

### 3.2 Redux Slice Design

Each slice follows the same pattern: `createAsyncThunk` for API calls, `createSlice` for reducers.

```typescript
// redux/slices/productSlice.ts
import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import * as productService from '../../services/productService';

// Thunks
export const fetchProducts = createAsyncThunk(
  'products/fetchAll',
  async (params: ProductQueryParams, { rejectWithValue }) => {
    try {
      return await productService.getProducts(params);
    } catch (err: any) {
      return rejectWithValue(err.response?.data?.error?.message ?? 'Unknown error');
    }
  }
);

export const fetchProductBySlug = createAsyncThunk(
  'products/fetchOne',
  async (slug: string, { rejectWithValue }) => { ... }
);

// Slice
const productSlice = createSlice({
  name: 'products',
  initialState: {
    list: [] as Product[],
    selected: null as Product | null,
    total: 0,
    page: 1,
    loading: false,
    error: ''
  },
  reducers: {
    clearSelected: (state) => { state.selected = null; }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchProducts.pending,   (state) => { state.loading = true; state.error = ''; })
      .addCase(fetchProducts.fulfilled, (state, action) => {
        state.loading = false;
        state.list    = action.payload.products;
        state.total   = action.payload.total;
        state.page    = action.payload.page;
      })
      .addCase(fetchProducts.rejected,  (state, action) => {
        state.loading = false;
        state.error   = action.payload as string;
      });
  }
});
```

### 3.3 Typed Hooks

```typescript
// redux/hooks.ts — use these everywhere instead of plain useDispatch/useSelector
import { useDispatch, useSelector, TypedUseSelectorHook } from 'react-redux';
import type { RootState, AppDispatch } from './store';

export const useAppDispatch = () => useDispatch<AppDispatch>();
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;
```

### 3.4 Axios Instance & Interceptors

```typescript
// services/api.ts
import axios from 'axios';
import { store } from '../redux/store';
import { refreshToken, logout } from '../redux/slices/authSlice';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: 10_000,
  withCredentials: true,          // sends refresh token cookie
});

// Attach access token to every request
api.interceptors.request.use((config) => {
  const token = store.getState().auth.token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto-refresh on 401, retry once
let isRefreshing = false;
let failedQueue: Array<{ resolve: Function; reject: Function }> = [];

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          original.headers.Authorization = `Bearer ${token}`;
          return api(original);
        });
      }
      isRefreshing = true;
      try {
        const newToken = await store.dispatch(refreshToken()).unwrap();
        failedQueue.forEach(({ resolve }) => resolve(newToken));
        failedQueue = [];
        return api(original);
      } catch {
        failedQueue.forEach(({ reject }) => reject(error));
        store.dispatch(logout());
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  }
);

export default api;
```

### 3.5 Checkout State Machine

The checkout page is a multi-step wizard managed as a local state machine:

```
                    ┌──────────────────┐
                    │  IDLE (Cart)     │
                    └────────┬─────────┘
                             │ user clicks Checkout
                    ┌────────▼─────────┐
                    │  ADDRESS         │◄──── user goes back
                    │  (select/add)    │
                    └────────┬─────────┘
                             │ continue
                    ┌────────▼─────────┐
                    │  SHIPPING        │◄──── user goes back
                    │  (select method) │
                    └────────┬─────────┘
                             │ continue
                    ┌────────▼─────────┐
                    │  PAYMENT         │
                    │  (Razorpay modal)│
                    └────────┬─────────┘
                             │ payment success
                    ┌────────▼─────────┐
                    │  CONFIRMING      │ (POST /orders/:id/verify)
                    └────────┬─────────┘
                             │ verified
                    ┌────────▼─────────┐
                    │  CONFIRMED       │ (redirect → /order-confirmation)
                    └──────────────────┘

              [Any step can transition to PAYMENT_FAILED → PAYMENT step]
```

### 3.6 Performance Optimisations

| Technique | Where Applied |
|-----------|--------------|
| `React.lazy` + `Suspense` | All route-level components (code split by route) |
| `useMemo` | FilterSidebar — memoises derived filter options |
| `useCallback` | Event handlers in ProductCard to avoid re-renders in long lists |
| Intersection Observer | ProductList — infinite scroll / lazy-load next page |
| Image lazy loading | `loading="lazy"` on all `<img>` + Cloudinary auto-format/auto-quality |
| Debounce | SearchBar — 300 ms debounce before dispatching search thunk |
| `React.memo` | ProductCard — skips re-render if product prop unchanged |
| Bundle analysis | `rollup-plugin-visualizer` in Vite config; target < 200 kB initial JS |

---

## 4. Backend Design

### 4.1 Module Internal Structure

Every backend module follows the same four-file pattern:

```
module/
├── module.router.ts      # Route definitions + middleware wiring
├── module.controller.ts  # HTTP concern only: parse req, call service, send res
├── module.service.ts     # Business logic: orchestrates DB + external calls
└── module.schema.ts      # Zod schemas for request validation
```

**Controller responsibility (HTTP only):**
```typescript
// products/product.controller.ts
export const getProducts = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = GetProductsSchema.parse(req.query);   // validated
    const result = await productService.getProducts(query);
    res.json({ success: true, data: result.products, meta: result.meta });
  } catch (err) {
    next(err);   // delegate to global error handler
  }
};
```

**Service responsibility (business logic):**
```typescript
// products/product.service.ts
export const getProducts = async (query: GetProductsQuery) => {
  const cacheKey = `products:list:${JSON.stringify(query)}`;
  const cached = await redis.get(cacheKey);
  if (cached) return JSON.parse(cached);

  const filter = buildMongoFilter(query);
  const [products, total] = await Promise.all([
    Product.find(filter).sort(buildSort(query.sort)).skip(skip).limit(limit).lean(),
    Product.countDocuments(filter)
  ]);

  const result = { products, meta: { page, limit, total } };
  await redis.setex(cacheKey, 300, JSON.stringify(result));  // 5-min cache
  return result;
};
```

### 4.2 Global Error Handler

```typescript
// middleware/errorHandler.ts
interface AppError extends Error {
  statusCode?: number;
  code?: string;
  isOperational?: boolean;
}

export const globalErrorHandler = (
  err: AppError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const statusCode = err.statusCode ?? 500;
  const isOperational = err.isOperational ?? false;

  // Log unexpected errors to Sentry
  if (!isOperational) Sentry.captureException(err);

  // Zod validation error
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed.',
        details: err.errors.map(e => ({ field: e.path.join('.'), message: e.message }))
      }
    });
  }

  // Mongoose duplicate key
  if ((err as any).code === 11000) {
    const field = Object.keys((err as any).keyValue)[0];
    return res.status(409).json({
      success: false,
      error: { code: 'DUPLICATE_KEY', message: `${field} already exists.`, details: [] }
    });
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code: err.code ?? 'INTERNAL_ERROR',
      message: isOperational ? err.message : 'An unexpected error occurred.',
      details: []
    }
  });
};
```

### 4.3 Operational Error Class

```typescript
// utils/AppError.ts
export class AppError extends Error {
  constructor(
    public message: string,
    public statusCode: number,
    public code: string
  ) {
    super(message);
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
  isOperational: boolean;
}

// Usage in service:
throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
```

### 4.4 Request Validation Factory

```typescript
// middleware/validate.ts
import { AnyZodObject, ZodError } from 'zod';

export const validate = (schema: AnyZodObject) =>
  (req: Request, res: Response, next: NextFunction) => {
    try {
      schema.parse({
        body:   req.body,
        query:  req.query,
        params: req.params
      });
      next();
    } catch (err) {
      next(err);
    }
  };

// Usage in router:
router.post('/', verifyJWT, requireRole('admin'), validate(CreateProductSchema), createProduct);
```

### 4.5 Order State Machine (Backend)

```
placed ──► confirmed ──► processing ──► shipped ──► delivered
  │              │              │
  └──► cancelled ◄──────────────┘         returned (from delivered)
```

Rules enforced in `OrderService.updateStatus()`:

| From | Allowed Transitions | Actor |
|------|-------------------|-------|
| `placed` | `confirmed`, `cancelled` | Admin |
| `confirmed` | `processing`, `cancelled` | Admin |
| `processing` | `shipped`, `cancelled` | Admin |
| `shipped` | `delivered` | Admin / Webhook |
| `delivered` | `returned` | Admin |
| `cancelled` | — (terminal) | — |
| `returned` | — (terminal) | — |

Customer can cancel only when status is `placed` or `confirmed`.

### 4.6 Inventory Management Design

Stock deduction uses MongoDB transactions to prevent overselling:

```typescript
// order.service.ts — stock deduction inside a session
const session = await mongoose.startSession();
session.startTransaction();
try {
  for (const item of orderItems) {
    const result = await Product.findOneAndUpdate(
      {
        _id: item.product,
        'variants._id': item.variantId,
        'variants.stock': { $gte: item.qty }   // atomic check-and-decrement
      },
      { $inc: { 'variants.$.stock': -item.qty } },
      { session, new: true }
    );
    if (!result) throw new AppError(`Insufficient stock for ${item.name}`, 400, 'OUT_OF_STOCK');
  }
  const order = await Order.create([orderData], { session });
  await Cart.deleteOne({ user: userId }, { session });
  await session.commitTransaction();
  return order[0];
} catch (err) {
  await session.abortTransaction();
  throw err;
} finally {
  session.endSession();
}
```

---

## 5. Data Layer Design

### 5.1 Mongoose Connection Management

```typescript
// config/db.ts
import mongoose from 'mongoose';
import { env } from './env';

let isConnected = false;

export const connectDB = async () => {
  if (isConnected) return;

  mongoose.set('strictQuery', true);

  await mongoose.connect(env.MONGO_URI, {
    maxPoolSize: 10,         // max concurrent connections
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45_000,
    family: 4                // IPv4 only (avoids DNS delay on some hosts)
  });

  isConnected = true;
  console.log('MongoDB connected');

  mongoose.connection.on('disconnected', () => {
    isConnected = false;
    console.warn('MongoDB disconnected — reconnecting...');
  });
};
```

### 5.2 Lean Queries & Projection

All list endpoints use `.lean()` (plain JS objects, no Mongoose overhead) and explicit field projection:

```typescript
// Never return passwordHash, verificationToken, resetPasswordToken
const users = await User
  .find(filter)
  .select('-passwordHash -verificationToken -resetPasswordToken -resetPasswordExpiry')
  .lean();
```

### 5.3 Pagination Pattern

```typescript
// Consistent pagination across all list endpoints
export const paginate = (page: number, limit: number) => ({
  skip: (page - 1) * limit,
  limit: Math.min(limit, 100)    // enforce max 100
});

// Usage
const { skip, limit } = paginate(query.page, query.limit);
const [items, total] = await Promise.all([
  Model.find(filter).skip(skip).limit(limit).lean(),
  Model.countDocuments(filter)
]);
return {
  items,
  meta: { page: query.page, limit, total, pages: Math.ceil(total / limit) }
};
```

### 5.4 MongoDB Aggregation — Analytics

```typescript
// analytics/analytics.service.ts — daily revenue chart
export const getSalesChart = async (from: Date, to: Date, granularity: 'day' | 'week' | 'month') => {
  return Order.aggregate([
    {
      $match: {
        createdAt: { $gte: from, $lte: to },
        'payment.status': 'paid'
      }
    },
    {
      $group: {
        _id: {
          $dateTrunc: { date: '$createdAt', unit: granularity }
        },
        revenue:    { $sum: '$pricing.total' },
        orderCount: { $sum: 1 }
      }
    },
    { $sort: { '_id': 1 } },
    {
      $project: {
        _id: 0,
        date:       '$_id',
        revenue:    1,
        orderCount: 1
      }
    }
  ]);
};
```

### 5.5 Rating Recalculation

Triggered after every review approval via a Mongoose post-save hook:

```typescript
// schemas/review.schema.ts
reviewSchema.post('save', async function () {
  if (!this.isApproved) return;
  const stats = await Review.aggregate([
    { $match: { product: this.product, isApproved: true } },
    { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }
  ]);
  const { avg = 0, count = 0 } = stats[0] ?? {};
  await Product.findByIdAndUpdate(this.product, {
    'ratings.average': Math.round(avg * 10) / 10,
    'ratings.count': count
  });
});
```

---

## 6. Caching Strategy

### 6.1 Cache Layer Map

| Data | Key Pattern | TTL | Invalidation Trigger |
|------|------------|-----|---------------------|
| Product list (filtered) | `products:list:<hash(query)>` | 5 min | Product created/updated/deleted |
| Product detail | `products:detail:<slug>` | 10 min | Product updated |
| Category list | `categories:all` | 30 min | Category created/updated/deleted |
| Featured products | `products:featured` | 15 min | Product isFeatured toggled |
| Cart (logged-in user) | `cart:<userId>` | 1 h | Cart item added/removed/updated |
| User session | `session:<userId>` | 15 min access / 7 d refresh | Logout, password change |
| Analytics summary | `analytics:summary:<from>:<to>` | 1 h | Manual invalidation or TTL |
| Rate limit counters | `ratelimit:<ip>` | 15 min window | Auto-expires |

### 6.2 Cache Invalidation Pattern

```typescript
// utils/cache.ts
export const invalidateByPattern = async (pattern: string) => {
  const keys = await redis.keys(pattern);
  if (keys.length > 0) await redis.del(...keys);
};

// In product.service.ts after update:
await invalidateByPattern(`products:list:*`);
await redis.del(`products:detail:${product.slug}`);
if (product.isFeatured) await redis.del('products:featured');
```

### 6.3 Redis Data Structures Used

| Use Case | Redis Structure | Reason |
|----------|----------------|--------|
| Cached API responses | String (JSON) | Simple get/set/expire |
| Refresh token blocklist | Set with TTL | O(1) membership check |
| Rate limit counters | String + INCR | Atomic increment |
| Cart (hot path) | String (JSON) | Full cart serialised |
| Online user count (future) | HyperLogLog | Approximate cardinality |

---

## 7. Authentication & Authorisation Flow

### 7.1 JWT Token Design

```
Access Token (RS256, 15 min)
Header:  { alg: "RS256", typ: "JWT" }
Payload: {
  sub:   "<userId>",
  role:  "customer" | "admin" | "superadmin",
  iat:   <timestamp>,
  exp:   <timestamp + 900>
}
Signed with: RSA private key (2048-bit)

Refresh Token (opaque, 64-byte random hex)
Stored in: Redis hash  key=<token>  value=<userId>  TTL=604800s
Sent via:  HttpOnly Secure SameSite=Strict cookie
```

### 7.2 Login Sequence

```
Client                      API                       Redis           MongoDB
  │                          │                           │               │
  │── POST /auth/login ──────►                           │               │
  │   { email, password }    │                           │               │
  │                          │── findOne({ email }) ─────────────────────►
  │                          │◄── user doc ──────────────────────────────│
  │                          │── bcrypt.compare() ───────────────────────┤
  │                          │                           │               │
  │                          │── SET session:<userId> ──►│               │
  │                          │── SET refresh:<token> ───►│               │
  │                          │                           │               │
  │◄── 200 { accessToken } ──│                           │               │
  │    Set-Cookie: refresh=<token>; HttpOnly              │               │
```

### 7.3 Token Refresh Sequence

```
Client                      API                        Redis
  │                          │                           │
  │── POST /auth/refresh ────►                           │
  │   (cookie: refresh token) │                          │
  │                          │── GET refresh:<token> ───►│
  │                          │◄── userId ────────────────│
  │                          │── DEL refresh:<token> ───►│  (rotate: old token invalidated)
  │                          │── SET refresh:<newToken> ►│
  │                          │── sign new accessToken    │
  │◄── 200 { accessToken } ──│                           │
  │    Set-Cookie: refresh=<newToken>                     │
```

### 7.4 RBAC Middleware

```typescript
// middleware/auth.ts
export const requireRole = (...roles: Role[]) =>
  (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return next(new AppError('Unauthorised', 401, 'UNAUTHORISED'));
    if (!roles.includes(req.user.role)) {
      return next(new AppError('Forbidden', 403, 'FORBIDDEN'));
    }
    next();
  };

// Role hierarchy check (superadmin inherits admin privileges):
const ROLE_RANK: Record<Role, number> = {
  customer:   1,
  admin:      2,
  superadmin: 3
};

export const requireMinRole = (minRole: Role) =>
  (req: Request, res: Response, next: NextFunction) => {
    if (ROLE_RANK[req.user!.role] < ROLE_RANK[minRole]) {
      return next(new AppError('Forbidden', 403, 'FORBIDDEN'));
    }
    next();
  };
```

### 7.5 Google OAuth Flow

```
Browser                     API                         Google
  │                          │                               │
  │── GET /auth/google ──────►                              │
  │                          │── redirect to Google ────────►
  │                          │   (scope: profile email)     │
  │◄─────── Google login page ────────────────────────────────
  │── user grants permission ─────────────────────────────►│
  │                          │◄── code + state ─────────────│
  │── GET /auth/google/callback?code=...                    │
  │   (browser follows redirect) ──────────────────────────►│
  │                          │◄── { id, email, name } ──────│
  │                          │── upsert user (googleId) ─────► MongoDB
  │                          │── create tokens ──────────────► Redis
  │◄── redirect to /  ───────│
  │   (Set-Cookie: refresh)  │
```

---

## 8. Payment Integration Design

### 8.1 Razorpay Integration Flow

```
React (PaymentStep)           API (OrderService)          Razorpay            MongoDB
        │                            │                        │                   │
        │── POST /orders ────────────►                        │                   │
        │   { cartId, addressId,     │                        │                   │
        │     shippingMethod }       │── validate cart ────────────────────────────►
        │                            │── deduct stock ─────────────────────────────►
        │                            │── create Order (pending) ───────────────────►
        │                            │── razorpay.orders.create({ ───►             │
        │                            │     amount, currency: 'INR'    │             │
        │                            │   })                  │◄── razorpay_order_id│
        │◄── { orderId, razorpayOrderId, amount } ──────────│                   │
        │                            │                        │                   │
        │── open Razorpay modal ─────────────────────────────►                   │
        │   (client-side SDK)        │                        │                   │
        │◄── { payment_id, signature } ──────────────────────│                   │
        │                            │                        │                   │
        │── POST /orders/:id/verify ─►                        │                   │
        │   { paymentId, signature } │                        │                   │
        │                            │── HMAC-SHA256 verify  │                   │
        │                            │── update order.payment.status = 'paid' ────►
        │                            │── send confirmation email                  │
        │◄── { success: true } ───────│                       │                   │
        │── navigate /order-confirmation                       │                   │
```

### 8.2 Razorpay Signature Verification

```typescript
// utils/razorpay.ts
import crypto from 'crypto';

export const verifyPaymentSignature = (
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string
): boolean => {
  const body = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
    .update(body)
    .digest('hex');
  return crypto.timingSafeEqual(
    Buffer.from(expectedSignature),
    Buffer.from(razorpaySignature)
  );
};
```

### 8.3 Webhook Handler (Idempotent)

```typescript
// webhooks/razorpay.controller.ts
export const handleRazorpayWebhook = async (req: Request, res: Response) => {
  const signature = req.headers['x-razorpay-signature'] as string;
  const isValid = verifyWebhookSignature(req.rawBody, signature);
  if (!isValid) return res.status(400).json({ error: 'Invalid signature' });

  const { event, payload } = req.body;

  // Idempotency: check if we already processed this event
  const eventId = req.headers['x-razorpay-event-id'] as string;
  const alreadyProcessed = await redis.get(`webhook:${eventId}`);
  if (alreadyProcessed) return res.json({ received: true });

  if (event === 'payment.captured') {
    const razorpayOrderId = payload.payment.entity.order_id;
    await Order.findOneAndUpdate(
      { 'payment.razorpayOrderId': razorpayOrderId, 'payment.status': 'pending' },
      { 'payment.status': 'paid', 'payment.paidAt': new Date() }
    );
  }

  if (event === 'refund.processed') { ... }

  // Mark processed (TTL = 24h, enough to prevent duplicate within Razorpay retry window)
  await redis.setex(`webhook:${eventId}`, 86400, '1');
  res.json({ received: true });
};
```

### 8.4 COD (Cash on Delivery) Flow

```
POST /orders  { paymentMethod: 'cod' }
  → Skip Razorpay order creation
  → Set payment.status = 'pending'
  → Set order.status = 'placed'
  → Admin confirms order manually → status = 'confirmed'
  → On delivery: admin marks 'delivered'
  → payment.status updated to 'paid' by admin
```

---

## 9. File Upload Pipeline

### 9.1 Admin Product Image Upload

```
Admin Browser                 API                         Cloudinary
      │                        │                               │
      │── POST /products/:id/images                            │
      │   (multipart/form-data) │                              │
      │                        │── multer memoryStorage ────────┤
      │                        │   (file in memory, max 5MB)   │
      │                        │── validate MIME type           │
      │                        │── cloudinary.uploader.upload() ►
      │                        │   options: {                   │
      │                        │     folder: 'artecraftindia/products',
      │                        │     transformation: [          │
      │                        │       { width: 800, crop: 'limit' },
      │                        │       { quality: 'auto' },     │
      │                        │       { format: 'auto' }       │
      │                        │     ]                          │
      │                        │   }                            │
      │                        │◄── { secure_url, public_id } ──│
      │                        │── push URL to product.images   │
      │◄── { images: [...] } ──│                               │
```

### 9.2 Multer Configuration

```typescript
// middleware/upload.ts
import multer from 'multer';
import { AppError } from '../utils/AppError';

const ALLOWED_MIMES = ['image/jpeg', 'image/png', 'image/webp'];

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },    // 5 MB
  fileFilter: (req, file, cb) => {
    if (ALLOWED_MIMES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError('Only JPEG, PNG and WebP images are allowed.', 400, 'INVALID_FILE_TYPE'));
    }
  }
});
```

### 9.3 Invoice PDF Generation

```typescript
// utils/pdfGenerator.ts — uses pdfkit
import PDFDocument from 'pdfkit';
import cloudinary from './cloudinary';
import { PassThrough } from 'stream';

export const generateInvoice = async (order: Order): Promise<string> => {
  const doc = new PDFDocument({ margin: 50 });
  const pass = new PassThrough();
  doc.pipe(pass);

  // Header
  doc.fontSize(20).text('Arte Craft India', { align: 'center' });
  doc.fontSize(12).text(`Invoice: ${order.orderNumber}`, { align: 'center' });
  doc.moveDown();

  // Line items
  order.items.forEach(item => {
    doc.text(`${item.name} x ${item.qty}  ₹${(item.price / 100).toFixed(2)}`);
  });

  // Totals
  doc.moveDown();
  doc.text(`Total: ₹${(order.pricing.total / 100).toFixed(2)}`, { align: 'right' });
  doc.end();

  // Upload to Cloudinary
  const result = await new Promise<any>((resolve, reject) => {
    const upload = cloudinary.uploader.upload_stream(
      { resource_type: 'raw', folder: 'artecraftindia/invoices', format: 'pdf' },
      (err, res) => err ? reject(err) : resolve(res)
    );
    pass.pipe(upload);
  });

  return result.secure_url;
};
```

---

## 10. Email Notification System

### 10.1 Email Trigger Map

| Event | Recipient | Template |
|-------|-----------|----------|
| User registered | Customer | `welcome` |
| Email verification | Customer | `verify-email` |
| Password reset | Customer | `reset-password` |
| Order placed | Customer + Admin | `order-confirmation` |
| Order status changed | Customer | `order-status-update` |
| Order shipped | Customer | `order-shipped` (with tracking) |
| Low stock alert (< 10 units) | Admin | `low-stock-alert` |
| Review approved | Customer | `review-approved` |

### 10.2 Email Service Design

```typescript
// utils/email.ts
import sgMail from '@sendgrid/mail';
import { env } from '../config/env';

sgMail.setApiKey(env.SENDGRID_API_KEY);

type EmailTemplate =
  | 'welcome'
  | 'verify-email'
  | 'reset-password'
  | 'order-confirmation'
  | 'order-status-update'
  | 'order-shipped'
  | 'low-stock-alert'
  | 'review-approved';

const TEMPLATE_IDS: Record<EmailTemplate, string> = {
  'welcome':              env.SG_TEMPLATE_WELCOME,
  'verify-email':         env.SG_TEMPLATE_VERIFY,
  'reset-password':       env.SG_TEMPLATE_RESET,
  'order-confirmation':   env.SG_TEMPLATE_ORDER_CONFIRM,
  'order-status-update':  env.SG_TEMPLATE_ORDER_STATUS,
  'order-shipped':        env.SG_TEMPLATE_ORDER_SHIPPED,
  'low-stock-alert':      env.SG_TEMPLATE_LOW_STOCK,
  'review-approved':      env.SG_TEMPLATE_REVIEW,
};

export const sendEmail = async (
  to: string,
  template: EmailTemplate,
  data: Record<string, unknown>
) => {
  await sgMail.send({
    to,
    from: { name: 'Arte Craft India', email: 'noreply@artecraftindia.com' },
    templateId: TEMPLATE_IDS[template],
    dynamicTemplateData: data,
  });
};

// Non-blocking: email failures should not block the main request
export const sendEmailSilently = (
  to: string,
  template: EmailTemplate,
  data: Record<string, unknown>
) => {
  sendEmail(to, template, data).catch(err =>
    console.error(`Email send failed [${template}]:`, err.message)
  );
};
```

---

## 11. Search Design

### 11.1 MongoDB Full-Text Search

The `products` collection carries a compound text index:

```typescript
// schemas/product.schema.ts
productSchema.index(
  { name: 'text', description: 'text', tags: 'text', shortDescription: 'text' },
  { weights: { name: 10, tags: 5, shortDescription: 3, description: 1 } }
);
```

Query construction:

```typescript
// product.service.ts
export const buildMongoFilter = (query: GetProductsQuery) => {
  const filter: Record<string, unknown> = { isActive: true };

  if (query.search) {
    filter.$text = { $search: query.search };
  }
  if (query.category) {
    const cat = await Category.findOne({ slug: query.category });
    if (cat) filter.category = cat._id;
  }
  if (query.minPrice || query.maxPrice) {
    filter['variants.price'] = {
      ...(query.minPrice && { $gte: query.minPrice }),
      ...(query.maxPrice && { $lte: query.maxPrice })
    };
  }
  if (query.rating) {
    filter['ratings.average'] = { $gte: query.rating };
  }
  return filter;
};

export const buildSort = (sort?: string) => {
  const sortMap: Record<string, Record<string, 1 | -1 | { $meta: string }>> = {
    price_asc:  { 'variants.price': 1 },
    price_desc: { 'variants.price': -1 },
    newest:     { createdAt: -1 },
    rating:     { 'ratings.average': -1 },
    relevance:  { score: { $meta: 'textScore' } }
  };
  return sortMap[sort ?? 'newest'] ?? { createdAt: -1 };
};
```

### 11.2 Search Limitations & Future Path

MongoDB full-text search is sufficient for the v1 catalogue size (< 10,000 SKUs). If the catalogue grows beyond this or advanced features are needed (fuzzy match, synonyms, faceted search), the migration path is:

1. Add **Elasticsearch / OpenSearch** as a search sidecar
2. Sync products to the search index via a Mongoose `post('save')` hook
3. Route search queries to Elasticsearch, CRUD to MongoDB

---

## 12. Analytics Pipeline

### 12.1 Data Sources

All analytics are derived from the `orders` and `users` collections via MongoDB aggregation. No separate analytics database is needed for v1.

### 12.2 Aggregation Design

```typescript
// analytics/analytics.service.ts
export const getSummary = async (from: Date, to: Date) => {
  const [orderStats, newCustomers, topProducts] = await Promise.all([
    // Revenue + order count
    Order.aggregate([
      { $match: { createdAt: { $gte: from, $lte: to }, 'payment.status': 'paid' } },
      { $group: {
          _id: null,
          revenue:    { $sum: '$pricing.total' },
          orderCount: { $sum: 1 },
          avgOrder:   { $avg: '$pricing.total' }
      }}
    ]),

    // New customer signups
    User.countDocuments({ role: 'customer', createdAt: { $gte: from, $lte: to } }),

    // Top 5 products by revenue
    Order.aggregate([
      { $match: { createdAt: { $gte: from, $lte: to }, 'payment.status': 'paid' } },
      { $unwind: '$items' },
      { $group: {
          _id:     '$items.product',
          name:    { $first: '$items.name' },
          revenue: { $sum: '$items.total' },
          qty:     { $sum: '$items.qty' }
      }},
      { $sort: { revenue: -1 } },
      { $limit: 5 }
    ])
  ]);

  return {
    revenue:      orderStats[0]?.revenue ?? 0,
    orderCount:   orderStats[0]?.orderCount ?? 0,
    avgOrderValue:orderStats[0]?.avgOrder ?? 0,
    newCustomers,
    topProducts
  };
};
```

### 12.3 Analytics Caching

```typescript
// Cache analytics for 1 hour; key includes date range
const cacheKey = `analytics:summary:${from.toISOString()}:${to.toISOString()}`;
const cached = await redis.get(cacheKey);
if (cached) return JSON.parse(cached);

const data = await computeSummary(from, to);
await redis.setex(cacheKey, 3600, JSON.stringify(data));
return data;
```

---

## 13. Error Handling Strategy

### 13.1 Error Classification

| Class | HTTP Code | Example | Logged to Sentry? |
|-------|-----------|---------|-------------------|
| Validation error | 400 | Invalid request body | No |
| Auth error | 401 | Missing/expired token | No |
| Authorisation error | 403 | Insufficient role | No |
| Not found | 404 | Product slug not found | No |
| Conflict | 409 | Duplicate email | No |
| Business logic | 422 | Out of stock | No |
| External service | 502 | Razorpay timeout | Yes |
| Unhandled | 500 | Unexpected crash | Yes |

### 13.2 Frontend Error Boundaries

```typescript
// components/ui/ErrorBoundary.tsx
class ErrorBoundary extends React.Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    Sentry.captureException(error, { extra: info });
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

// Usage: wrap each route-level component
<ErrorBoundary fallback={<ErrorPage />}>
  <ProductDetail />
</ErrorBoundary>
```

### 13.3 Toast Notification System

```typescript
// redux/slices/uiSlice.ts
export const uiSlice = createSlice({
  name: 'ui',
  initialState: { toast: null as Toast | null, modalOpen: null as string | null },
  reducers: {
    showToast: (state, action: PayloadAction<Toast>) => { state.toast = action.payload; },
    hideToast: (state) => { state.toast = null; }
  }
});

// Hook usage in components:
const dispatch = useAppDispatch();
dispatch(showToast({ message: 'Added to cart!', type: 'success' }));
```

---

## 14. Testing Strategy

### 14.1 Test Pyramid

```
                    ┌─────────┐
                    │   E2E   │  Playwright — 10 critical user journeys
                    │  Tests  │  (register → checkout → order confirmed)
                    └────┬────┘
               ┌─────────┴──────────┐
               │  Integration Tests  │  Jest + Supertest — all API endpoints
               │  (API layer)        │  against real MongoDB (mongodbmemserver)
               └─────────┬──────────┘
          ┌──────────────┴──────────────┐
          │        Unit Tests            │  Jest — services, utils, Redux slices
          │  (services, utils, slices)   │  React Testing Library — components
          └──────────────────────────────┘
```

### 14.2 Backend Integration Test Pattern

```typescript
// products/product.test.ts
import request from 'supertest';
import { app } from '../../app';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let mongoServer: MongoMemoryServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

afterEach(async () => {
  await mongoose.connection.dropDatabase();
});

describe('GET /api/v1/products', () => {
  it('returns paginated products', async () => {
    await Product.insertMany([/* seed data */]);
    const res = await request(app).get('/api/v1/products?page=1&limit=5');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(5);
    expect(res.body.meta.total).toBeGreaterThan(0);
  });
});
```

### 14.3 Frontend Component Test Pattern

```typescript
// ProductCard.test.tsx
import { render, screen, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import ProductCard from './ProductCard';

const mockProduct: Product = { _id: '1', name: 'Pom Pom Set', ... };

it('dispatches addToCart on button click', () => {
  const store = configureStore({ reducer: rootReducer });
  render(
    <Provider store={store}><ProductCard product={mockProduct} /></Provider>
  );
  fireEvent.click(screen.getByRole('button', { name: /add to cart/i }));
  const state = store.getState();
  expect(state.cart.items).toHaveLength(1);
  expect(state.cart.items[0].product._id).toBe('1');
});
```

### 14.4 E2E Critical Paths (Playwright)

| Test | Steps |
|------|-------|
| Guest browse | Land on home → click category → filter by price → view product detail |
| Registration | Register → receive email (mocked) → verify email → login |
| Full checkout | Login → add to cart → apply coupon → checkout → Razorpay test mode → confirm |
| Admin product | Login as admin → add product with image → verify on storefront |
| Order management | Admin updates order status → customer sees status change |

---

## 15. CI/CD Pipeline

### 15.1 GitHub Actions Workflow

```yaml
# .github/workflows/ci.yml
name: CI

on:
  pull_request:
    branches: [main]

jobs:
  lint-and-type-check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: 'npm' }
      - run: npm ci
      - run: npm run lint
      - run: npm run type-check

  test-backend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: 'npm' }
      - run: cd server && npm ci
      - run: cd server && npm test -- --coverage
      - uses: codecov/codecov-action@v4

  test-frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: 'npm' }
      - run: npm ci
      - run: npm test -- --coverage --watchAll=false

  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm audit --audit-level=high
      - run: cd server && npm audit --audit-level=high
```

```yaml
# .github/workflows/deploy.yml
name: Deploy

on:
  push:
    branches: [main]

jobs:
  deploy-backend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: railwayapp/railway-github-action@v1
        with:
          railway-token: ${{ secrets.RAILWAY_TOKEN }}
          service: artecraftindia-api

  deploy-frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci && npm run build
        env:
          VITE_API_URL: ${{ secrets.VITE_API_URL }}
      - uses: amondnet/vercel-action@v25
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
          vercel-args: '--prod'
```

### 15.2 Deployment Checklist (pre-production)

- [ ] All env vars set in Railway vault
- [ ] MongoDB Atlas IP allowlist updated (Railway static IPs)
- [ ] Cloudinary upload preset configured (signed, restricted to server)
- [ ] Razorpay webhook URL registered: `https://api.artecraftindia.com/webhooks/razorpay`
- [ ] SendGrid sender domain verified
- [ ] Sentry DSN set in both client and server env
- [ ] Smoke test: register → add product → checkout (Razorpay test mode)

---

## 16. Scalability & Performance Design

### 16.1 Horizontal Scaling

The API is **stateless by design**:

- No in-memory session storage — all sessions in Redis Cloud
- No local file storage — all assets on Cloudinary
- No in-process caching — all cache in Redis
- Any number of API instances can run behind a load balancer

Scaling path: Railway → scale to 2–4 replicas as traffic grows, then migrate to Kubernetes if needed.

### 16.2 Database Scaling Path

| Stage | Action |
|-------|--------|
| 0–50k products, < 1k orders/day | Atlas M10, single region |
| 50k–500k products, 1–10k orders/day | Atlas M30, add read replica, route analytics reads to replica |
| > 500k products | Evaluate Atlas Search (Lucene-backed) for product search |
| > 10k orders/day | Shard orders collection by `{ userId: 'hashed' }` |

### 16.3 CDN & Asset Optimisation

- Cloudinary delivers images via its own global CDN with auto-format (`f_auto`) and auto-quality (`q_auto`)
- React SPA served from Vercel Edge Network (200+ PoPs)
- Static assets have `Cache-Control: public, max-age=31536000, immutable` (content-hashed filenames)
- API responses for public endpoints (products, categories) include `Cache-Control: public, max-age=60`

### 16.4 Database Query Performance Targets

| Query | Target p95 | Strategy |
|-------|-----------|----------|
| Product list (filtered + paginated) | < 50 ms | Covered index + Redis cache (5 min) |
| Product detail by slug | < 20 ms | Unique index on slug + Redis cache |
| Order history by user | < 30 ms | Index on `{ user, createdAt: -1 }` |
| Full-text product search | < 100 ms | MongoDB text index |
| Analytics summary | < 500 ms (uncached) | Aggregation pipeline + Redis cache |

---

## 17. Observability & Monitoring

### 17.1 Structured Logging

```typescript
// pino logger setup
import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  redact: ['req.headers.authorization', 'body.password', 'body.passwordHash'],
  transport: process.env.NODE_ENV === 'development'
    ? { target: 'pino-pretty' }
    : undefined    // JSON in production → Datadog log agent
});
```

Every request log includes: `method`, `path`, `statusCode`, `responseTimeMs`, `userId` (if authenticated).

### 17.2 Health Check Endpoint

```typescript
// GET /health
router.get('/health', async (req, res) => {
  const mongoState = mongoose.connection.readyState;  // 1 = connected
  const redisState = await redis.ping();               // 'PONG'
  const status = mongoState === 1 && redisState === 'PONG' ? 'ok' : 'degraded';
  res.status(status === 'ok' ? 200 : 503).json({
    status,
    uptime: process.uptime(),
    mongo: mongoState === 1 ? 'connected' : 'disconnected',
    redis: redisState === 'PONG' ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString()
  });
});
```

### 17.3 Datadog APM Metrics

| Metric | Alert Threshold |
|--------|----------------|
| API p95 response time | > 500 ms |
| Error rate (5xx) | > 1% |
| MongoDB query time p95 | > 200 ms |
| Redis connection failures | > 5 in 1 min |
| Razorpay webhook failures | > 3 in 5 min |
| Cart abandonment rate | Monitor only (no alert) |

### 17.4 Sentry Configuration

```typescript
// Frontend: src/main.tsx
Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  environment: import.meta.env.MODE,
  tracesSampleRate: 0.1,     // 10% of transactions
  replaysSessionSampleRate: 0.05,
  replaysOnErrorSampleRate: 1.0,  // 100% when error occurs
  integrations: [Sentry.replayIntegration()]
});

// Backend: src/server.ts
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: 0.05,
  integrations: [Sentry.mongooseIntegration()]
});
```

---

## 18. Disaster Recovery & Backup

### 18.1 MongoDB Atlas Backup Policy

| Backup Type | Frequency | Retention |
|-------------|-----------|-----------|
| Continuous cloud backup | Every 6 hours | 7 days |
| Daily snapshots | Daily 02:00 IST | 30 days |
| Weekly snapshots | Sunday 02:00 IST | 12 weeks |
| Monthly snapshot | 1st of month | 12 months |

**Point-in-time recovery (PITR)** enabled on M10+ cluster.

### 18.2 Recovery Objectives

| Scenario | RTO | RPO |
|----------|-----|-----|
| API instance crash | < 1 min (Railway auto-restart) | 0 (stateless) |
| Redis failure | < 2 min (Redis Cloud failover) | Session data lost — users re-login |
| MongoDB primary failure | < 30 s (Atlas auto-failover to replica) | < 6 h (PITR) |
| Full region failure | < 4 h (manual restore to new region) | < 6 h |
| Accidental data deletion | < 1 h (restore from Atlas PITR) | < 6 h |

### 18.3 Runbook: Restore from Backup

1. Log in to MongoDB Atlas → Cluster → Backup → Select snapshot
2. Restore to new cluster or selected point in time
3. Update `MONGO_URI` in Railway env vars to new cluster URI
4. Redeploy API service (Railway one-click redeploy)
5. Verify health check: `GET https://api.artecraftindia.com/health`
6. Run smoke test: browse products, view cart, admin login

---

## 19. Environment Configuration

### 19.1 Server `.env` Schema

```bash
# server/.env.example

# Server
NODE_ENV=production
EXPRESS_PORT=5000
EXPRESS_HOST_NAME=0.0.0.0

# MongoDB
MONGO_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/artecraftindia

# Redis
REDIS_URL=rediss://<user>:<pass>@redis-cloud-host:6379

# JWT (RS256 — store as multi-line PEM)
JWT_ACCESS_SECRET_PRIVATE=-----BEGIN RSA PRIVATE KEY-----\n...
JWT_ACCESS_SECRET_PUBLIC=-----BEGIN PUBLIC KEY-----\n...
JWT_REFRESH_SECRET=<64-byte random hex>

# Cloudinary
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

# Razorpay
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=

# SendGrid
SENDGRID_API_KEY=
SG_TEMPLATE_WELCOME=
SG_TEMPLATE_VERIFY=
SG_TEMPLATE_RESET=
SG_TEMPLATE_ORDER_CONFIRM=
SG_TEMPLATE_ORDER_STATUS=
SG_TEMPLATE_ORDER_SHIPPED=
SG_TEMPLATE_LOW_STOCK=
SG_TEMPLATE_REVIEW=

# Sentry
SENTRY_DSN=

# Logging
LOG_LEVEL=info
```

### 19.2 Client `.env` Schema

```bash
# client/.env.example

VITE_API_URL=https://api.artecraftindia.com/api/v1
VITE_RAZORPAY_KEY_ID=          # Public key only — never the secret
VITE_SENTRY_DSN=
VITE_CLOUDINARY_CLOUD_NAME=    # For client-side image URL construction
```

### 19.3 Zod Env Validation

```typescript
// server/config/env.ts
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV:                     z.enum(['development', 'staging', 'production']),
  EXPRESS_PORT:                 z.coerce.number().default(5000),
  MONGO_URI:                    z.string().url(),
  REDIS_URL:                    z.string().url(),
  JWT_ACCESS_SECRET_PRIVATE:    z.string().min(1),
  JWT_ACCESS_SECRET_PUBLIC:     z.string().min(1),
  JWT_REFRESH_SECRET:           z.string().min(64),
  CLOUDINARY_CLOUD_NAME:        z.string().min(1),
  CLOUDINARY_API_KEY:           z.string().min(1),
  CLOUDINARY_API_SECRET:        z.string().min(1),
  RAZORPAY_KEY_ID:              z.string().min(1),
  RAZORPAY_KEY_SECRET:          z.string().min(1),
  RAZORPAY_WEBHOOK_SECRET:      z.string().min(1),
  SENDGRID_API_KEY:             z.string().min(1),
  SENTRY_DSN:                   z.string().url().optional(),
  LOG_LEVEL:                    z.enum(['trace','debug','info','warn','error']).default('info'),
});

export const env = EnvSchema.parse(process.env);
// App crashes at startup with a clear message if any required env var is missing.
```

---

## 20. Third-Party Integrations

### 20.1 Integration Summary

| Service | SDK / Library | Purpose | Failover Strategy |
|---------|--------------|---------|-------------------|
| MongoDB Atlas | `mongoose` 9 | Primary data store | Auto-failover to replica (< 30 s) |
| Redis Cloud | `ioredis` | Cache + sessions | App degrades gracefully (cache misses hit DB) |
| Cloudinary | `cloudinary` v2 | Image and PDF hosting | Images served via Cloudinary CDN; if upload fails, return error to admin |
| Razorpay | `razorpay` npm | Payment processing | Webhook retry for missed events; COD as fallback method |
| SendGrid | `@sendgrid/mail` | Transactional email | `sendEmailSilently()` — email failure never blocks main flow |
| Google OAuth | `passport-google-oauth20` | Social login | Falls back to email/password login |
| Sentry | `@sentry/node`, `@sentry/react` | Error tracking | Non-blocking; failure to report doesn't affect app |
| Datadog | `dd-trace` | APM + metrics | Non-blocking |

### 20.2 Graceful Degradation Matrix

| Service Down | Impact | Fallback |
|-------------|--------|---------|
| Redis | Cache misses; all reads hit MongoDB | App functional but slower; rate limiting disabled |
| SendGrid | Emails not delivered | Orders still placed; admin notified via Sentry |
| Cloudinary | Image uploads fail | Product creation blocked; existing images unaffected |
| Razorpay | Online payments fail | COD still available |
| Sentry | Errors not reported | App fully functional; check server logs manually |
| Google OAuth | Social login fails | Email/password login unaffected |

---

## 21. Design Decisions & Trade-offs

### 21.1 MongoDB vs PostgreSQL

**Decision:** MongoDB

| Factor | MongoDB | PostgreSQL |
|--------|---------|-----------|
| Product schema flexibility (variants, images array) | Excellent (schemaless) | Requires EAV or JSONB |
| Order snapshot (embedded items) | Natural document model | Complex denormalisation |
| Full-text search (v1) | Built-in text index | Built-in `tsvector` |
| Transactions (stock deduction) | Supported (4.0+) | Native ACID |
| Team familiarity | Mongoose already in use | Would require ramp-up |

**Trade-off:** MongoDB aggregations are less expressive than SQL for complex analytics, but acceptable for v1 scope.

### 21.2 Redux Toolkit vs React Query

**Decision:** Redux Toolkit (to match existing codebase)

Redux Toolkit is already in use. React Query would reduce boilerplate for server state, but introducing it mid-project would create inconsistency. Revisit in v2 — the two can coexist (React Query for server state, Redux for client state like cart and auth).

### 21.3 Monorepo vs Separate Repos

**Decision:** Monorepo (single Git repo)

Simpler for a two-person team: shared TypeScript types between client and server, single PR review, unified CI. If the team grows beyond 5 engineers or the API becomes consumed by multiple clients, split into separate repos.

### 21.4 JWT vs Session Cookies

**Decision:** JWT (access) + opaque token (refresh) stored in cookie

| Factor | Pure JWT | Pure Session Cookie |
|--------|---------|-------------------|
| Stateless API scaling | Yes | No (needs shared session store) |
| Instant revocation | No (wait for expiry) | Yes |
| CSRF protection | Needed if cookie | Needed if cookie |

Hybrid approach: short-lived JWT (15 min) limits window of exposure; refresh token in HttpOnly cookie provides revocation capability via Redis blocklist.

### 21.5 Razorpay vs Stripe

**Decision:** Razorpay (primary), Stripe (future)

Razorpay has lower fees for INR transactions, native UPI/NetBanking/Wallet support, and simpler Indian KYC. Stripe can be added later for international orders without architectural changes — the `PaymentService` abstraction supports multiple payment adapters.

---

*End of System Design — Arte Craft India v1.0*
