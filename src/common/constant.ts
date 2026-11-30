export const FIXED_PRICE = 100;

// Upper bound for an order-splitter totalAmount (USD). Keeps amounts well within exact JSON-number range.
export const MAX_TOTAL_AMOUNT = 1_000_000_000;

// Quantity precision is configurable: QUANTITY_DECIMAL_PLACES env var (default 3, range 2–7),
// read through ConfigService — see libs/common/src/config/config.module.ts.

// Market session (NYSE-style regular hours), Monday–Friday.
export const MARKET_TIMEZONE = 'America/New_York';
export const MARKET_OPEN = { hour: 9, minute: 30 };
export const MARKET_CLOSE = { hour: 16, minute: 0 };

// Seeded on boot so the wallet / holdings checks can be exercised (data is wiped on restart).
export const DEMO_USER = {
  userId: 'demo-user',
  balance: 10000,
  holdings: { AAPL: 10, TSLA: 5 } as Record<string, number>,
};

// Users the partner may act for (mock verification, see src/users/user-verification.service.ts).
// 'empty-user' has no wallet or holdings, so tests can exercise insufficient-funds paths.
export const MOCK_USERS: readonly string[] = [DEMO_USER.userId, 'empty-user'];
