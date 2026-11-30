import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  ADMIN_KEY,
  createTestApp,
  partnerHttp,
  MARKET_OPEN_TUESDAY,
  setNow,
} from './utils/app';

// The 403 "ADMIN_API_KEY not set" case is covered by src/common/guards/admin-api-key.guard.spec.ts:
// the key is fixed when AppModule loads, so it can't be unset here.
describe('/admin/settings (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const split = () =>
    partnerHttp(app)
      .post('/order-splitter')
      .send({
        type: 'BUY',
        totalAmount: 100,
        modelName: 'G',
        model: [{ symbol: 'AAPL', sharePercentage: 100, price: 3 }],
      })
      .expect(201)
      .then((res) => res.body.orders[0].quantity);

  beforeAll(async () => {
    app = await createTestApp();
    setNow(MARKET_OPEN_TUESDAY);
  });
  afterAll(async () => {
    await app.close();
    jest.useRealTimers();
  });

  it('rejects a missing or wrong x-api-key with 401', async () => {
    await http().get('/admin/settings').expect(401);
    await http().get('/admin/settings').set('x-api-key', 'wrong').expect(401);
    await http()
      .patch('/admin/settings')
      .send({ quantityDecimalPlaces: 5 })
      .expect(401);
  });

  it('starts from the QUANTITY_DECIMAL_PLACES default', async () => {
    const { body } = await http()
      .get('/admin/settings')
      .set('x-api-key', ADMIN_KEY)
      .expect(200);
    expect(body).toEqual({
      quantityDecimalPlaces: 3,
      source: 'default',
      updatedAt: null,
    });
    expect(await split()).toBe(33.333);
  });

  it('applies an admin change to the next split', async () => {
    const { body } = await http()
      .patch('/admin/settings')
      .set('x-api-key', ADMIN_KEY)
      .send({ quantityDecimalPlaces: 5 })
      .expect(200);

    expect(body).toMatchObject({
      quantityDecimalPlaces: 5,
      source: 'admin',
      updatedAt: MARKET_OPEN_TUESDAY,
    });
    expect(await split()).toBe(33.33333);
  });

  it('rejects an out-of-range value with 400', async () => {
    const { body } = await http()
      .patch('/admin/settings')
      .set('x-api-key', ADMIN_KEY)
      .send({ quantityDecimalPlaces: 9 })
      .expect(400);
    expect(body.message).toEqual([
      'quantityDecimalPlaces must not be greater than 7',
    ]);
  });
});
