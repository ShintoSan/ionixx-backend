import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { OrderSplitterService } from './order-splitter.service';
import { OrderSplitterRepository } from './order-splitter.repository';
import { SettingsService } from '../settings/settings.service';

describe('OrderSplitterService', () => {
  let service: OrderSplitterService;
  const repository = {
    save: jest.fn((o) => Promise.resolve(o)),
    findById: jest.fn(),
    findAll: jest.fn(),
    clear: jest.fn(),
  };

  const body = {
    type: 'BUY',
    modelName: 'Growth',
    totalAmount: 100,
    model: [{ symbol: 'AAPL', sharePercentage: 100 }],
  } as any;

  afterEach(() => jest.useRealTimers());

  const createService = async (quantityDecimalPlaces = 3) => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrderSplitterService,
        { provide: OrderSplitterRepository, useValue: repository },
        {
          provide: SettingsService,
          useValue: {
            getQuantityDecimalPlaces: async () => quantityDecimalPlaces,
          },
        },
      ],
    }).compile();
    return module.get<OrderSplitterService>(OrderSplitterService);
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    service = await createService();
  });

  it('splits the amount and stores the result', async () => {
    const result = await service.create({
      type: 'BUY',
      modelName: 'Growth',
      totalAmount: 100,
      model: [
        { symbol: 'AAPL', sharePercentage: 60 },
        { symbol: 'TSLA', sharePercentage: 40, price: 333 },
      ],
    } as any);

    expect(result).toMatchObject({
      type: 'BUY',
      modelName: 'Growth',
      amount: 100,
      investedAmount: 99.96,
      uninvestedAmount: 0.04, // 0.12 TSLA × 333 = 39.96, not 40
      orders: [
        { symbol: 'AAPL', price: 100, amount: 60, quantity: 0.6, value: 60 },
        {
          symbol: 'TSLA',
          price: 333,
          amount: 40,
          quantity: 0.12,
          value: 39.96,
        },
      ],
    });
    expect(result.id).toBeDefined();
    expect(repository.save).toHaveBeenCalledWith(result);
  });

  it('executes now when the market is open', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-01T15:00:00Z')); // Tue 10:00 New York
    const result = await service.create(body);
    expect(result).toMatchObject({
      marketOpen: true,
      executeAt: '2026-12-01T15:00:00.000Z',
    });
  });

  it('schedules for the next market open when closed', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-05T15:00:00Z')); // Saturday
    const result = await service.create(body);
    expect(result).toMatchObject({
      marketOpen: false,
      executeAt: '2026-12-07T14:30:00.000Z',
    }); // Mon 09:30
  });

  it('rounds quantities down to the current quantity decimal places setting', async () => {
    const split = (svc: OrderSplitterService) =>
      svc.create({
        ...body,
        model: [{ symbol: 'AAPL', sharePercentage: 100, price: 3 }],
      });

    expect((await split(service)).orders[0].quantity).toBe(33.333); // default 3
    expect((await split(await createService(5))).orders[0].quantity).toBe(
      33.33333,
    );
  });

  it('makes line amounts add up to the total, giving the lost cent to the line that lost most', async () => {
    const result = await service.create({
      ...body,
      totalAmount: 10,
      model: [
        { symbol: 'A', sharePercentage: 33.33 },
        { symbol: 'B', sharePercentage: 33.33 },
        { symbol: 'C', sharePercentage: 33.34 },
      ],
    });

    expect(result.orders.map((o) => o.amount)).toEqual([3.33, 3.33, 3.34]); // previously 3.33 × 3 = 9.99
    expect(result.orders.map((o) => o.quantity)).toEqual([0.033, 0.033, 0.033]);
    expect(result).toMatchObject({
      investedAmount: 9.9,
      uninvestedAmount: 0.1,
    });
  });

  it('reports what an expensive share leaves uninvested', async () => {
    const result = await service.create({
      ...body,
      model: [{ symbol: 'NVR', sharePercentage: 100, price: 3000 }],
    });
    expect(result).toMatchObject({
      investedAmount: 99,
      uninvestedAmount: 1,
      orders: [{ quantity: 0.033, value: 99 }],
    });
  });

  it('rejects lines too small to buy any shares, and stores nothing', async () => {
    const request = service.create({
      ...body,
      totalAmount: 0.05,
      model: [
        { symbol: 'A', sharePercentage: 50 },
        { symbol: 'B', sharePercentage: 50, price: 5 },
      ],
    });

    await expect(request).rejects.toBeInstanceOf(BadRequestException);
    await expect(request).rejects.toMatchObject({
      response: {
        message: [
          'A amount 0.03 is too small for any shares at price 100 (minimum 0.10)',
        ],
      },
    });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('throws NotFound for an unknown id', async () => {
    repository.findById.mockResolvedValue(null);
    await expect(service.findOne('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
