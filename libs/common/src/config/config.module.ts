import { Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';
import * as Joi from 'joi';
import {
  QUANTITY_DECIMAL_PLACES_DEFAULT,
  QUANTITY_DECIMAL_PLACES_MAX,
  QUANTITY_DECIMAL_PLACES_MIN,
} from './config.constants';

@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        PORT: Joi.number().default(4002),
        // 'memory' = in-process ioredis-mock (default); 'redis' = connect to a real server
        REDIS_MODE: Joi.string().valid('memory', 'redis').default('memory'),
        // REDIS_HOST: Joi.string().default('localhost'),
        // REDIS_PORT: Joi.number().default(6379),
        // Default precision; an admin can override it at runtime via PATCH /admin/settings.
        QUANTITY_DECIMAL_PLACES: Joi.number()
          .integer()
          .min(QUANTITY_DECIMAL_PLACES_MIN)
          .max(QUANTITY_DECIMAL_PLACES_MAX)
          .default(QUANTITY_DECIMAL_PLACES_DEFAULT),
        // Required in the x-api-key header for /admin routes. Unset = admin API disabled.
        ADMIN_API_KEY: Joi.string().min(16).optional(),
        // Required in the x-api-key header for /order-splitter and /orders. Unset = partner API disabled.
        PARTNER_API_KEY: Joi.string().min(16).optional(),
      }),
    }),
  ],
})
export class ConfigModule {}
