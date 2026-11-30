# Order Splitter — Gap Analysis & Step-wise Fix Guide

`POST /order-splitter` takes a model portfolio and a total amount and returns the amount and quantity of each stock to buy or sell. This guide lists what the current implementation is missing against `docs/requirement.md` and the steps to close each gap.

## Current state

| Requirement | Status |
| --- | --- |
| Split amount by model portfolio percentages | Done |
| Quantity per stock based on price | Done |
| Fixed price $100, partner price takes priority | Done — price must be > 0 (Step 7) |
| BUY and SELL order types | Done — `BUY` / `SELL`, case-insensitive (Step 5) |
| Historic orders | Done (`GET /order-splitter` paged with `offset`/`limit`, `GET /order-splitter/:id`) (Step 11) |
| Data does not survive restart | Done (keys cleared on boot) |
| When the orders should be executed | Done — `marketOpen` + `executeAt` in the response (Step 1) |
| Response times in ms in the console | Done — `ResponseTimeMiddleware` logs every request (Step 2) |
| Configurable quantity decimal places | Done — env default + admin API `PATCH /admin/settings`, stored in Redis (Step 3) |
| Endpoints and data formats defined | Done — Swagger UI at `/docs` + README (Step 4) |

## Files

| File | Purpose |
| --- | --- |
| `src/order-splitter/order-splitter.controller.ts` | HTTP endpoints |
| `src/order-splitter/order-splitter.service.ts` | Split calculation |
| `src/order-splitter/order-splitter.repository.ts` | Redis storage (extends `RedisRecordRepository`) |
| `src/order-splitter/dto/create-order-splitter.dto.ts` | Request body |
| `src/order-splitter/dto/model-portfolio.dto.ts` | Model portfolio line |
| `src/common/market-hours.ts` | `isMarketOpen()` / `nextMarketOpen()` (reusable) |
| `src/common/constant.ts` | `FIXED_PRICE`, market hours |
| `libs/common/src/config/config.module.ts` | Env validation (incl. `QUANTITY_DECIMAL_PLACES`) |
| `src/main.ts` | App bootstrap (calls `configureApp` from `src/app.setup.ts`) |

---

## Part A — Missing requirements

### Step 1 — Return when the orders should be executed ✅ Done

**Gap:** the response has no execution time; markets are open Monday–Friday.

1. In `OrderSplitterService.create()`, compute `const now = new Date()`.
2. Reuse `nextMarketOpen(now)` from `src/common/market-hours.ts` (returns `now` if the market is open).
3. Add to the stored record and response:
   - `executeAt`: ISO timestamp from `nextMarketOpen(now)`
   - `marketOpen`: `isMarketOpen(now)`
4. Add a test in `order-splitter.service.spec.ts` with a faked clock: weekday open → `executeAt` equals now; Saturday → next Monday 09:30 New York.

### Step 2 — Log response times in milliseconds ✅ Done

**Gap:** no timing instrumentation.

- Built as `src/common/middleware/response-time.middleware.ts`, registered for all routes in `AppModule.configure()`.
- Uses `process.hrtime.bigint()` at request start and logs on the response `finish` event: `[ResponseTime] POST /order-splitter 201 - 3.93ms`.
- Middleware rather than an interceptor so 404s and validation/other errors are timed with their real status code.
- No `X-Response-Time` header (headers are already sent at `finish`).

### Step 3 — Make quantity decimal places configurable ✅ Done

**Gap:** `QUANTITY_DECIMAL_PLACES` was validated in `config.module.ts` but the code used a hard-coded constant `3`.

- `QUANTITY_DECIMAL_PLACES` env var (integer 2–7, default 3) is the **default**. An out-of-range value stops the app at startup with a config validation error.
- An admin can change it at runtime (see *Admin settings API* below). The value is stored in Redis, so every app instance sees it.
- `OrderSplitterService` and `OrdersService` call `SettingsService.getQuantityDecimalPlaces()` on every request (Redis value, else env default) and round quantities down to that many decimals.
- The constant was removed from `src/common/constant.ts`.
- `OrderListDTO` can't use the config value in a decorator (decorators run before the config is loaded), so `OrdersService.create()` checks each quantity's decimals and returns `400 ["AAPL quantity must be a number with at most 3 decimal places"]`.
- Tests cover the default (3) and a 5-decimal setting.

Example: `QUANTITY_DECIMAL_PLACES=5 yarn start:dev` → $100 at $3 per share gives `quantity: 33.33333`.

#### Admin settings API

Module: `src/settings/` (`SettingsController`, `SettingsService`, `SettingsRepository`). Range constants are shared with env validation in `libs/common/src/config/config.constants.ts`.

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| `GET` | `/admin/settings` | — | `{ quantityDecimalPlaces, source: "default" \| "admin", updatedAt }` |
| `PATCH` | `/admin/settings` | `{ "quantityDecimalPlaces": 5 }` (integer 2–7) | same as GET, after the update |

- **Auth:** header `x-api-key` must equal the `ADMIN_API_KEY` env var (min 16 chars), compared in constant time (`src/common/guards/admin-api-key.guard.ts`).
  - missing / wrong key → `401`; `ADMIN_API_KEY` not set → `403` (admin API disabled).
- **Redis:** hash `settings:app` with fields `quantityDecimalPlaces` and `updatedAt`. Cleared on boot like other data, so a restart resets to the env default.
- Already-placed orders are not affected; the new value applies to the next request.

```bash
ADMIN_API_KEY=local-admin-key-123456 yarn start:dev
curl -X PATCH localhost:4002/admin/settings \
  -H 'x-api-key: local-admin-key-123456' -H 'content-type: application/json' \
  -d '{"quantityDecimalPlaces":5}'
```

### Step 4 — Document endpoints and data formats ✅ Done

**Gap:** `@nestjs/swagger` was installed but not set up; `README.md` was the Nest starter.

- **Version fix:** `@nestjs/swagger` 12 requires NestJS 12 (this app is NestJS 10) and is ESM-only, which also broke Jest. Downgraded to `@nestjs/swagger@^7.4.2`, the NestJS 10 line.
- **Swagger UI** at `/docs`, OpenAPI JSON at `/docs-json`. Set up in `src/swagger.ts`, called from `configureApp()` in `src/app.setup.ts`.
- **Request DTOs** have `@ApiProperty` with examples, ranges and descriptions.
- **Response models** (documentation only): `OrderSplitResponse`, `OrderResponse`, `PortfolioResponse`, `SettingsResponse`, and a shared `ErrorResponse` (`src/common/dto/error-response.dto.ts`).
- **Controllers** have `@ApiTags`, `@ApiOperation` and their success/error responses. Admin routes declare the `x-api-key` security scheme, so Swagger UI's *Authorize* button works.
- **Hidden:** `GET /`.
- **README.md** rewritten: setup, env variables, endpoint list, rules (price, market hours, rounding, errors), examples, scripts.

---

## Part B — Validation gaps (`create-order-splitter.dto.ts`, `model-portfolio.dto.ts`)

### Step 5 — Restrict `type` to BUY / SELL ✅ Done
`CreateOrderSplitterDto.type` now has `@IsEnum(orderType)` and is typed as `orderType`, matching the orders DTO.
- Case-insensitive: `buy`, `Sell`, etc. are uppercased before validation (`@ToUpperCase()`, `src/common/transformers/to-upper-case.ts`) and stored as `BUY` / `SELL`. `POST /orders` does the same.
- `HOLD`, `""`, `"buy "` (no trimming) or a number → `400 ["type must be one of: BUY, SELL"]` (previously stored as-is).
- Missing → `400 ["type is required."]`.
- Tests: `src/order-splitter/dto/create-order-splitter.dto.spec.ts` runs the DTO through the same `ValidationPipe` options as `main.ts`.

### Step 6 — Validate `totalAmount` ✅ Done
`totalAmount` previously had only `@IsDefined`: `"abc"` reached `new Decimal()` and caused a **500**, and `-50`, `0` and `100.999` were accepted. It now has `@Type(() => Number)`, `@IsNumber({ maxDecimalPlaces: 2 })`, `@IsPositive()` and `@Max(MAX_TOTAL_AMOUNT)` (`src/common/constant.ts`, $1,000,000,000).

| Input | Result |
| --- | --- |
| `100`, `0.01`, `"250.5"` (numeric string, converted) | accepted |
| `"abc"`, `100.999` | `400 totalAmount must be a number with at most 2 decimal places` |
| `0`, `-50`, `""` | `400 totalAmount must be a positive number` |
| `1e30` | `400 totalAmount must not be greater than 1000000000` |
| missing / `null` | `400 totalAmount is required.` |

Tests: `src/order-splitter/dto/create-order-splitter.dto.spec.ts`.

### Step 7 — Fix `price: 0` ✅ Done
`@Min(0)` allowed 0, and the service used `price || FIXED_PRICE`, so `price: 0` was silently priced at **$100**. The same bug existed in `POST /orders`; both are fixed.
- `price` is `@IsPositive()` in `ModelPortfolioDTO` and `OrderListDTO`: `0` or negative → `400 ["AAPL price must be a positive number"]`.
- Both services use `price ?? FIXED_PRICE`, so only a missing or `null` price falls back to $100.
- Tests: price cases in `create-order-splitter.dto.spec.ts` and the new `src/orders/dto/create-order.dto.spec.ts`. Both use the shared helper `src/common/testing/validate-body.ts`, which runs a body through the same `ValidationPipe` options as `main.ts`.

### Step 8 — Reject duplicate symbols ✅ Done
A model could list the same stock twice (`AAPL` + `AAPL`, or `aapl` + `AAPL` as two different stocks).
- **Normalisation:** `@NormalizeSymbol()` (`src/common/transformers/normalize-symbol.ts`) trims and uppercases `symbol` before validation, in both `ModelPortfolioDTO` and `OrderListDTO`. `" tsla"` → `TSLA`; whitespace-only → `400 ["model.0.symbol should not be empty"]`.
- **Uniqueness:** `@UniqueBy('symbol')` (`src/common/validators/unique-by.validator.ts`) on `model` → `400 ["model must not contain duplicate symbol: AAPL"]`, listing every duplicated symbol once.
- **Orders:** repeated symbols are still allowed in `POST /orders` (the funds check sums them). Normalisation also fixed a bug there: `SELL aapl` used to find 0 holdings because they are stored under `AAPL`.
- Tests: symbol cases in `create-order-splitter.dto.spec.ts` and `src/orders/dto/create-order.dto.spec.ts`.

### Step 9 — Remove the client-settable `uuid` ✅ Done
`CreateOrderSplitterDto.uuid` was never used (the service generates `id`), but it was validated: `"uuid": "not-a-uuid"` rejected the whole request with `400 ["uuid must be a UUID"]`.
- Removed the field (and its `@IsUUID`, `randomUUID` default and `@ApiHideProperty`). A client-sent `uuid` is now dropped by the pipe's `whitelist` and the split is created normally.
- `CreateOrderDTO` (orders) already had no `uuid`.
- Test: `create-order-splitter.dto.spec.ts`.

---

## Part C — Broken or unfinished code

### Step 10 — Remove `PATCH` / `DELETE /order-splitter/:id` ✅ Done
Both returned **200** with placeholder text (`This action removes a #NaN orderSplitter`, from `+id` on a UUID) and changed nothing: a "deleted" split was still returned by `GET`, and any id "succeeded". Historic splits are a record and should not be edited or deleted.
- Removed both routes, `update()` / `remove()` in `OrderSplitterService`, and `dto/update-order-splitter.dto.ts`.
- `PATCH` / `DELETE /order-splitter/:id` now return `404 Cannot PATCH …` / `Cannot DELETE …` (Nest's default for unknown routes).

### Step 11 — Add paging to history ✅ Done
History returned only the newest 50 records with no way to reach older ones, and `?offset=&limit=` were ignored. Applied to both `GET /order-splitter` and `GET /orders`.
- Query: `?offset=` (integer ≥ 0, default 0) and `?limit=` (integer 1–100, default 50), validated by `PaginationQueryDto` (`src/common/dto/pagination-query.dto.ts`). Invalid → `400`, e.g. `["limit must not be greater than 100"]`.
- Body is still a plain JSON array (newest first), so existing clients are unaffected.
- Total count in the `X-Total-Count` response header, from `ZCARD` on the index (`RedisRecordRepository.count()`).
- Offset past the end → `200 []` with the real total.
- Example with 60 splits: `?offset=50&limit=20` → 10 items, `X-Total-Count: 60`.
- Tests: `pagination-query.dto.spec.ts`, and a paging case in `orders.service.spec.ts` against the real repository.

### Step 12 — Delete the empty entity ✅ Done
Removed `src/order-splitter/entities/order-splitter.entity.ts` (an empty class nothing imported) and the now-empty `entities/` folder.

### Step 13 — Fix the controller spec ✅ Done (with Step 4)
The swagger downgrade in Step 4 lets Jest load the spec, and it now provides a mock `OrderSplitterService`.

### Step 14 — Add e2e tests ✅ Done
The only e2e test checked `GET /` returned "Hello World!". It also built the app without `main.ts`'s setup (no `ValidationPipe`, error format or Swagger), so bad input would have returned 201 in tests and 400 in the real app.

**Shared setup**
- `src/app.setup.ts` — `configureApp(app)` (global `ValidationPipe` + Swagger) and `validationPipeOptions`. Used by `main.ts`, the e2e tests, and the DTO unit-test helper (`src/common/testing/validate-body.ts`), so there is one copy of the pipe options.
- `test/setup-env.ts` (jest `setupFiles`) pins `REDIS_MODE=memory`, `QUANTITY_DECIMAL_PLACES=3` and a test `ADMIN_API_KEY` before `AppModule` loads, overriding any local `.env`.
- `test/utils/app.ts` — `createTestApp()` (full `AppModule` + `configureApp`, logging off; built once per file and closed in `afterAll`) and `setNow(iso)`, which fakes only `Date` so the market can be pinned open (Tuesday) or closed (Saturday) while HTTP and Redis use real timers.

**Coverage (28 tests, `yarn test:e2e`)**

| File | Covers |
| --- | --- |
| `test/order-splitter.e2e-spec.ts` | split with fixed vs partner price; `executeAt` open vs closed; type/symbol normalisation; 400s for percentages ≠ 100, bad type, non-numeric amount, zero price, duplicate symbol; `GET /:id` 200/404/400; paging + `X-Total-Count`; `PATCH`/`DELETE` → 404 |
| `test/orders.e2e-spec.ts` | seeded portfolio; BUY/SELL executed while open with wallet and holdings updated; 400s for insufficient balance, over-selling, unheld stock, too many decimals (nothing changes); SCHEDULED while closed; history + `X-Total-Count`; 404 |
| `test/settings.e2e-spec.ts` | 401 without/with wrong key; env default; `PATCH` to 5 changes the next split's quantity; out-of-range → 400 |
| `test/app.e2e-spec.ts` | OpenAPI document lists every API route; unknown route → 404 |

The `403` "admin API disabled" case stays in the guard's unit test: `ADMIN_API_KEY` is fixed when `AppModule` loads.

---

## Part D — Smaller points

### Rounding remainder ✅ Done

The splitter rounded down twice and reported neither loss:
1. Line **amounts** were rounded down to the cent, so they could add up to less than `totalAmount` ($10 at 33.33/33.33/33.34 % → 3.33 × 3 = **$9.99**).
2. **Quantities** are rounded down to the decimal places setting, so a quantity costs less than its amount — the README example's TSLA line said `amount: 40` but 0.12 × $333 = **$39.96**; $100 of a $3,000 share bought only $99. A tiny split ($0.05 in thirds) returned 201 with quantity 0 on every line.

Fix (response fields are added; none changed):
- **Exact cents:** `allocateAmounts()` (`src/order-splitter/allocate-amounts.ts`) uses the largest-remainder method — round every share down, then hand the lost cents to the lines that lost the most (ties → earlier line). Amounts always add up to `totalAmount`, each within a cent of its exact share. $10 thirds → 3.33 / 3.33 / **3.34**.
- **Quantities still round down** (rounding up could exceed the budget on a BUY).
- **Reported leftover:** each line has `value` (quantity × price); the split has `investedAmount` (sum of values) and `uninvestedAmount` (`amount − investedAmount`). README example → `investedAmount: 99.96`, `uninvestedAmount: 0.04`.
- **Too-small lines rejected:** a line whose quantity rounds to 0 → `400 ["AAPL amount 0.03 is too small for any shares at price 100 (minimum 0.10)"]`, one message per line. The minimum depends on the price and the current decimal places setting.
- Tests: `allocate-amounts.spec.ts` (incl. 2,000 random splits that must add up exactly), new cases in `order-splitter.service.spec.ts` and `test/order-splitter.e2e-spec.ts`.

### SELL has no holdings check ✅ Decided: by design (option A)

The splitter computes SELL exactly like BUY and checks no holdings (or, for BUY, no balance). This matches the requirement, which only asks for a breakdown of a model portfolio and an amount; the splitter has no `userId` and is a **calculation only**.

- Balance (BUY) and holdings (SELL) are checked when orders are placed with `POST /orders`, which also handles scheduling and history (`docs/order-execution.md`).
- To act on a split, the client places its lines (`symbol`, `quantity`, `price`) as an order.
- Stated in Swagger (`POST /order-splitter` description) and the README.
- Options considered and not taken: an optional `userId` on the split for a dry-run check (B), and `POST /order-splitter/:id/orders` to turn a split into an order (C). C is the natural next step if partners want splits placed directly.

## Suggested order of work

**Status:** all steps (Parts A–D) are done or decided. Follow-ups found during the Part B analysis and not yet handled: blank `userId` in orders, the 1% minimum on `sharePercentage`, no limit on the number of stocks in a model, and whether to reject unknown fields (`forbidNonWhitelisted`).

1. Steps 1–4 (explicit requirements)
2. Steps 5–9 (validation)
3. Steps 10–14 (cleanup and tests)
4. Part D if time allows
