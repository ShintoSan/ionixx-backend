import { Module } from '@nestjs/common';
import { OrderSplitterService } from './order-splitter.service';
import { OrderSplitterController } from './order-splitter.controller';
import { OrderSplitterRepository } from './order-splitter.repository';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [SettingsModule],
  controllers: [OrderSplitterController],
  providers: [OrderSplitterService, OrderSplitterRepository],
})
export class OrderSplitterModule {}
