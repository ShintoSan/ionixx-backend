import { Injectable, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { CreateOrderSplitterDto } from './dto/create-order-splitter.dto';
import { UpdateOrderSplitterDto } from './dto/update-order-splitter.dto';
import Decimal from 'decimal.js';
import { FIXED_PRICE, QUANTITY_DECIMAL_PLACES } from '../common/constant';
import { OrderSplitterRepository } from './order-splitter.repository';

@Injectable()
export class OrderSplitterService implements OnApplicationBootstrap {
  constructor(private readonly orderSplitterRepository: OrderSplitterRepository) {}

  // Redis outlives app restarts, so wipe our keys on boot: data must not survive a restart.
  async onApplicationBootstrap() {
    await this.orderSplitterRepository.clear();
  }

  async create(createOrderSplitterDto: CreateOrderSplitterDto) {
    const { model, type, modelName } = createOrderSplitterDto;
    const totalAmount = new Decimal(createOrderSplitterDto.totalAmount);

    const orders = model.map((element) => {
      const price = new Decimal(element.price || FIXED_PRICE);
      const amount = totalAmount
        .times(element.sharePercentage)
        .dividedBy(100)
        .toDecimalPlaces(2, Decimal.ROUND_DOWN);
      const quantity = amount
        .dividedBy(price)
        .toDecimalPlaces(QUANTITY_DECIMAL_PLACES, Decimal.ROUND_DOWN);

      return {
        ...element,
        price: price.toNumber(),
        amount: amount.toNumber(),
        quantity: quantity.toNumber(),
      };
    });

    return this.orderSplitterRepository.save({
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      modelName,
      type,
      amount: totalAmount.toNumber(),
      orders,
    });
  }

  findAll() {
    return this.orderSplitterRepository.findAll();
  }

  async findOne(id: string) {
    const order = await this.orderSplitterRepository.findById(id);
    if (!order) throw new NotFoundException(`Order ${id} not found`);
    return order;
  }

  update(id: number, updateOrderSplitterDto: UpdateOrderSplitterDto) {
    return `This action updates a #${id} orderSplitter`;
  }

  remove(id: number) {
    return `This action removes a #${id} orderSplitter`;
  }
}
