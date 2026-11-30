import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp } from './utils/app';

describe('App (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(() => app.close());

  it('serves the OpenAPI document with every API route', async () => {
    const { body } = await request(app.getHttpServer()).get('/docs-json').expect(200);
    expect(Object.keys(body.paths).sort()).toEqual([
      '/admin/settings',
      '/order-splitter',
      '/order-splitter/{id}',
      '/orders',
      '/orders/users/{userId}/portfolio',
      '/orders/{id}',
    ]);
  });

  it('returns 404 for unknown routes', async () => {
    await request(app.getHttpServer()).get('/nope').expect(404);
  });
});
