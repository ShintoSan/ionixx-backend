export const FIXED_PRICE = 100;

export const QUANTITY_DECIMAL_PLACES = 3;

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
