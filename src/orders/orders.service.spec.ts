import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import RedisMock from 'ioredis-mock';
import { OrdersService } from './orders.service';
import { OrdersRepository } from './orders.repository';
import { REDIS_CLIENT } from '../common/redis/redis.constants';
import { SettingsService } from '../settings/settings.service';
import { orderType } from './dto/create-order.dto';

const USER = 'demo-user'; // seeded with $10,000, 10 AAPL, 5 TSLA
const OTHER = 'other-user'; // seeded per test with $1,000
const TUESDAY_OPEN = new Date('2026-12-01T15:00:00Z'); // 10:00 New York
const SATURDAY = new Date('2026-12-05T15:00:00Z');
const NEXT_MONDAY_OPEN = '2026-12-07T14:30:00.000Z'; // 09:30 New York (EST)

describe('OrdersService', () => {
  let service: OrdersService;
  let module: TestingModule;

  const order = (type: orderType, orderList: any[], userId = USER) =>
    service.create(userId, { type, orderList } as any);

  const settings = { getQuantityDecimalPlaces: jest.fn() };

  beforeEach(async () => {
    settings.getQuantityDecimalPlaces.mockResolvedValue(3);
    jest.useFakeTimers({
      doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
    });
    jest.setSystemTime(TUESDAY_OPEN);
    module = await Test.createTestingModule({
      providers: [
        OrdersService,
        OrdersRepository,
        { provide: REDIS_CLIENT, useValue: new RedisMock() },
        { provide: SettingsService, useValue: settings },
      ],
    }).compile();
    service = module.get(OrdersService);
    await service.onApplicationBootstrap();
    await module.get(OrdersRepository).seedUser(OTHER, 1000, {});
  });

  afterEach(async () => {
    await module.close();
    jest.useRealTimers();
  });

  it('executes a BUY immediately when the market is open and debits the wallet', async () => {
    const result = await order(orderType.BUY, [
      { symbol: 'AAPL', quantity: 2 },
      { symbol: 'MSFT', quantity: 1.5, price: 400 },
    ]);

    expect(result).toMatchObject({
      status: 'EXECUTED',
      totalAmount: 800,
      orders: [
        { symbol: 'AAPL', price: 100, quantity: 2, amount: 200 },
        { symbol: 'MSFT', price: 400, quantity: 1.5, amount: 600 },
      ],
    });
    expect(await service.getPortfolio(USER)).toEqual({
      userId: USER,
      balance: 9200,
      holdings: { AAPL: 12, TSLA: 5, MSFT: 1.5 },
    });
    expect(await service.findOne(USER, result.id)).toEqual(result);
  });

  it('executes a SELL, credits the wallet and removes fully sold positions', async () => {
    const result = await order(orderType.SELL, [
      { symbol: 'TSLA', quantity: 5 },
    ]);

    expect(result.status).toBe('EXECUTED');
    expect(await service.getPortfolio(USER)).toMatchObject({
      balance: 10500,
      holdings: { AAPL: 10 },
    });
  });

  it('rejects a BUY that exceeds the wallet balance', async () => {
    await expect(
      order(orderType.BUY, [{ symbol: 'AAPL', quantity: 101 }]),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect((await service.getPortfolio(USER)).balance).toBe(10000);
    expect((await service.findAll(USER, 0, 50)).total).toBe(0);
  });

  it('rejects a SELL of more than is held, summing repeated symbols', async () => {
    await expect(
      order(orderType.SELL, [
        { symbol: 'AAPL', quantity: 6 },
        { symbol: 'AAPL', quantity: 5 },
      ]),
    ).rejects.toThrow(BadRequestException);
    await expect(
      order(orderType.SELL, [{ symbol: 'NVDA', quantity: 1 }]),
    ).rejects.toThrow(BadRequestException);
  });

  it('schedules for the next market open when closed, then executes on schedule', async () => {
    jest.setSystemTime(SATURDAY);
    const scheduled = await order(orderType.BUY, [
      { symbol: 'AAPL', quantity: 1 },
    ]);

    expect(scheduled).toMatchObject({
      status: 'SCHEDULED',
      scheduledFor: NEXT_MONDAY_OPEN,
    });
    expect((await service.getPortfolio(USER)).balance).toBe(10000);

    jest.setSystemTime(new Date(NEXT_MONDAY_OPEN));
    const executed = await service.executeScheduled(scheduled.id);

    expect(executed).toMatchObject({
      status: 'EXECUTED',
      executedAt: NEXT_MONDAY_OPEN,
    });
    expect((await service.getPortfolio(USER)).balance).toBe(9900);
  });

  it('marks a scheduled order FAILED if funds are gone by execution time', async () => {
    jest.setSystemTime(SATURDAY);
    const first = await order(orderType.SELL, [
      { symbol: 'TSLA', quantity: 5 },
    ]);
    const second = await order(orderType.SELL, [
      { symbol: 'TSLA', quantity: 5 },
    ]);

    jest.setSystemTime(new Date(NEXT_MONDAY_OPEN));
    await service.executeScheduled(first.id);
    const failed = await service.executeScheduled(second.id);

    expect(failed.status).toBe('FAILED');
    expect(failed.failureReason).toMatch(/Insufficient TSLA/);
  });

  it('rejects quantities with more than the current decimal places setting', async () => {
    await expect(
      order(orderType.BUY, [{ symbol: 'AAPL', quantity: 1.2345 }]),
    ).rejects.toMatchObject({
      response: {
        message: [
          'AAPL quantity must be a number with at most 3 decimal places',
        ],
      },
    });
    await expect(
      order(orderType.BUY, [{ symbol: 'AAPL', quantity: 1.234 }]),
    ).resolves.toMatchObject({
      status: 'EXECUTED',
    });

    settings.getQuantityDecimalPlaces.mockResolvedValue(5); // admin raised it
    await expect(
      order(orderType.BUY, [{ symbol: 'AAPL', quantity: 1.2345 }]),
    ).resolves.toMatchObject({
      status: 'EXECUTED',
    });
  });

  it('lists orders newest first', async () => {
    const a = await order(orderType.BUY, [{ symbol: 'AAPL', quantity: 1 }]);
    jest.setSystemTime(new Date(TUESDAY_OPEN.getTime() + 1000));
    const b = await order(orderType.BUY, [{ symbol: 'AAPL', quantity: 1 }]);

    expect((await service.findAll(USER, 0, 50)).items.map((o) => o.id)).toEqual([
      b.id,
      a.id,
    ]);
  });

  it('pages history with offset/limit and reports the total', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      jest.setSystemTime(new Date(TUESDAY_OPEN.getTime() + i * 1000));
      ids.unshift(
        (await order(orderType.BUY, [{ symbol: 'AAPL', quantity: 1 }])).id,
      ); // newest first
    }

    const page = await service.findAll(USER, 1, 2);
    expect(page.total).toBe(5);
    expect(page.items.map((o) => o.id)).toEqual(ids.slice(1, 3));
    expect((await service.findAll(USER, 4, 50)).items.map((o) => o.id)).toEqual([
      ids[4],
    ]);
    expect((await service.findAll(USER, 10, 50)).items).toEqual([]);
  });

  it("scopes history and lookups to the order's user", async () => {
    const mine = await order(orderType.BUY, [{ symbol: 'AAPL', quantity: 1 }]);
    jest.setSystemTime(new Date(TUESDAY_OPEN.getTime() + 1000));
    const theirs = await order(
      orderType.BUY,
      [{ symbol: 'AAPL', quantity: 2 }],
      OTHER,
    );

    const page = await service.findAll(USER, 0, 50);
    expect(page.total).toBe(1);
    expect(page.items.map((o) => o.id)).toEqual([mine.id]);
    expect((await service.findAll(OTHER, 0, 50)).items).toEqual([theirs]);

    await expect(service.findOne(USER, theirs.id)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.findOne(OTHER, theirs.id)).resolves.toEqual(theirs);
    expect((await service.getPortfolio(OTHER)).balance).toBe(800);
  });

  it('keeps a scheduled order in its user\'s history after it executes', async () => {
    jest.setSystemTime(SATURDAY);
    const scheduled = await order(
      orderType.BUY,
      [{ symbol: 'AAPL', quantity: 1 }],
      OTHER,
    );
    jest.setSystemTime(new Date(NEXT_MONDAY_OPEN));
    await service.executeScheduled(scheduled.id);

    const page = await service.findAll(OTHER, 0, 50);
    expect(page.total).toBe(1);
    expect(page.items[0]).toMatchObject({ id: scheduled.id, status: 'EXECUTED' });
    expect((await service.findAll(USER, 0, 50)).total).toBe(0);
  });
});
