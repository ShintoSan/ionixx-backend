# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

NestJS 10 proof-of-concept for a robo-advisor: an order splitter (model portfolio + amount → per-stock amount/quantity), order execution against a user's wallet/holdings, and order history. The brief is `docs/requirement.md`; design notes are in `docs/order-execution.md` and `docs/order-splitter.md` (the latter lists known gaps against the brief); `docs/auth.md` is the partner-key + `x-user-id` auth design.

## Commands

Package manager is yarn.

```bash
yarn start:dev                      # watch mode, default port 4002
yarn build && yarn start:prod       # output is dist/src/main (libs/ sits outside src, so dist mirrors the repo root)
yarn lint                           # eslint --fix over src, libs, test
yarn format                         # prettier (single quotes, trailing commas); covers src and test only, not libs
yarn test                           # unit tests (jest rootDir is src/, *.spec.ts)
npx jest src/orders/orders.service.spec.ts      # single file
npx jest -t 'schedules for the next market open' # single test by name
yarn test:e2e                       # test/*.e2e-spec.ts (full app, in-memory Redis)
npx tsc --noEmit                    # type-check
docker compose up --build           # container, in-memory Redis
REDIS_MODE=redis docker compose --profile redis up --build  # container + real Redis
```

Swagger UI is served at `/docs` (OpenAPI JSON at `/docs-json`), set up in `src/swagger.ts`. `@nestjs/swagger` is on 7.x to match NestJS 10; the 12.x originally installed requires NestJS 12 and is ESM-only (Jest can't load it). Check peer deps before upgrading it. Keep `@ApiProperty` on DTOs and the `*-response.dto.ts` models in sync when changing request/response shapes.

## Architecture

**Module wiring.** `AppModule` imports `ConfigModule` (from `libs/common`, imported by relative path since there is no tsconfig path alias), `RedisModule`, `OrderSplitterModule` and `OrdersModule`, and applies `ResponseTimeMiddleware` to every route. `SettingsModule` is not in `AppModule`: the feature modules import it. `helmet`, `compression`, `@nestjs/throttler`, `@nestjs/terminus` and `nestjs-pino` are in `package.json` but nothing uses them yet.

**Redis is the only store.** `src/common/redis/redis.module.ts` is a global module providing `REDIS_CLIENT`. With `REDIS_MODE=memory` (the default) it is an in-process `ioredis-mock`; with `REDIS_MODE=redis` it connects to `REDIS_HOST`/`REDIS_PORT` (defaults `localhost:6379`). `docker-compose.yml` has a `redis` profile that runs a Redis container; the multi-stage `Dockerfile` runs `node dist/src/main` as the `node` user.

**"Data must not survive restart"** is enforced by each feature service calling its repository's `clear()` in `onApplicationBootstrap`. Any new store must do the same, and must only delete its own key prefix (SCAN + DEL, never FLUSHDB).

**Storage pattern.** Repositories extend `RedisRecordRepository` (`src/common/redis/redis-record.repository.ts`) with a key prefix: a JSON doc at `<prefix>:order:<id>` plus a sorted set `<prefix>:orders` scored by `createdAt`, read newest-first via `findAll(offset, limit)`; `count()` gives the total, which list endpoints return in the `X-Total-Count` header (body stays a plain array; query via `PaginationQueryDto`). Prefixes in use: `order-splitter`, `orders`. Secondary indexes are added by overriding `indexKeysFor(record)` (written in the same MULTI as the save) and read with `findPage(index, offset, limit)`. The orders repo also keeps `orders:wallet:<userId>` (decimal string), `orders:holdings:<userId>` (hash symbol → quantity) and `orders:user:<userId>:orders` (per-user index; orders endpoints list and look up only the caller's orders).

**Money and quantities** use `decimal.js` throughout and are stored as decimal strings in Redis; convert to `number` only in responses. Price defaults to `FIXED_PRICE` ($100) unless the request supplies one. Split amounts are allocated to the cent with the largest-remainder method (`allocateAmounts`) so they always sum to the total; quantities always round DOWN, and the shortfall is reported as `value` / `investedAmount` / `uninvestedAmount` rather than hidden. Quantity precision comes from `SettingsService.getQuantityDecimalPlaces()` (`src/settings/`), read per request: an admin-set value in the Redis hash `settings:app` (via `PATCH /admin/settings`), else the `QUANTITY_DECIMAL_PLACES` env var (2–7, default 3; range constants in `libs/common/src/config/config.constants.ts`). Because it's runtime data, DTO decorators can't enforce it; the orders flow checks quantity decimals in `OrdersService`. Service specs mock `SettingsService` (`{ getQuantityDecimalPlaces: async () => 3 }`).

**Order execution flow** (`src/orders/orders.service.ts`): check market hours (`src/common/market-hours.ts`, Mon–Fri 09:30–16:00 America/New_York, DST-aware via `Intl`, no holidays) → check balance (BUY) or holdings (SELL) → either execute now or save as `SCHEDULED` with an in-memory `setTimeout` that re-checks funds at the next open and marks the order `EXECUTED` or `FAILED`. Balance/holdings updates are serialised by an in-memory per-user promise lock, so this is correct only for a single app instance. A `demo-user` (from `DEMO_USER` in `constant.ts`) is seeded on boot.

**Admin routes** (`/admin/*`) use `AdminApiKeyGuard` (`src/common/guards/`): `x-api-key` header must match the `ADMIN_API_KEY` env var; if it's unset the admin API returns 403.

**Partner auth.** `/order-splitter/*` uses `PartnerApiKeyGuard` (`x-api-key` must match `PARTNER_API_KEY`; unset → 403). `/orders/*` uses `PartnerApiKeyGuard` then `PartnerUserGuard`, in that order. `PartnerUserGuard` checks `x-user-id` via `UserVerificationService` (`src/users/`, a mock over `MOCK_USERS` in `constant.ts`) and sets `req.userId`, which handlers read with `@CurrentUserId()`. The user never comes from the body, and orders endpoints only see the caller's orders. Both key guards compare keys with `matchesApiKey` (timing-safe). Swagger: the orders controller declares one `@ApiSecurity` object holding both schemes (AND), not two decorators (OR). E2E tests send the partner key with `partnerHttp(app)` from `test/utils/app.ts`; orders tests add `.set('x-user-id', ...)`.

**Validation.** A global `ValidationPipe` (`validationPipeOptions` in `src/app.setup.ts`) runs with `whitelist` + `transform` + `stopAtFirstError`, and `src/common/validation-exception.factory.ts` flattens nested errors into a string array, prefixing messages with the item's `symbol` when present. Custom validators go in `src/common/validators/` (`@SumEquals` requires model percentages to total exactly 100; `@UniqueBy('symbol')` rejects repeated stocks) and input transforms in `src/common/transformers/` (`@ToUpperCase` for `type`, `@NormalizeSymbol` trims and uppercases every `symbol`, which holdings keys rely on).

## Testing conventions

App-level setup (global `ValidationPipe`, Swagger) lives in `configureApp()` in `src/app.setup.ts`, not in `main.ts`, so e2e tests run with the same validation; add new global setup there. E2E tests use `createTestApp()` and `setNow(iso)` from `test/utils/app.ts` (`setNow` fakes only `Date`, to pin the market open or closed). `test/setup-env.ts` pins env vars before `AppModule` loads, overriding `.env`. Each e2e file shares one app, so state carries over between its tests, and history is ordered by `createdAt`.

DTO specs use `bodyValidator(Dto, type?)` from `src/common/testing/validate-body.ts`, which runs input through a `ValidationPipe` built from the shared `validationPipeOptions` and returns the flattened error messages.

Service specs use the real repository over `new RedisMock()` provided as `REDIS_CLIENT`, and call `onApplicationBootstrap()` in `beforeEach` to reset state (ioredis-mock instances can share data). For time-dependent logic use `jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] })` with `jest.setSystemTime(...)`; faking those primitives hangs ioredis-mock. Call `executeScheduled(id)` directly rather than advancing timers.
