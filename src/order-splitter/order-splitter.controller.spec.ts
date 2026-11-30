import { Test, TestingModule } from '@nestjs/testing';
import { OrderSplitterController } from './order-splitter.controller';
import { OrderSplitterService } from './order-splitter.service';

describe('OrderSplitterController', () => {
  let controller: OrderSplitterController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrderSplitterController],
      providers: [{ provide: OrderSplitterService, useValue: {} }],
    }).compile();

    controller = module.get<OrderSplitterController>(OrderSplitterController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
