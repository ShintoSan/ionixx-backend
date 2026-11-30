import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../common/redis/redis.constants';

const PREFIX = 'settings';
const SETTINGS_KEY = `${PREFIX}:app`;

/** Admin-managed settings, stored as one Redis hash: settings:app -> { field: value }. */
@Injectable()
export class SettingsRepository {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async get(field: string): Promise<string | null> {
    return this.redis.hget(SETTINGS_KEY, field);
  }

  async getAll(): Promise<Record<string, string>> {
    return this.redis.hgetall(SETTINGS_KEY);
  }

  async set(values: Record<string, string>): Promise<void> {
    await this.redis.hset(SETTINGS_KEY, values);
  }

  /** Removes only this repository's keys (never FLUSHDB). */
  async clear(): Promise<void> {
    let cursor = '0';
    do {
      const [next, keys] = await this.redis.scan(
        cursor,
        'MATCH',
        `${PREFIX}:*`,
        'COUNT',
        500,
      );
      if (keys.length) await this.redis.del(...keys);
      cursor = next;
    } while (cursor !== '0');
  }
}
