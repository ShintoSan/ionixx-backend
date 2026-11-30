// Runs before each e2e test file (jest-e2e.json "setupFiles"), i.e. before AppModule and its
// ConfigModule load. Real env vars take precedence over a local .env file, so these pin the
// values tests rely on regardless of the developer's .env.
process.env.REDIS_MODE = 'memory';
process.env.QUANTITY_DECIMAL_PLACES = '3';
process.env.ADMIN_API_KEY = 'e2e-admin-key-0123456789';
process.env.PARTNER_API_KEY = 'e2e-partner-key-0123456789';
