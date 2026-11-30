import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';

export const ADMIN_KEY = process.env.ADMIN_API_KEY;
export const PARTNER_KEY = process.env.PARTNER_API_KEY;

/** Supertest agent that sends the partner `x-api-key` on every request. */
export const partnerHttp = (app: INestApplication) =>
  request.agent(app.getHttpServer()).set('x-api-key', PARTNER_KEY);

/** Full app (AppModule + main.ts setup) on in-memory Redis, logging off. Data is fresh per app. */
export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = configureApp(moduleRef.createNestApplication({ logger: false }));
  await app.init();
  return app;
}

/**
 * Pins `new Date()` / `Date.now()` without faking timers, so HTTP and Redis keep working.
 * Market hours: Mon–Fri 09:30–16:00 America/New_York.
 */
export function setNow(iso: string) {
  jest.useFakeTimers({
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
  jest.setSystemTime(new Date(iso));
}

export const MARKET_OPEN_TUESDAY = '2026-12-01T15:00:00.000Z'; // Tue 10:00 New York
export const SATURDAY = '2026-12-05T15:00:00.000Z';
export const NEXT_MONDAY_OPEN = '2026-12-07T14:30:00.000Z'; // Mon 09:30 New York
