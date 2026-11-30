import {
    BadRequestException,
    Injectable,
    Logger,
    NotFoundException,
    OnApplicationBootstrap,
    OnModuleDestroy,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import Decimal from 'decimal.js';
import { OrderLine, OrdersRepository, StoredTrade } from './orders.repository';
import { CreateOrderDTO, orderType } from './dto/create-order.dto';
import { DEMO_USER, FIXED_PRICE } from '../common/constant';
import { isMarketOpen, nextMarketOpen } from '../common/market-hours';
import { SettingsService } from '../settings/settings.service';
import { Page } from '../common/dto/pagination-query.dto';

@Injectable()
export class OrdersService implements OnApplicationBootstrap, OnModuleDestroy {
    private readonly logger = new Logger(OrdersService.name);
    private readonly timers = new Map<string, NodeJS.Timeout>();
    // Serialises balance/holdings read-modify-write per user (single app instance).
    private readonly userLocks = new Map<string, Promise<unknown>>();

    constructor(
        private readonly orderRepository: OrdersRepository,
        private readonly settingsService: SettingsService,
    ) {}

    // Redis outlives app restarts, so wipe our keys on boot: data must not survive a restart.
    async onApplicationBootstrap() {
        await this.orderRepository.clear();
        await this.orderRepository.seedUser(DEMO_USER.userId, DEMO_USER.balance, DEMO_USER.holdings);
    }

    onModuleDestroy() {
        this.timers.forEach(clearTimeout);
        this.timers.clear();
    }

    async create(createOrderDTO: CreateOrderDTO): Promise<StoredTrade> {
        const { userId, type, orderList } = createOrderDTO;
        const now = new Date();

        const quantityDecimalPlaces = await this.settingsService.getQuantityDecimalPlaces();
        const precisionErrors = orderList
            .filter((item) => new Decimal(item.quantity).decimalPlaces() > quantityDecimalPlaces)
            .map((item) => `${item.symbol} quantity must be a number with at most ${quantityDecimalPlaces} decimal places`);
        if (precisionErrors.length) throw new BadRequestException(precisionErrors);

        const orders: OrderLine[] = orderList.map((item) => {
            const price = new Decimal(item.price ?? FIXED_PRICE);
            const quantity = new Decimal(item.quantity);
            return {
                ...item,
                price: price.toNumber(),
                quantity: quantity.toNumber(),
                amount: price.times(quantity).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
            };
        });

        const trade: StoredTrade = {
            id: randomUUID(),
            createdAt: now.toISOString(),
            userId,
            type,
            status: 'SCHEDULED',
            totalAmount: Decimal.sum(...orders.map((o) => o.amount)).toNumber(),
            orders,
        };

        // 1. Market closed -> validate now (fail fast), store, and execute at the next open.
        if (!isMarketOpen(now)) {
            const problems = await this.checkFunds(trade);
            if (problems.length) throw new BadRequestException(problems);

            trade.scheduledFor = nextMarketOpen(now).toISOString();
            await this.orderRepository.save(trade);
            this.schedule(trade);
            return trade;
        }

        // 2–4. Market open -> check holdings (SELL) / balance (BUY) and execute.
        return this.withUserLock(userId, async () => {
            const problems = await this.checkFunds(trade);
            if (problems.length) throw new BadRequestException(problems);
            await this.execute(trade);
            return this.orderRepository.save(trade);
        });
    }

    async findAll(offset: number, limit: number): Promise<Page<StoredTrade>> {
        const [items, total] = await Promise.all([
            this.orderRepository.findAll(offset, limit),
            this.orderRepository.count(),
        ]);
        return { items, total };
    }

    async findOne(id: string) {
        const order = await this.orderRepository.findById(id);
        if (!order) throw new NotFoundException(`Order ${id} not found`);
        return order;
    }

    async getPortfolio(userId: string) {
        const [balance, holdings] = await Promise.all([
            this.orderRepository.getBalance(userId),
            this.orderRepository.getHoldings(userId),
        ]);
        return {
            userId,
            balance: Number(balance),
            holdings: Object.fromEntries(Object.entries(holdings).map(([s, q]) => [s, Number(q)])),
        };
    }

    /** Runs a previously scheduled order; funds are re-checked because they may have changed. */
    async executeScheduled(id: string): Promise<StoredTrade | null> {
        this.timers.delete(id);
        const trade = await this.orderRepository.findById(id);
        if (!trade || trade.status !== 'SCHEDULED') return trade;

        return this.withUserLock(trade.userId, async () => {
            const problems = await this.checkFunds(trade);
            if (problems.length) {
                trade.status = 'FAILED';
                trade.failureReason = problems.join('; ');
                this.logger.warn(`Scheduled order ${id} failed: ${trade.failureReason}`);
            } else {
                await this.execute(trade);
                this.logger.log(`Scheduled order ${id} executed`);
            }
            return this.orderRepository.save(trade);
        });
    }

    /** Returns human-readable reasons the trade can't go through (empty = OK). */
    private async checkFunds(trade: StoredTrade): Promise<string[]> {
        if (trade.type === orderType.BUY) {
            const balance = new Decimal(await this.orderRepository.getBalance(trade.userId));
            const required = new Decimal(trade.totalAmount);
            return balance.lt(required)
                ? [`Insufficient wallet balance: required ${required}, available ${balance}`]
                : [];
        }

        const holdings = await this.orderRepository.getHoldings(trade.userId);
        return Object.entries(this.quantityBySymbol(trade))
            .filter(([symbol, qty]) => new Decimal(holdings[symbol] ?? 0).lt(qty))
            .map(([symbol, qty]) => `Insufficient ${symbol} quantity: required ${qty}, available ${holdings[symbol] ?? 0}`);
    }

    /** Mimics execution: moves cash and shares, then marks the trade EXECUTED. Caller must hold the user lock. */
    private async execute(trade: StoredTrade): Promise<void> {
        const [rawBalance, holdings] = await Promise.all([
            this.orderRepository.getBalance(trade.userId),
            this.orderRepository.getHoldings(trade.userId),
        ]);
        const sign = trade.type === orderType.BUY ? 1 : -1;

        const balance = new Decimal(rawBalance).minus(new Decimal(trade.totalAmount).times(sign));
        const updated: Record<string, string> = {};
        for (const [symbol, qty] of Object.entries(this.quantityBySymbol(trade))) {
            updated[symbol] = new Decimal(holdings[symbol] ?? 0).plus(qty.times(sign)).toString();
        }

        await this.orderRepository.applyTrade(trade.userId, balance.toString(), updated);
        trade.status = 'EXECUTED';
        trade.executedAt = new Date().toISOString();
    }

    private quantityBySymbol(trade: StoredTrade): Record<string, Decimal> {
        const totals: Record<string, Decimal> = {};
        for (const { symbol, quantity } of trade.orders) {
            totals[symbol] = (totals[symbol] ?? new Decimal(0)).plus(quantity);
        }
        return totals;
    }

    private schedule(trade: StoredTrade) {
        const delay = Math.max(0, new Date(trade.scheduledFor).getTime() - Date.now());
        const timer = setTimeout(() => {
            this.executeScheduled(trade.id).catch((err) =>
                this.logger.error(`Scheduled order ${trade.id} errored: ${err.message}`),
            );
        }, delay);
        timer.unref?.();
        this.timers.set(trade.id, timer);
    }

    private withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
        const previous = this.userLocks.get(userId) ?? Promise.resolve();
        const run = previous.catch(() => undefined).then(fn);
        const tail = run.catch(() => undefined);
        this.userLocks.set(userId, tail);
        tail.then(() => {
            if (this.userLocks.get(userId) === tail) this.userLocks.delete(userId);
        });
        return run;
    }
}
