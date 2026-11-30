import {
  Global,
  Inject,
  Logger,
  Module,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import RedisMock from 'ioredis-mock';

import { REDIS_CLIENT } from './redis.constants';
export { REDIS_CLIENT };

const logger = new Logger('RedisModule');

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Redis => {
        // Default: in-process Redis (ioredis-mock). No server needed; data lives in app memory.
        if (config.get('REDIS_MODE') !== 'redis') {
          logger.log('Using in-memory Redis (ioredis-mock)');
          return new RedisMock() as unknown as Redis;
        }

        const host = config.get<string>('REDIS_HOST');
        const port = Number(config.get('REDIS_PORT'));
        logger.log(`Connecting to Redis at ${host}:${port}`);
        return new Redis({ host, port });
      },
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule implements OnModuleDestroy {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async onModuleDestroy() {
    await this.redis.quit();
  }
}
