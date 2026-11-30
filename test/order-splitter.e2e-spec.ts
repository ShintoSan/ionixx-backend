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

const growth = {
  type: 'BUY',
  totalAmount: 100,
  modelName: 'Growth',
  model: [
    { symbol: 'AAPL', sharePercentage: 60 },
    { symbol: 'TSLA', sharePercentage: 40, price: 333 },
  ],
};

describe('/order-splitter (e2e)', () => {
  let app: INestApplication;
  const http = () => partnerHttp(app);

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
    jest.useRealTimers();
  });
  beforeEach(() => setNow(MARKET_OPEN_TUESDAY));

  describe('POST /order-splitter', () => {
    it('splits the amount by the model, using the partner price over the fixed $100', async () => {
      const { body } = await http()
        .post('/order-splitter')
        .send(growth)
        .expect(201);

      expect(body).toMatchObject({
        id: expect.any(String),
        createdAt: MARKET_OPEN_TUESDAY,
        modelName: 'Growth',
        type: 'BUY',
        amount: 100,
        investedAmount: 99.96,
        uninvestedAmount: 0.04,
        marketOpen: true,
        executeAt: MARKET_OPEN_TUESDAY,
        orders: [
          {
            symbol: 'AAPL',
            sharePercentage: 60,
            price: 100,
            amount: 60,
            quantity: 0.6,
            value: 60,
          },
          {
            symbol: 'TSLA',
            sharePercentage: 40,
            price: 333,
            amount: 40,
            quantity: 0.12,
            value: 39.96,
          },
        ],
      });
    });

    it('schedules execution for the next market open when the market is closed', async () => {
      setNow(SATURDAY);
      const { body } = await http()
        .post('/order-splitter')
        .send(growth)
        .expect(201);
      expect(body).toMatchObject({
        marketOpen: false,
        executeAt: NEXT_MONDAY_OPEN,
      });
    });

    it('makes line amounts add up to the total', async () => {
      const thirds = [33.33, 33.33, 33.34].map((sharePercentage, i) => ({
        symbol: `S${i}`,
        sharePercentage,
      }));
      const { body } = await http()
        .post('/order-splitter')
        .send({ ...growth, totalAmount: 10, model: thirds })
        .expect(201);
      expect(body.orders.map((o: { amount: number }) => o.amount)).toEqual([
        3.33, 3.33, 3.34,
      ]);
    });

    it('normalises type and symbols', async () => {
      const { body } = await http()
        .post('/order-splitter')
        .send({
          ...growth,
          type: 'sell',
          model: [{ symbol: ' aapl ', sharePercentage: 100 }],
        })
        .expect(201);
      expect(body).toMatchObject({
        type: 'SELL',
        orders: [{ symbol: 'AAPL' }],
      });
    });

    it.each([
      [
        'percentages not totalling 100',
        { model: [{ symbol: 'AAPL', sharePercentage: 90 }] },
        'Total sharePercentage must be 100, got 90',
      ],
      ['an unknown type', { type: 'HOLD' }, 'type must be one of: BUY, SELL'],
      [
        'a non-numeric totalAmount',
        { totalAmount: 'abc' },
        'totalAmount must be a number with at most 2 decimal places',
      ],
      [
        'a zero price',
        { model: [{ symbol: 'AAPL', sharePercentage: 100, price: 0 }] },
        'AAPL price must be a positive number',
      ],
      [
        'a line too small to buy any shares',
        {
          totalAmount: 0.05,
          model: [{ symbol: 'AAPL', sharePercentage: 100 }],
        },
        'AAPL amount 0.05 is too small for any shares at price 100 (minimum 0.10)',
      ],
      [
        'a duplicate symbol',
        {
          model: [
            { symbol: 'AAPL', sharePercentage: 50 },
            { symbol: 'aapl', sharePercentage: 50 },
          ],
        },
        'model must not contain duplicate symbol: AAPL',
      ],
    ])('rejects %s with 400', async (_, override, message) => {
      const { body } = await http()
        .post('/order-splitter')
        .send({ ...growth, ...override })
        .expect(400);
      expect(body).toEqual({
        statusCode: 400,
        error: 'Bad Request',
        message: [message],
      });
    });
  });

  describe('history', () => {
    it('GET /order-splitter/:id returns a stored split', async () => {
      const { body: created } = await http()
        .post('/order-splitter')
        .send(growth)
        .expect(201);
      const { body } = await http()
        .get(`/order-splitter/${created.id}`)
        .expect(200);
      expect(body).toEqual(created);
    });

    it('GET /order-splitter/:id returns 404 for an unknown id and 400 for a non-UUID', async () => {
      await http()
        .get('/order-splitter/3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b')
        .expect(404);
      await http().get('/order-splitter/not-a-uuid').expect(400);
    });

    it('GET /order-splitter pages newest first and reports the total in X-Total-Count', async () => {
      const before = Number(
        (await http().get('/order-splitter').expect(200)).headers[
          'x-total-count'
        ],
      );
      // History is ordered by createdAt, so date these after every other split in this file.
      const later = Date.parse('2027-01-05T15:00:00.000Z');
      const ids: string[] = [];
      for (let i = 1; i <= 3; i++) {
        setNow(new Date(later + i * 60_000).toISOString());
        ids.unshift(
          (await http().post('/order-splitter').send(growth).expect(201)).body
            .id,
        );
      }

      const res = await http()
        .get('/order-splitter?offset=1&limit=2')
        .expect(200);
      expect(res.headers['x-total-count']).toBe(String(before + 3));
      expect(res.body.map((s: { id: string }) => s.id)).toEqual(
        ids.slice(1, 3),
      );

      await http().get('/order-splitter?limit=101').expect(400);
    });

    it('does not allow editing or deleting history', async () => {
      const { body } = await http()
        .post('/order-splitter')
        .send(growth)
        .expect(201);
      await http()
        .patch(`/order-splitter/${body.id}`)
        .send({ totalAmount: 5 })
        .expect(404);
      await http().delete(`/order-splitter/${body.id}`).expect(404);
      await http().get(`/order-splitter/${body.id}`).expect(200);
    });
  });

  describe('auth', () => {
    it('rejects requests without a valid partner x-api-key', async () => {
      const raw = () => request(app.getHttpServer());
      const { body } = await raw()
        .post('/order-splitter')
        .send(growth)
        .expect(401);
      expect(body.message).toBe('Invalid or missing x-api-key');
      await raw().get('/order-splitter').set('x-api-key', 'wrong').expect(401);
      await raw()
        .get('/order-splitter')
        .set('x-api-key', PARTNER_KEY)
        .expect(200);
    });
  });
});
