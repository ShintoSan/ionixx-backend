# Auth — Design

Status: **implemented.**

Before this change only `/admin/*` was protected (`AdminApiKeyGuard`: the `x-api-key` header must match `ADMIN_API_KEY`). The order splitter and orders API were open, and `POST /orders` accepted any `userId` in the body without checking it.

## Requirements

1. The robo-advisor (partner) authenticates with an API key on both the **order splitter** (`/order-splitter/*`) and the **order executor** (`/orders/*`).
2. The order executor also requires a **userId**, sent alongside the partner key, which is **verified** (mock for now).
3. Admin auth is unchanged. The root route and Swagger (`/docs`) stay public.

## Headers

| Header | Routes | Value |
| --- | --- | --- |
| `x-api-key` | `/order-splitter/*`, `/orders/*` | Must match `PARTNER_API_KEY` |
| `x-user-id` | `/orders/*` | A user the partner acts for; must pass mock verification |

Admin and partner keys share the `x-api-key` header name. They have different values and protect different routes.

## Error contract

| Case | Status | Message |
| --- | --- | --- |
| `PARTNER_API_KEY` not set | 403 | Partner API is disabled (mirrors the admin guard) |
| `x-api-key` missing or wrong | 401 | Invalid or missing x-api-key |
| `x-user-id` missing or blank (orders) | 401 | Missing x-user-id |
| `x-user-id` not a known user (orders) | 403 | Unknown user |

Guards run key first, then user. A caller without a valid key never reaches the user check, so they can't probe which userIds exist. Errors use the existing `{ statusCode, message, error }` shape (`ErrorResponse`).

## Files

| File | Status | Purpose |
| --- | --- | --- |
| `libs/common/src/config/config.module.ts` | changed | `PARTNER_API_KEY` in the Joi schema |
| `src/common/guards/api-key.util.ts` | new | `matchesApiKey(provided, expected)`: timing-safe compare shared by both key guards |
| `src/common/guards/admin-api-key.guard.ts` | changed | Uses `matchesApiKey` |
| `src/common/guards/partner-api-key.guard.ts` | new | Checks `x-api-key` against `PARTNER_API_KEY` |
| `src/common/guards/partner-user.guard.ts` | new | Checks `x-user-id` and attaches the verified id to the request |
| `src/common/decorators/current-user-id.decorator.ts` | new | `@CurrentUserId()` param decorator |
| `src/users/user-verification.service.ts` | new | Mock `verify(userId)` |
| `src/users/users.module.ts` | new | Exports `UserVerificationService` |
| `src/common/constant.ts` | changed | `MOCK_USERS` list |
| `src/orders/*` | changed | userId comes from the header; reads are scoped per user |
| `src/order-splitter/order-splitter.controller.ts` | changed | Partner key guard |
| `src/swagger.ts` | changed | Security schemes for the partner key and user header |
| `test/setup-env.ts` | changed | Pins `PARTNER_API_KEY` |

---

## Step 1 — Config

Add to the Joi schema in `libs/common/src/config/config.module.ts`:

```ts
// Required in the x-api-key header for /order-splitter and /orders. Unset = partner API disabled.
PARTNER_API_KEY: Joi.string().min(16).optional(),
```

Add it to the README env table and to `.env`, and pin it in `test/setup-env.ts` (for example `e2e-partner-key-0123456789`).

## Step 2 — Shared key comparison

Move the `digest` + `timingSafeEqual` logic out of `AdminApiKeyGuard` into `src/common/guards/api-key.util.ts`:

```ts
export function matchesApiKey(provided: string | undefined, expected: string): boolean
```

It compares SHA-256 digests (fixed length), so timing reveals neither the key's length nor its contents. `AdminApiKeyGuard` keeps its behaviour and just calls the helper.

## Step 3 — `PartnerApiKeyGuard`

Same shape as `AdminApiKeyGuard`, reading `PARTNER_API_KEY` through `ConfigService`:

- Key not configured → `ForbiddenException('Partner API is disabled: PARTNER_API_KEY is not set')`
- Header missing or wrong → `UnauthorizedException('Invalid or missing x-api-key')`

It is applied at controller level with `@UseGuards(PartnerApiKeyGuard)` on `OrderSplitterController` and `OrdersController`.

## Step 4 — Mock user verification

`UserVerificationService` in `src/users/`:

```ts
async verify(userId: string): Promise<boolean>
```

The mock returns `true` when `userId` is in `MOCK_USERS` (`src/common/constant.ts`), which holds `DEMO_USER.userId` plus a second user with no wallet, for tests. The method is async on purpose. A real check, such as a partner callback, an IdP lookup, or a users table, can replace the mock without changing the guard.

## Step 5 — `PartnerUserGuard` and `@CurrentUserId()`

`PartnerUserGuard`:

1. Reads and trims `x-user-id`. If it's missing or blank → `UnauthorizedException('Missing x-user-id')`.
2. Calls `UserVerificationService.verify`. If it returns false → `ForbiddenException('Unknown user')`.
3. Sets `req.userId` to the verified id.

`@CurrentUserId()` is a `createParamDecorator` that returns `req.userId`. `OrdersController` uses `@UseGuards(PartnerApiKeyGuard, PartnerUserGuard)`. The order matters: key first, then user.

## Step 6 — Orders API changes (breaking)

| Before | After |
| --- | --- |
| `POST /orders` body has `userId` | `userId` removed from `CreateOrderDTO`; the service takes it from `@CurrentUserId()` |
| `GET /orders/users/:userId/portfolio` | `GET /orders/portfolio` (user from the header) |
| `GET /orders` lists every user's orders | Lists only the caller's orders |
| `GET /orders/:id` returns any order | 404 if the order belongs to another user |

- The global `ValidationPipe` uses `whitelist`, so a client that still sends `userId` in the body has it silently stripped. The header is the only source of truth.
- Per-user listing needs a second sorted set, `orders:user:<userId>:orders`, scored by `createdAt`. It is written in the same MULTI as the existing save, and `count` and `findAll` are read from it. It is under the `orders:` prefix, so the existing `clear()` (SCAN + DEL on `orders:*`) still resets it on boot.
- `OrdersService.create(userId, dto)` and `getPortfolio(userId)` take the verified id as an argument.
- Scheduled execution (`executeScheduled`) runs with no request and uses the stored `order.userId`, so it is unchanged.

## Step 7 — Order splitter

Add only `@UseGuards(PartnerApiKeyGuard)`. The splitter is a calculation that doesn't touch a user's wallet, so it needs no user header. Its history (`GET /order-splitter`) is scoped to the partner, which today means a single shared history.

## Step 8 — Swagger

In `src/swagger.ts`:

```ts
.addApiKey({ type: 'apiKey', in: 'header', name: 'x-api-key' }, PARTNER_API_KEY_SECURITY)
.addApiKey({ type: 'apiKey', in: 'header', name: 'x-user-id' }, USER_ID_SECURITY)
```

- `OrderSplitterController`: `@ApiSecurity(PARTNER_API_KEY_SECURITY)`
- `OrdersController`: `@ApiSecurity({ [PARTNER_API_KEY_SECURITY]: [], [USER_ID_SECURITY]: [] })`. Both schemes go in one requirement object, which OpenAPI reads as AND. Two separate `@ApiSecurity` decorators would produce two requirement objects, which mean "either one is enough".
- Both: `@ApiUnauthorizedResponse` / `@ApiForbiddenResponse` with `ErrorResponse`
- Remove `userId` from the `CreateOrderDTO` `@ApiProperty` docs, and update the README endpoint table.

---

## Testing

- **Unit:** `partner-api-key.guard.spec.ts` and `partner-user.guard.spec.ts`, modelled on `admin-api-key.guard.spec.ts`. One case per row of the error contract, plus the success path setting `req.userId`.
- **Unit:** `user-verification.service.spec.ts`: known and unknown ids.
- **Service:** `orders.service.spec.ts` passes `userId` as an argument and checks per-user `findAll` / `findOne` isolation.
- **e2e:**
  - Existing splitter and orders tests send `x-api-key`, and orders tests move `userId` to `x-user-id`.
  - New cases: no key → 401, wrong key → 401, key but no user → 401, unknown user → 403.
  - User A can't see user B's order (404) or list it.

## Known limitations / out of scope

- **One partner, one shared key.** No per-partner keys, key rotation, or mapping users to the partner that owns them.
- **No end-user authentication.** The mock trusts the partner's claim about which user it is acting for. That is a normal partner-integration model, but the partner has to be trusted.
- **Static mock user list.** Users created at runtime aren't recognised.
- **No rate limiting.** `@nestjs/throttler` is installed but not wired in.
- **Plain key in env.** In production, keep the key in a secret store and compare against a stored hash.
