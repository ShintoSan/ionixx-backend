import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../common/redis/redis.constants';
import {
  RedisRecordRepository,
  StoredRecord,
} from '../common/redis/redis-record.repository';

export type StoredOrder = StoredRecord;

@Injectable()
export class OrderSplitterRepository extends RedisRecordRepository<StoredOrder> {
  constructor(@Inject(REDIS_CLIENT) redis: Redis) {
    super(redis, 'order-splitter');
  }
}
