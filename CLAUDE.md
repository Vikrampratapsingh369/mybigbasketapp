# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

BigBasket clone — a full-stack TypeScript monorepo with a React frontend and Express/MongoDB backend, both living in the same repo.

## Development Commands

### Frontend (root directory)
```bash
npm start        # React dev server on http://localhost:3000
npm run build    # Production build
npm test         # Jest + React Testing Library
```

### Backend (`server/` directory)
```bash
cd server && npm start   # nodemon + ts-node Express server on http://127.0.0.1:5000
```

Both servers must run simultaneously for full-stack development.

## Architecture

### Stack
- **Frontend**: React 19, TypeScript, Redux Toolkit, react-router-dom v7, axios, Bootstrap 5
- **Backend**: Express 5, TypeScript (ts-node), Mongoose 9, MongoDB
- **Async**: redux-thunk for API calls; redux-logger in dev

### Data Flow
1. Component dispatches a Redux thunk action (`src/redux/products/product.actions.ts`)
2. Thunk uses axios to call the Express API at `http://127.0.0.1:5000/api/v1/products`
3. Express router (`server/router/apiRouter.ts`) handles CRUD via Mongoose
4. Mongoose reads/writes to MongoDB (`big-basket` db on `localhost:27017`)
5. Action dispatches result → reducer updates state → component re-renders

### Key Directories
- `src/redux/` — Redux store, root reducer, product slice (actions + reducer)
- `src/modules/` — React feature modules: `layout/` (NavBar, Home, Spinner) and `products/` (CRUD components)
- `server/router/` — Express API routes
- `server/database/schemas/` — Mongoose schema definitions
- `server/database/models/` — TypeScript interfaces for DB models

### API Endpoints
All under `http://127.0.0.1:5000/api/v1/products`:
- `POST /` — create product
- `GET /` — list all products
- `GET /:productId` — get one product
- `PUT /:productId` — update product
- `DELETE /:productId` — delete product

### Frontend Routes (App.tsx)
- `/` — Home
- `/products/list` — ProductDisplay (browse)
- `/products/admin` — ProductAdmin (manage/delete)
- `/products/add` — AddProduct form
- `/products/:productId` — EditProduct form

### Redux State Shape
```typescript
{
  productKey: {
    loading: boolean,
    products: Product[],
    selectedProduct: Product,
    errorMessage: string
  }
}
```

## Environment Configuration

Backend reads from `server/.env`:
```
EXPRESS_PORT=5000
EXPRESS_HOST_NAME=127.0.0.1
MONGO_DB_LOCAL_URL=mongodb://127.0.0.1:27017/big-basket
```

MongoDB must be running locally before starting the backend.
