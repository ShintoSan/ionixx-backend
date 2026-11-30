# Order Execution — Step-wise Implementation

`POST /orders` places a BUY or SELL order for a user, checks market hours and funds, simulates execution, and stores the order in Redis.

Every `/orders` route requires the partner key (`x-api-key`) and a verified user (`x-user-id`). The user always comes from that header, never the body, and each user only sees their own orders and portfolio. See `docs/auth.md`.

## Requirements

1. Check whether the market is open; if not, schedule the order for the next market open.
2. SELL: check the user holds enough quantity of each stock.
3. BUY: check the user's wallet balance covers the trade.
4. Simulate execution of the trade if the above conditions are met.
5. Store the order in Redis the same way order-splitter records are stored.

## Files

| File | Purpose |
| --- | --- |
| `src/common/redis/redis-record.repository.ts` | Shared Redis storage base class (used by orders and order-splitter) |
| `src/common/market-hours.ts` | `isMarketOpen()` and `nextMarketOpen()` |
| `src/common/constant.ts` | Market hours, timezone, demo user seed |
| `src/orders/dto/create-order.dto.ts` | Request body: `type`, `orderList` (the user comes from the `x-user-id` header, see `docs/auth.md`) |
| `src/orders/dto/order-list.dto.ts` | Order line: `symbol`, `quantity`, optional `price` / `name` |
| `src/orders/orders.repository.ts` | Orders, wallet and holdings storage |
| `src/orders/orders.service.ts` | Order flow: checks, scheduling, execution |
| `src/orders/orders.controller.ts` | HTTP endpoints |
| `src/orders/orders.module.ts` | Wires controller, service, repository; imports `UsersModule` for the user guard |
| `src/common/guards/partner-api-key.guard.ts`, `partner-user.guard.ts` | `x-api-key` and `x-user-id` checks (see `docs/auth.md`) |
| `src/common/decorators/current-user-id.decorator.ts` | `@CurrentUserId()`: the verified user id in handlers |

---

## Step 1 — Shared Redis storage

Order-splitter's storage logic was moved into an abstract base class, `RedisRecordRepository`, so orders are stored in exactly the same way.

Key layout for a repository with prefix `<prefix>`:

| Key | Type | Contents |
| --- | --- | --- |
| `<prefix>:order:<id>` | string | JSON document of the record |
| `<prefix>:orders` | sorted set | record ids, scored by `createdAt` (ms) |

Methods:
- `save()`: SET plus a ZADD into every index from `indexKeysFor(record)`, all in one MULTI.
- `findById()`.
- `findAll(offset, limit)` and `count()` over the main index.
- `clear()`: SCAN + DEL on `<prefix>:*`, never FLUSHDB.

Subclasses add secondary indexes by overriding `indexKeysFor()`, and read them with the protected `findPage(index, offset, limit)` (newest first via ZREVRANGE + MGET).

- `OrderSplitterRepository` extends it with prefix `order-splitter` (keys unchanged).
- `OrdersRepository` extends it with prefix `orders` and adds a per-user index, read with `findAllForUser(userId, offset, limit)` and `countForUser(userId)`.

## Step 2 — Users, wallets and holdings

The codebase had no notion of a user. The user is now taken from the verified `x-user-id` header (see `docs/auth.md`), and each user has:

| Key | Type | Contents |
| --- | --- | --- |
| `orders:wallet:<userId>` | string | balance as a decimal string |
| `orders:holdings:<userId>` | hash | `symbol -> quantity` (decimal string) |
| `orders:user:<userId>:orders` | sorted set | the user's order ids scored by `createdAt`, for per-user listing |

`OrdersRepository` adds:
- `getBalance(userId)` — returns `'0'` for an unknown user.
- `getHoldings(userId)`
- `applyTrade(userId, balance, holdings)` — writes the new balance and holdings in one MULTI; positions that reach zero are deleted.
- `seedUser(userId, balance, holdings)`

Unknown users read as an empty wallet: balance `0`, no holdings.

On startup (`onApplicationBootstrap`) the service clears all `orders:*` keys (data must not survive a restart) and seeds a demo user from `DEMO_USER` in `src/common/constant.ts`:

```
userId: demo-user   balance: 10000   holdings: { AAPL: 10, TSLA: 5 }
```

`empty-user` is also a valid user (`MOCK_USERS`) but has no wallet or holdings. Tests use it to cover insufficient funds and per-user isolation.

## Step 3 — Request validation

`CreateOrderDTO`
- `type` — `BUY` or `SELL`
- `orderList` — non-empty array of `OrderListDTO`

`OrderListDTO`
- `symbol` — non-empty string, trimmed and uppercased (`aapl` and `AAPL` are the same stock); may repeat, quantities are summed
- `quantity` — positive number; at most `QUANTITY_DECIMAL_PLACES` decimals (env var, default 3), checked in `OrdersService` because the value comes from `SettingsService` (admin-set value in Redis, else env default — see `docs/order-splitter.md` Step 3)
- `price` — optional, > 0; a missing or `null` price defaults to `FIXED_PRICE` ($100)
- `name` — optional string

Invalid requests return `400` with a list of messages (global `ValidationPipe` + `validationExceptionFactory`). Unknown body fields are stripped (`whitelist`), so a `userId` in the body is ignored.

Auth runs before validation: a missing or wrong key, or a missing `x-user-id`, gets `401`; an unknown user gets `403`.

## Step 4 — Build the order

For each line (all arithmetic in `decimal.js`):
- `price = item.price ?? FIXED_PRICE`
- `amount = price × quantity`, rounded half-up to 2 decimals

`totalAmount` is the sum of line amounts. The order starts with `status: SCHEDULED`.

## Step 5 — Check market hours

`src/common/market-hours.ts`:
- Session: Monday–Friday, 09:30 (inclusive) to 16:00 (exclusive), `America/New_York`.
- Wall-clock time is computed with `Intl.DateTimeFormat`, so daylight saving time is handled.
- `isMarketOpen(now)` — weekday and within the session.
- `nextMarketOpen(now)` — returns `now` if open, else the next weekday's 09:30 New York time as a UTC instant.
- Exchange holidays are not modelled.

## Step 6 — Check funds

`checkFunds(order)` returns a list of reasons the order cannot go through (empty = OK):

- **BUY:** wallet balance must be ≥ `totalAmount`.
  `Insufficient wallet balance: required 150, available 100`
- **SELL:** for each symbol, held quantity must be ≥ the requested quantity. Quantities for the same symbol appearing more than once in `orderList` are summed first.
  `Insufficient TSLA quantity: required 50, available 5`

## Step 7 — Place the order

The `userId` passed to `OrdersService.create(userId, dto)` is the verified `x-user-id`.

**Market closed**
1. Run `checkFunds`; if it fails, return `400` and store nothing (fail fast). Funds are not reserved (see Step 10).
2. Set `scheduledFor = nextMarketOpen(now)`.
3. Save the order with `status: SCHEDULED`.
4. Start an in-memory timer that calls `executeScheduled(id)` at `scheduledFor`.

**Market open**
1. Take the per-user lock.
2. Run `checkFunds`; if it fails, return `400` and store nothing.
3. Execute (Step 8) and save the order.

## Step 8 — Simulate execution

`execute(order)` (caller holds the user lock):
- **BUY:** balance −= `totalAmount`; holdings[symbol] += quantity.
- **SELL:** balance += `totalAmount`; holdings[symbol] −= quantity.
- Writes balance and holdings via `applyTrade` (one MULTI).
- Sets `status: EXECUTED` and `executedAt`.

## Step 9 — Run scheduled orders

`executeScheduled(id)`:
1. Load the order; skip it unless it is still `SCHEDULED`.
2. Take the per-user lock and re-run `checkFunds` (funds may have changed since it was placed).
3. Pass → execute and save as `EXECUTED`.
   Fail → save as `FAILED` with `failureReason`.

Timers are cleared on module shutdown (`onModuleDestroy`).

## Step 10 — Concurrency

`withUserLock(userId, fn)` chains a user's trades on an in-memory promise so balance/holdings read-modify-write steps never interleave.

**Limitations**
- **Single instance only.** The lock and the scheduling timers live in process memory. Multiple instances sharing one Redis would need a Redis-based lock and a shared scheduler (for example, a sorted set of due orders polled by a worker).
- **Scheduled orders don't reserve funds.** The check when an order is placed sees only the current balance and holdings. Several scheduled orders, or a scheduled order followed by an immediate one, can each pass on their own, and the extra ones end up `FAILED` at the next open. Reserving funds (an "available" vs "settled" balance) would make the placement-time check reliable.
- **Timers don't survive a restart.** This is consistent with the "data must not survive restart" rule, since scheduled orders are wiped on boot as well.

## Step 11 — Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/orders` | Place an order |
| `GET` | `/orders` | The caller's order history, newest first. `?offset=` (default 0), `?limit=` (1–100, default 50); total in `X-Total-Count` header |
| `GET` | `/orders/:id` | One order (UUID); `404` if missing or another user's |
| `GET` | `/orders/portfolio` | The caller's wallet balance and holdings |

All routes need `x-api-key` and `x-user-id`.

### Example

Request:
```json
POST /orders
x-api-key: <PARTNER_API_KEY>
x-user-id: demo-user

{
  "type": "BUY",
  "orderList": [{ "symbol": "AAPL", "quantity": 1.5 }]
}
```

Response (market closed):
```json
{
  "id": "db5a3c98-48df-414f-89d2-4c5d4657482e",
  "createdAt": "2026-11-30T07:27:24.543Z",
  "userId": "demo-user",
  "type": "BUY",
  "status": "SCHEDULED",
  "totalAmount": 150,
  "orders": [{ "symbol": "AAPL", "quantity": 1.5, "price": 100, "amount": 150 }],
  "scheduledFor": "2026-11-30T14:30:00.000Z"
}
```

Insufficient funds:
```json
{ "message": ["Insufficient TSLA quantity: required 50, available 5"], "error": "Bad Request", "statusCode": 400 }
```

### Order record fields

| Field | Notes |
| --- | --- |
| `id`, `createdAt` | UUID, ISO timestamp |
| `userId` | the verified `x-user-id` header |
| `type` | from the request body |
| `status` | `SCHEDULED` \| `EXECUTED` \| `FAILED` |
| `totalAmount` | sum of line amounts |
| `orders` | `{ symbol, name?, price, quantity, amount }[]` |
| `scheduledFor` | set when placed while the market is closed |
| `executedAt` | set on execution |
| `failureReason` | set when a scheduled order fails its re-check |

## Step 12 — Tests

- `src/common/market-hours.spec.ts` — session boundaries, weekends, EST vs EDT, the DST switch weekend.
- `src/orders/orders.service.spec.ts` — real `OrdersRepository` on `ioredis-mock` with a faked clock:
  - BUY executes when open and debits the wallet
  - SELL credits the wallet and removes fully sold positions
  - BUY over balance is rejected and nothing is stored
  - SELL over holdings is rejected (including repeated symbols and unheld symbols)
  - closed market schedules for the next open, then executes on schedule
  - scheduled order is marked `FAILED` if funds are gone at execution time
  - quantities over the current decimal-places setting are rejected, and raising the setting allows them
  - history is returned newest first and paged with offset/limit
  - history and lookups are scoped to the order's user, including scheduled orders after they run
- `src/orders/dto/create-order.dto.spec.ts`: price and symbol validation; a body `userId` is stripped.
- `src/orders/orders.controller.spec.ts`: controller wiring.
- `test/orders.e2e-spec.ts`: the full app over HTTP:
  - the seeded portfolio
  - execution when open, and scheduling when closed
  - the 400 cases
  - history with `X-Total-Count`
  - the user is taken from the header; users can't see each other's orders
  - every 401/403 auth case, with the key checked before the user

Run: `yarn test` (unit) and `yarn test:e2e`.
