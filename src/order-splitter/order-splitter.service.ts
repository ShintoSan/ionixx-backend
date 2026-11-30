import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { CreateOrderSplitterDto } from './dto/create-order-splitter.dto';
import Decimal from 'decimal.js';
import { FIXED_PRICE } from '../common/constant';
import {
  OrderSplitterRepository,
  StoredOrder,
} from './order-splitter.repository';
import { Page } from '../common/dto/pagination-query.dto';
import { isMarketOpen, nextMarketOpen } from '../common/market-hours';
import { SettingsService } from '../settings/settings.service';
import { allocateAmounts } from './allocate-amounts';

@Injectable()
export class OrderSplitterService implements OnApplicationBootstrap {
  constructor(
    private readonly orderSplitterRepository: OrderSplitterRepository,
    private readonly settingsService: SettingsService,
  ) {}

  // Redis outlives app restarts, so wipe our keys on boot: data must not survive a restart.
  async onApplicationBootstrap() {
    await this.orderSplitterRepository.clear();
  }

  async create(createOrderSplitterDto: CreateOrderSplitterDto) {
    const { model, type, modelName } = createOrderSplitterDto;
    const now = new Date();
    const quantityDecimalPlaces =
      await this.settingsService.getQuantityDecimalPlaces();
    const totalAmount = new Decimal(createOrderSplitterDto.totalAmount);

    // 1. Amounts: exact to the cent and summing to totalAmount (largest-remainder method).
    const amounts = allocateAmounts(
      totalAmount,
      model.map((element) => element.sharePercentage),
    );

    // 2. Quantities: rounded DOWN so a line never costs more than its amount. `value` is what
    //    that quantity actually costs; the gap to `amount` is reported as uninvestedAmount.
    const tooSmall: string[] = [];
    const orders = model.map((element, i) => {
      const price = new Decimal(element.price ?? FIXED_PRICE);
      const amount = amounts[i];
      const quantity = amount
        .dividedBy(price)
        .toDecimalPlaces(quantityDecimalPlaces, Decimal.ROUND_DOWN);
      if (quantity.isZero()) {
        const minimum = price
          .times(new Decimal(10).pow(-quantityDecimalPlaces))
          .toDecimalPlaces(2, Decimal.ROUND_UP);
        tooSmall.push(
          `${element.symbol} amount ${amount.toFixed(2)} is too small for any shares at price ${price} (minimum ${minimum.toFixed(2)})`,
        );
      }

      return {
        ...element,
        price: price.toNumber(),
        amount: amount.toNumber(),
        quantity: quantity.toNumber(),
        value: quantity.times(price).toNumber(),
      };
    });
    if (tooSmall.length) throw new BadRequestException(tooSmall);

    const investedAmount = Decimal.sum(...orders.map((o) => o.value));

    return this.orderSplitterRepository.save({
      id: randomUUID(),
      createdAt: now.toISOString(),
      modelName,
      type,
      amount: totalAmount.toNumber(),
      investedAmount: investedAmount.toNumber(),
      uninvestedAmount: totalAmount.minus(investedAmount).toNumber(),
      // Markets are open Mon–Fri; if closed now, the orders should run at the next open.
      marketOpen: isMarketOpen(now),
      executeAt: nextMarketOpen(now).toISOString(),
      orders,
    });
  }

  async findAll(offset: number, limit: number): Promise<Page<StoredOrder>> {
    const [items, total] = await Promise.all([
      this.orderSplitterRepository.findAll(offset, limit),
      this.orderSplitterRepository.count(),
    ]);
    return { items, total };
  }

  async findOne(id: string) {
    const order = await this.orderSplitterRepository.findById(id);
    if (!order) throw new NotFoundException(`Order ${id} not found`);
    return order;
  }
}
