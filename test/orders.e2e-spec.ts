import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, MARKET_OPEN_TUESDAY, NEXT_MONDAY_OPEN, SATURDAY, setNow } from './utils/app';

// demo-user is seeded on boot with $10,000, 10 AAPL and 5 TSLA. Tests in this file run in
// order against one app, so balances carry over from test to test.
const USER = 'demo-user';

describe('/orders (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const placeOrder = (type: string, orderList: object[]) =>
    http().post('/orders').send({ userId: USER, type, orderList });
  const portfolio = async () => (await http().get(`/orders/users/${USER}/portfolio`).expect(200)).body;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
    jest.useRealTimers();
  });
  beforeEach(() => setNow(MARKET_OPEN_TUESDAY));

  it('starts with the seeded demo portfolio', async () => {
    expect(await portfolio()).toEqual({ userId: USER, balance: 10000, holdings: { AAPL: 10, TSLA: 5 } });
  });

  it('executes a BUY immediately while the market is open', async () => {
    const { body } = await placeOrder('BUY', [{ symbol: 'aapl', quantity: 2, price: 150 }]).expect(201);

    expect(body).toMatchObject({
      status: 'EXECUTED',
      type: 'BUY',
      totalAmount: 300,
      executedAt: MARKET_OPEN_TUESDAY,
      orders: [{ symbol: 'AAPL', price: 150, quantity: 2, amount: 300 }],
    });
    expect(await portfolio()).toMatchObject({ balance: 9700, holdings: { AAPL: 12, TSLA: 5 } });
  });

  it('executes a SELL and removes a fully sold position', async () => {
    await placeOrder('SELL', [{ symbol: 'TSLA', quantity: 5 }]).expect(201);
    expect(await portfolio()).toEqual({ userId: USER, balance: 10200, holdings: { AAPL: 12 } });
  });

  it.each([
    ['BUY over the wallet balance', 'BUY', [{ symbol: 'AAPL', quantity: 200 }], 'Insufficient wallet balance: required 20000, available 10200'],
    ['SELL of more than is held', 'SELL', [{ symbol: 'AAPL', quantity: 13 }], 'Insufficient AAPL quantity: required 13, available 12'],
    ['SELL of a stock not held', 'SELL', [{ symbol: 'NVDA', quantity: 1 }], 'Insufficient NVDA quantity: required 1, available 0'],
    ['too many quantity decimals', 'BUY', [{ symbol: 'AAPL', quantity: 1.2345 }], 'AAPL quantity must be a number with at most 3 decimal places'],
  ])('rejects a %s with 400 and changes nothing', async (_, type, orderList, message) => {
    const { body } = await placeOrder(type, orderList).expect(400);
    expect(body.message).toEqual([message]);
    expect(await portfolio()).toMatchObject({ balance: 10200, holdings: { AAPL: 12 } });
  });

  it('schedules for the next open when the market is closed, without touching the wallet', async () => {
    setNow(SATURDAY);
    const { body } = await placeOrder('BUY', [{ symbol: 'AAPL', quantity: 1 }]).expect(201);

    expect(body).toMatchObject({ status: 'SCHEDULED', scheduledFor: NEXT_MONDAY_OPEN });
    expect(body.executedAt).toBeUndefined();
    expect((await portfolio()).balance).toBe(10200);

    const { body: stored } = await http().get(`/orders/${body.id}`).expect(200);
    expect(stored).toEqual(body);
  });

  it('lists order history newest first with X-Total-Count', async () => {
    const res = await http().get('/orders?limit=1').expect(200);
    expect(res.headers['x-total-count']).toBe('3'); // BUY, SELL, scheduled BUY
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ status: 'SCHEDULED' });
  });

  it('returns 404 for an unknown order', async () => {
    await http().get('/orders/3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b').expect(404);
  });
});
