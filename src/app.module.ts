import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { OrderSplitterModule } from './order-splitter/order-splitter.module';
import { ConfigModule } from '../libs/common/src/config/config.module';
import { RedisModule } from './common/redis/redis.module';
import { OrdersModule } from './orders/orders.module';
import { ResponseTimeMiddleware } from './common/middleware/response-time.middleware';

@Module({
  imports: [ConfigModule, RedisModule, OrderSplitterModule, OrdersModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(ResponseTimeMiddleware).forRoutes('*');
  }
}
