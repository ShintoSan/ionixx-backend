import { Inject, Injectable } from "@nestjs/common";
import Redis from "ioredis";
import { REDIS_CLIENT } from "../common/redis/redis.constants";
import { RedisRecordRepository, StoredRecord } from "../common/redis/redis-record.repository";

const PREFIX = 'orders';
const walletKey = (userId: string) => `${PREFIX}:wallet:${userId}`;
const holdingsKey = (userId: string) => `${PREFIX}:holdings:${userId}`;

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
 * holdings (orders:holdings:<userId>, hash of symbol -> decimal-string quantity).
 */
@Injectable()
export class OrdersRepository extends RedisRecordRepository<StoredTrade> {
    constructor(@Inject(REDIS_CLIENT) redis: Redis) {
        super(redis, PREFIX);
    }

    async getBalance(userId: string): Promise<string> {
        return (await this.redis.get(walletKey(userId))) ?? '0';
    }

    async getHoldings(userId: string): Promise<Record<string, string>> {
        return this.redis.hgetall(holdingsKey(userId));
    }

    /** Writes the post-trade balance and holdings in one MULTI. Zero quantities are removed. */
    async applyTrade(userId: string, balance: string, holdings: Record<string, string>): Promise<void> {
        const tx = this.redis.multi().set(walletKey(userId), balance);
        for (const [symbol, quantity] of Object.entries(holdings)) {
            if (Number(quantity) === 0) tx.hdel(holdingsKey(userId), symbol);
            else tx.hset(holdingsKey(userId), symbol, quantity);
        }
        await tx.exec();
    }

    async seedUser(userId: string, balance: number, holdings: Record<string, number>): Promise<void> {
        const tx = this.redis.multi().set(walletKey(userId), String(balance));
        for (const [symbol, quantity] of Object.entries(holdings)) {
            tx.hset(holdingsKey(userId), symbol, String(quantity));
        }
        await tx.exec();
    }
}
