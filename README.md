# Fintech Payment Assessment

A TypeScript payment assessment project with an Express API, in-memory payment store, and Next.js checkout/dashboard.

## Requirements

- Node.js 20.9 or newer
- npm

## Setup

1. Copy `.env.example` to `backend/.env` and set a non-empty `WEBHOOK_SECRET`.
2. In a terminal, start the API:

   ```powershell
   cd backend
   npm install
   npm run build
   npm start
   ```

3. In a second terminal, set the same webhook secret for the server-side Next.js simulator and start the UI:

   ```powershell
   cd frontend
   npm install
   $env:WEBHOOK_SECRET = "the-same-secret-as-backend"
   npm run dev
   ```

4. Open [http://localhost:3001](http://localhost:3001). The UI forwards payment API requests to the backend at `http://localhost:3000`.

The payment store is in memory; restarting the backend clears all orders. The secret is only read by the backend and the server-side simulator route, never by the client component.

## API

- `POST /api/payments/create` â€” validates a payment request, calculates its gateway fee, and creates a PENDING order. Repeated idempotency keys return the existing order.
- `POST /api/payments/webhook` â€” verifies an HMAC-SHA256 signature and only transitions PENDING orders to SUCCESS or FAILED.
- `GET /api/payments?status=SUCCESS` â€” returns matching transactions and their settlement summary. The status filter is optional.

The webhook signature is the lowercase hexadecimal HMAC-SHA256 of the exact JSON request body, sent in `x-webhook-signature`.

## Question 4: Fintech and Git practices

### Why idempotency keys matter

An idempotency key makes retries safe when a client times out or does not receive a response.
The server can return the original order instead of accidentally creating a duplicate payment.

### Why store money as integer paise/cents

Binary floating-point cannot represent many decimal fractions exactly, which can create rounding discrepancies.
Integer minor units keep fee and settlement arithmetic precise and predictable.

### Suggested Git workflow

The assessment workspace should be initialized as a Git repository, then use a feature branch and incremental commits:

```text
git init
git switch -c feat/fintech-payment-api
git add backend/src/gateways backend/src/services backend/src/types backend/index.ts
git commit -m "Implement gateway fees and settlement summary"
git add backend/src/server.ts backend/package.json backend/tsconfig.json backend/package-lock.json
git commit -m "Add payment API endpoints"
git add frontend .gitignore .env.example README.md
git commit -m "Add checkout dashboard and setup documentation"
```

Push the feature branch to your GitHub remote and open a pull request targeting `main`; merge it after review.
