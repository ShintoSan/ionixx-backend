import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { OrderSplitterService } from './order-splitter.service';
import { OrderSplitterRepository } from './order-splitter.repository';

describe('OrderSplitterService', () => {
  let service: OrderSplitterService;
  const repository = {
    save: jest.fn((o) => Promise.resolve(o)),
    findById: jest.fn(),
    findAll: jest.fn(),
    clear: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [OrderSplitterService, { provide: OrderSplitterRepository, useValue: repository }],
    }).compile();

    service = module.get<OrderSplitterService>(OrderSplitterService);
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
      orders: [
        { symbol: 'AAPL', price: 100, amount: 60, quantity: 0.6 },
        { symbol: 'TSLA', price: 333, amount: 40, quantity: 0.12 },
      ],
    });
    expect(result.id).toBeDefined();
    expect(repository.save).toHaveBeenCalledWith(result);
  });

  it('throws NotFound for an unknown id', async () => {
    repository.findById.mockResolvedValue(null);
    await expect(service.findOne('missing')).rejects.toBeInstanceOf(NotFoundException);
  });
});
