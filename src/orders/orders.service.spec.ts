import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import RedisMock from 'ioredis-mock';
import { OrdersService } from './orders.service';
import { OrdersRepository } from './orders.repository';
import { REDIS_CLIENT } from '../common/redis/redis.constants';
import { orderType } from './dto/create-order.dto';

const USER = 'demo-user'; // seeded with $10,000, 10 AAPL, 5 TSLA
const TUESDAY_OPEN = new Date('2026-12-01T15:00:00Z'); // 10:00 New York
const SATURDAY = new Date('2026-12-05T15:00:00Z');
const NEXT_MONDAY_OPEN = '2026-12-07T14:30:00.000Z'; // 09:30 New York (EST)

describe('OrdersService', () => {
  let service: OrdersService;
  let module: TestingModule;

  const order = (type: orderType, orderList: any[], userId = USER) =>
    service.create({ userId, type, orderList } as any);

  beforeEach(async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    jest.setSystemTime(TUESDAY_OPEN);
    module = await Test.createTestingModule({
      providers: [
        OrdersService,
        OrdersRepository,
        { provide: REDIS_CLIENT, useValue: new RedisMock() },
      ],
    }).compile();
    service = module.get(OrdersService);
    await service.onApplicationBootstrap();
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
    expect(await service.findOne(result.id)).toEqual(result);
  });

  it('executes a SELL, credits the wallet and removes fully sold positions', async () => {
    const result = await order(orderType.SELL, [{ symbol: 'TSLA', quantity: 5 }]);

    expect(result.status).toBe('EXECUTED');
    expect(await service.getPortfolio(USER)).toMatchObject({ balance: 10500, holdings: { AAPL: 10 } });
  });

  it('rejects a BUY that exceeds the wallet balance', async () => {
    await expect(order(orderType.BUY, [{ symbol: 'AAPL', quantity: 101 }])).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect((await service.getPortfolio(USER)).balance).toBe(10000);
    expect(await service.findAll()).toHaveLength(0);
  });

  it('rejects a SELL of more than is held, summing repeated symbols', async () => {
    await expect(
      order(orderType.SELL, [
        { symbol: 'AAPL', quantity: 6 },
        { symbol: 'AAPL', quantity: 5 },
      ]),
    ).rejects.toThrow(BadRequestException);
    await expect(order(orderType.SELL, [{ symbol: 'NVDA', quantity: 1 }])).rejects.toThrow(
      BadRequestException,
    );
  });

  it('schedules for the next market open when closed, then executes on schedule', async () => {
    jest.setSystemTime(SATURDAY);
    const scheduled = await order(orderType.BUY, [{ symbol: 'AAPL', quantity: 1 }]);

    expect(scheduled).toMatchObject({ status: 'SCHEDULED', scheduledFor: NEXT_MONDAY_OPEN });
    expect((await service.getPortfolio(USER)).balance).toBe(10000);

    jest.setSystemTime(new Date(NEXT_MONDAY_OPEN));
    const executed = await service.executeScheduled(scheduled.id);

    expect(executed).toMatchObject({ status: 'EXECUTED', executedAt: NEXT_MONDAY_OPEN });
    expect((await service.getPortfolio(USER)).balance).toBe(9900);
  });

  it('marks a scheduled order FAILED if funds are gone by execution time', async () => {
    jest.setSystemTime(SATURDAY);
    const first = await order(orderType.SELL, [{ symbol: 'TSLA', quantity: 5 }]);
    const second = await order(orderType.SELL, [{ symbol: 'TSLA', quantity: 5 }]);

    jest.setSystemTime(new Date(NEXT_MONDAY_OPEN));
    await service.executeScheduled(first.id);
    const failed = await service.executeScheduled(second.id);

    expect(failed.status).toBe('FAILED');
    expect(failed.failureReason).toMatch(/Insufficient TSLA/);
  });

  it('lists orders newest first', async () => {
    const a = await order(orderType.BUY, [{ symbol: 'AAPL', quantity: 1 }]);
    jest.setSystemTime(new Date(TUESDAY_OPEN.getTime() + 1000));
    const b = await order(orderType.BUY, [{ symbol: 'AAPL', quantity: 1 }]);

    expect((await service.findAll()).map((o) => o.id)).toEqual([b.id, a.id]);
  });
});
