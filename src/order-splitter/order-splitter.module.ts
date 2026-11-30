import { Module } from '@nestjs/common';
import { OrderSplitterService } from './order-splitter.service';
import { OrderSplitterController } from './order-splitter.controller';
import { OrderSplitterRepository } from './order-splitter.repository';

@Module({
  controllers: [OrderSplitterController],
  providers: [OrderSplitterService, OrderSplitterRepository],
})
export class OrderSplitterModule {}
