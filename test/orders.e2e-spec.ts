import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  createTestApp,
  partnerHttp,
  PARTNER_KEY,
  MARKET_OPEN_TUESDAY,
  NEXT_MONDAY_OPEN,
  SATURDAY,
  setNow,
} from './utils/app';

// demo-user is seeded on boot with $10,000, 10 AAPL and 5 TSLA. Tests in this file run in
// order against one app, so balances carry over from test to test.
const USER = 'demo-user';
const OTHER_USER = 'empty-user'; // a known user with no wallet or holdings

describe('/orders (e2e)', () => {
  let app: INestApplication;
  const http = () => partnerHttp(app).set('x-user-id', USER);
  const placeOrder = (type: string, orderList: object[]) =>
    http().post('/orders').send({ type, orderList });
  const portfolio = async () =>
    (await http().get('/orders/portfolio').expect(200)).body;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
    jest.useRealTimers();
  });
  beforeEach(() => setNow(MARKET_OPEN_TUESDAY));

  it('starts with the seeded demo portfolio', async () => {
    expect(await portfolio()).toEqual({
      userId: USER,
      balance: 10000,
      holdings: { AAPL: 10, TSLA: 5 },
    });
  });

  it('executes a BUY immediately while the market is open', async () => {
    const { body } = await placeOrder('BUY', [
      { symbol: 'aapl', quantity: 2, price: 150 },
    ]).expect(201);

    expect(body).toMatchObject({
      status: 'EXECUTED',
      type: 'BUY',
      totalAmount: 300,
      executedAt: MARKET_OPEN_TUESDAY,
      orders: [{ symbol: 'AAPL', price: 150, quantity: 2, amount: 300 }],
    });
    expect(await portfolio()).toMatchObject({
      balance: 9700,
      holdings: { AAPL: 12, TSLA: 5 },
    });
  });

  it('executes a SELL and removes a fully sold position', async () => {
    await placeOrder('SELL', [{ symbol: 'TSLA', quantity: 5 }]).expect(201);
    expect(await portfolio()).toEqual({
      userId: USER,
      balance: 10200,
      holdings: { AAPL: 12 },
    });
  });

  it.each([
    [
      'BUY over the wallet balance',
      'BUY',
      [{ symbol: 'AAPL', quantity: 200 }],
      'Insufficient wallet balance: required 20000, available 10200',
    ],
    [
      'SELL of more than is held',
      'SELL',
      [{ symbol: 'AAPL', quantity: 13 }],
      'Insufficient AAPL quantity: required 13, available 12',
    ],
    [
      'SELL of a stock not held',
      'SELL',
      [{ symbol: 'NVDA', quantity: 1 }],
      'Insufficient NVDA quantity: required 1, available 0',
    ],
    [
      'too many quantity decimals',
      'BUY',
      [{ symbol: 'AAPL', quantity: 1.2345 }],
      'AAPL quantity must be a number with at most 3 decimal places',
    ],
  ])(
    'rejects a %s with 400 and changes nothing',
    async (_, type, orderList, message) => {
      const { body } = await placeOrder(type, orderList).expect(400);
      expect(body.message).toEqual([message]);
      expect(await portfolio()).toMatchObject({
        balance: 10200,
        holdings: { AAPL: 12 },
      });
    },
  );

  it('schedules for the next open when the market is closed, without touching the wallet', async () => {
    setNow(SATURDAY);
    const { body } = await placeOrder('BUY', [
      { symbol: 'AAPL', quantity: 1 },
    ]).expect(201);

    expect(body).toMatchObject({
      status: 'SCHEDULED',
      scheduledFor: NEXT_MONDAY_OPEN,
    });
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
    await http()
      .get('/orders/3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b')
      .expect(404);
  });

  it('takes the user only from x-user-id, ignoring a userId in the body', async () => {
    const { body } = await http()
      .post('/orders')
      .send({
        userId: OTHER_USER,
        type: 'BUY',
        orderList: [{ symbol: 'AAPL', quantity: 1 }],
      })
      .expect(201);
    expect(body).toMatchObject({ userId: USER, status: 'EXECUTED' });
    expect((await portfolio()).balance).toBe(10100);
  });

  it("does not show one user's orders to another", async () => {
    const asOther = () => partnerHttp(app).set('x-user-id', OTHER_USER);
    const { body: mine } = await http().get('/orders?limit=1').expect(200);

    await asOther().get(`/orders/${mine[0].id}`).expect(404);
    const res = await asOther().get('/orders').expect(200);
    expect(res.headers['x-total-count']).toBe('0');
    expect(res.body).toEqual([]);
    expect((await asOther().get('/orders/portfolio').expect(200)).body).toEqual(
      { userId: OTHER_USER, balance: 0, holdings: {} },
    );
  });

  it('no longer serves the old per-user portfolio route', async () => {
    await http().get(`/orders/users/${USER}/portfolio`).expect(404);
  });

  it('rejects requests without a valid partner x-api-key', async () => {
    const raw = () => request(app.getHttpServer());
    const { body } = await raw().get('/orders').expect(401);
    expect(body.message).toBe('Invalid or missing x-api-key');
    await raw().get('/orders').set('x-api-key', 'wrong').expect(401);
    await raw()
      .post('/orders')
      .send({ type: 'BUY', orderList: [] })
      .expect(401);
    await raw()
      .get('/orders')
      .set('x-api-key', PARTNER_KEY)
      .set('x-user-id', USER)
      .expect(200);
  });

  it('checks the key before the user, so an invalid key cannot probe user ids', async () => {
    await request(app.getHttpServer())
      .get('/orders')
      .set('x-user-id', 'unknown-user')
      .expect(401)
      .expect((res) => expect(res.body.message).toBe('Invalid or missing x-api-key'));
  });

  it.each([
    ['missing', undefined, 401, 'Missing x-user-id'],
    ['blank', '   ', 401, 'Missing x-user-id'],
    ['unknown', 'unknown-user', 403, 'Unknown user'],
  ])('rejects a %s x-user-id', async (_, userId, status, message) => {
    const req = partnerHttp(app).get('/orders');
    if (userId !== undefined) req.set('x-user-id', userId);
    const { body } = await req.expect(status);
    expect(body.message).toBe(message);
  });
});
