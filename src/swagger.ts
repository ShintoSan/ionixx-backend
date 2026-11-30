import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export const ADMIN_API_KEY_SECURITY = 'admin-api-key';
export const PARTNER_API_KEY_SECURITY = 'partner-api-key';
export const USER_ID_SECURITY = 'user-id';
export const DOCS_PATH = 'docs';

/** Serves Swagger UI at /docs and the OpenAPI JSON at /docs-json. */
export function setupSwagger(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Robo-advisor Orders API')
    .setDescription(
      'Order splitter for model portfolios, order execution against a user wallet, and order history. ' +
        'All bodies are JSON. Amounts are USD; the default share price is 100 unless a price is passed. ' +
        'Markets are open Mon–Fri 09:30–16:00 America/New_York. ' +
        'Auth: /order-splitter and /orders need the partner key in x-api-key; /orders also needs x-user-id ' +
        '(the user the partner acts for); /admin needs the admin key in x-api-key.',
    )
    .setVersion('1.0')
    .addApiKey(
      { type: 'apiKey', in: 'header', name: 'x-api-key' },
      ADMIN_API_KEY_SECURITY,
    )
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: 'x-api-key',
        description: 'Partner (robo-advisor) key: PARTNER_API_KEY',
      },
      PARTNER_API_KEY_SECURITY,
    )
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: 'x-user-id',
        description: 'User the partner acts for (orders only)',
      },
      USER_ID_SECURITY,
    )
    .build();

  SwaggerModule.setup(
    DOCS_PATH,
    app,
    SwaggerModule.createDocument(app, config),
  );
}
