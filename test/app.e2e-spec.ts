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
    const { body } = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    expect(Object.keys(body.paths).sort()).toEqual([
      '/admin/settings',
      '/order-splitter',
      '/order-splitter/{id}',
      '/orders',
      '/orders/portfolio',
      '/orders/{id}',
    ]);
  });

  it('documents which headers each API needs', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    expect(body.components.securitySchemes).toMatchObject({
      'admin-api-key': { type: 'apiKey', in: 'header', name: 'x-api-key' },
      'partner-api-key': { type: 'apiKey', in: 'header', name: 'x-api-key' },
      'user-id': { type: 'apiKey', in: 'header', name: 'x-user-id' },
    });
    const security = (path: string, method: string) =>
      body.paths[path][method].security;
    expect(security('/order-splitter', 'post')).toEqual([
      { 'partner-api-key': [] },
    ]);
    expect(security('/orders', 'post')).toEqual([
      { 'partner-api-key': [], 'user-id': [] },
    ]);
    expect(security('/orders/portfolio', 'get')).toEqual([
      { 'partner-api-key': [], 'user-id': [] },
    ]);
    expect(security('/admin/settings', 'get')).toEqual([
      { 'admin-api-key': [] },
    ]);
    expect(body.paths['/orders/{id}'].get.responses).toHaveProperty('401');
    expect(body.paths['/orders/{id}'].get.responses).toHaveProperty('403');
  });

  it('returns 404 for unknown routes', async () => {
    await request(app.getHttpServer()).get('/nope').expect(404);
  });
});
