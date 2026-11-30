# Robo-advisor Orders API

NestJS proof-of-concept for a robo-advisor's managed investments:

- **Order splitter:** given a model portfolio and a total amount, returns the amount and number of shares per stock, and when the orders should be executed. It is a calculation only: it places no orders and does not check a user's balance or holdings.
- **Order execution:** places BUY/SELL orders (e.g. the lines of a split) against a user's wallet and holdings — this is where balance (BUY) and holdings (SELL) are checked — executing immediately when the market is open or scheduling for the next open.
- **History:** past splits and orders.
- **Admin settings:** the allowed decimal places for share quantities can be changed at runtime.

Requirements: `docs/requirement.md`. Design notes: `docs/order-execution.md`, `docs/order-splitter.md`, `docs/auth.md` (planned auth, not yet implemented).

## Setup

```bash
yarn install
yarn start:dev            # http://localhost:4002
```

API docs (Swagger UI): **http://localhost:4002/docs** — OpenAPI JSON at `/docs-json`.

No Redis server is needed by default: the app uses an in-process Redis (`ioredis-mock`). All data is cleared on startup.

### Docker

```bash
docker compose up --build                                   # in-memory Redis (default)
REDIS_MODE=redis docker compose --profile redis up --build  # with a real Redis container
```

Compose reads `.env` if present. Without compose:

```bash
docker build -t ionixx-backend .
docker run -p 4002:4002 -e PARTNER_API_KEY=local-partner-key-123456 -e ADMIN_API_KEY=local-admin-key-123456 ionixx-backend
```

## Environment variables

Read from the environment or a `.env` file. Validated at startup; an invalid value stops the app.

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `4002` | HTTP port |
| `REDIS_MODE` | `memory` | `memory` = in-process Redis; `redis` = connect to a real server (`REDIS_HOST` / `REDIS_PORT`) |
| `REDIS_HOST` | `localhost` | Redis host when `REDIS_MODE=redis` (`redis` under compose) |
| `REDIS_PORT` | `6379` | Redis port when `REDIS_MODE=redis` |
| `QUANTITY_DECIMAL_PLACES` | `3` | Default max decimal places for share quantities (2–7). Admins can override at runtime. |
| `ADMIN_API_KEY` | — | Key required in the `x-api-key` header for `/admin` routes (min 16 chars). Unset = admin API disabled. |
| `PARTNER_API_KEY` | — | Key required in the `x-api-key` header for `/order-splitter` and `/orders` routes (min 16 chars). Unset = partner API disabled. |

## Endpoints

All request and response bodies are JSON. Amounts are USD.

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/order-splitter` | Split an amount across a model portfolio |
| `GET` | `/order-splitter` | Historic splits, newest first (paged) |
| `GET` | `/order-splitter/:id` | One split |
| `POST` | `/orders` | Place a BUY or SELL order |
| `GET` | `/orders` | The caller's orders, newest first (paged) |
| `GET` | `/orders/:id` | One of the caller's orders |
| `GET` | `/orders/portfolio` | The caller's wallet balance and holdings |
| `GET` | `/admin/settings` | Current settings |
| `PATCH` | `/admin/settings` | Update settings |

Full request/response schemas and examples are in Swagger UI at `/docs` (use **Authorize** to set the headers).

### Auth

| Routes | Headers |
| --- | --- |
| `/order-splitter/*` | `x-api-key: <PARTNER_API_KEY>` |
| `/orders/*` | `x-api-key: <PARTNER_API_KEY>` and `x-user-id: <user>` (must be a known user: `demo-user` or `empty-user`) |
| `/admin/*` | `x-api-key: <ADMIN_API_KEY>` |

Missing or wrong key, or missing `x-user-id` → `401`; key not configured, or unknown user → `403`. `/` and `/docs` are public. Design: `docs/auth.md`.

### Rules

- **Price:** every stock is priced at **$100** unless the request passes a `price`, which takes priority.
- **Market hours:** Monday–Friday, 09:30–16:00 America/New_York (holidays not modelled).
- **Amounts** add up to `totalAmount` exactly (largest-remainder rounding to the cent).
- **Quantities** are rounded down to the decimal places setting (default 3), so a line never costs more than its amount. Each line's `value` is what its quantity costs; `uninvestedAmount` is what's left over (e.g. 0.12 TSLA × $333 = $39.96 of the $40). A line too small for any shares is rejected with 400.
- **History paging:** `?offset=` (default 0) and `?limit=` (1–100, default 50). The body is a JSON array; the total is in the `X-Total-Count` header.
- **Errors** return `{ statusCode, message, error }`; validation errors list every problem in `message`.
- **Demo user:** `demo-user` is seeded on startup with $10,000, 10 AAPL and 5 TSLA.

### Examples

Split $100 into 60% AAPL (fixed price) and 40% TSLA (partner price $333):

```bash
curl -X POST localhost:4002/order-splitter \
  -H 'x-api-key: local-partner-key-123456' -H 'content-type: application/json' -d '{
  "type": "BUY", "totalAmount": 100, "modelName": "Growth",
  "model": [
    { "symbol": "AAPL", "sharePercentage": 60 },
    { "symbol": "TSLA", "sharePercentage": 40, "price": 333 }
  ]
}'
```

```json
{
  "id": "…", "createdAt": "2026-12-01T15:00:00.000Z", "modelName": "Growth", "type": "BUY", "amount": 100,
  "investedAmount": 99.96, "uninvestedAmount": 0.04,
  "marketOpen": true, "executeAt": "2026-12-01T15:00:00.000Z",
  "orders": [
    { "symbol": "AAPL", "sharePercentage": 60, "price": 100, "amount": 60, "quantity": 0.6, "value": 60 },
    { "symbol": "TSLA", "sharePercentage": 40, "price": 333, "amount": 40, "quantity": 0.12, "value": 39.96 }
  ]
}
```

Buy 1.5 AAPL for the demo user:

```bash
curl -X POST localhost:4002/orders \
  -H 'x-api-key: local-partner-key-123456' -H 'x-user-id: demo-user' \
  -H 'content-type: application/json' -d '{
  "type": "BUY",
  "orderList": [{ "symbol": "AAPL", "quantity": 1.5 }]
}'
```

Returns the order with `status` `EXECUTED` (market open) or `SCHEDULED` with `scheduledFor` (market closed).

Change the quantity decimal places to 5:

```bash
ADMIN_API_KEY=local-admin-key-123456 yarn start:dev
curl -X PATCH localhost:4002/admin/settings \
  -H 'x-api-key: local-admin-key-123456' -H 'content-type: application/json' \
  -d '{ "quantityDecimalPlaces": 5 }'
```

## Response times

Every request's response time is logged to the console in milliseconds:

```
[ResponseTime] POST /order-splitter 201 - 3.93ms
```

## Scripts

```bash
yarn build && yarn start:prod   # production build (dist/src/main)
yarn lint                       # eslint --fix
yarn format                     # prettier
yarn test                       # unit tests
npx jest src/orders             # tests in one folder
yarn test:e2e                   # end-to-end tests
```
