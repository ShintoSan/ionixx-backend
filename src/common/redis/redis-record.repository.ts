import Redis from 'ioredis';

export interface StoredRecord {
  id: string;
  createdAt: string;
  [key: string]: unknown;
}

/**
 * Stores JSON records in Redis under a key prefix:
 *   <prefix>:order:<id>  -> JSON document
 *   <prefix>:orders      -> sorted set of ids scored by createdAt (newest first on read)
 */
export abstract class RedisRecordRepository<T extends StoredRecord = StoredRecord> {
  protected constructor(
    protected readonly redis: Redis,
    protected readonly prefix: string,
  ) {}

  protected get indexKey() {
    return `${this.prefix}:orders`;
  }

  protected recordKey(id: string) {
    return `${this.prefix}:order:${id}`;
  }

  async save<R extends T>(record: R): Promise<R> {
    await this.redis
      .multi()
      .set(this.recordKey(record.id), JSON.stringify(record))
      .zadd(this.indexKey, new Date(record.createdAt).getTime(), record.id)
      .exec();
    return record;
  }

  async findById(id: string): Promise<T | null> {
    const raw = await this.redis.get(this.recordKey(id));
    return raw ? JSON.parse(raw) : null;
  }

  async count(): Promise<number> {
    return this.redis.zcard(this.indexKey);
  }

  async findAll(offset = 0, limit = 50): Promise<T[]> {
    const ids = await this.redis.zrevrange(this.indexKey, offset, offset + limit - 1);
    if (!ids.length) return [];
    const rows = await this.redis.mget(ids.map((id) => this.recordKey(id)));
    return rows.filter(Boolean).map((raw) => JSON.parse(raw));
  }

  /** Removes only this repository's keys (never FLUSHDB). */
  async clear(): Promise<void> {
    let cursor = '0';
    do {
      const [next, keys] = await this.redis.scan(cursor, 'MATCH', `${this.prefix}:*`, 'COUNT', 500);
      if (keys.length) await this.redis.del(...keys);
      cursor = next;
    } while (cursor !== '0');
  }
}
