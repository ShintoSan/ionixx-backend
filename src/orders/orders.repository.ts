import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../common/redis/redis.constants';
import {
  RedisRecordRepository,
  StoredRecord,
} from '../common/redis/redis-record.repository';

const PREFIX = 'orders';
const walletKey = (userId: string) => `${PREFIX}:wallet:${userId}`;
const holdingsKey = (userId: string) => `${PREFIX}:holdings:${userId}`;
const userIndexKey = (userId: string) => `${PREFIX}:user:${userId}:orders`;

export type OrderStatus = 'EXECUTED' | 'SCHEDULED' | 'FAILED';

export interface OrderLine {
  symbol: string;
  name?: string;
  price: number;
  quantity: number;
  amount: number;
}

export interface StoredTrade extends StoredRecord {
  userId: string;
  type: 'BUY' | 'SELL';
  status: OrderStatus;
  totalAmount: number;
  orders: OrderLine[];
  scheduledFor?: string;
  executedAt?: string;
  failureReason?: string;
}

/**
 * Orders are stored like order-splitter records (orders:order:<id> + orders:orders index).
 * Each user also has a wallet balance (orders:wallet:<userId>, decimal string) and
 * holdings (orders:holdings:<userId>, hash of symbol -> decimal-string quantity), and a
 * per-user index (orders:user:<userId>:orders, sorted set by createdAt) for scoped listing.
 */
@Injectable()
export class OrdersRepository extends RedisRecordRepository<StoredTrade> {
  constructor(@Inject(REDIS_CLIENT) redis: Redis) {
    super(redis, PREFIX);
  }

  protected indexKeysFor(trade: StoredTrade): string[] {
    return [...super.indexKeysFor(trade), userIndexKey(trade.userId)];
  }

  async countForUser(userId: string): Promise<number> {
    return this.redis.zcard(userIndexKey(userId));
  }

  async findAllForUser(
    userId: string,
    offset = 0,
    limit = 50,
  ): Promise<StoredTrade[]> {
    return this.findPage(userIndexKey(userId), offset, limit);
  }

  async getBalance(userId: string): Promise<string> {
    return (await this.redis.get(walletKey(userId))) ?? '0';
  }

  async getHoldings(userId: string): Promise<Record<string, string>> {
    return this.redis.hgetall(holdingsKey(userId));
  }

  /** Writes the post-trade balance and holdings in one MULTI. Zero quantities are removed. */
  async applyTrade(
    userId: string,
    balance: string,
    holdings: Record<string, string>,
  ): Promise<void> {
    const tx = this.redis.multi().set(walletKey(userId), balance);
    for (const [symbol, quantity] of Object.entries(holdings)) {
      if (Number(quantity) === 0) tx.hdel(holdingsKey(userId), symbol);
      else tx.hset(holdingsKey(userId), symbol, quantity);
    }
    await tx.exec();
  }

  async seedUser(
    userId: string,
    balance: number,
    holdings: Record<string, number>,
  ): Promise<void> {
    const tx = this.redis.multi().set(walletKey(userId), String(balance));
    for (const [symbol, quantity] of Object.entries(holdings)) {
      tx.hset(holdingsKey(userId), symbol, String(quantity));
    }
    await tx.exec();
  }
}
