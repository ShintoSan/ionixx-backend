import { Module } from "@nestjs/common";
import { ConfigModule as NestConfigModule } from "@nestjs/config";
import * as Joi from 'joi';

@Module({
    imports: [NestConfigModule.forRoot({
        isGlobal: true,
        validationSchema: Joi.object({
            PORT: Joi.number().default(4002),
            // 'memory' = in-process ioredis-mock (default); 'redis' = connect to a real server
            REDIS_MODE: Joi.string().valid('memory', 'redis').default('memory'),
            // REDIS_HOST: Joi.string().default('localhost'),
            // REDIS_PORT: Joi.number().default(6379),
            QUANTITY_DECIMAL_PLACES: Joi.number().integer().min(2).max(7).default(3),
        })
    })],
})

export class ConfigModule {}