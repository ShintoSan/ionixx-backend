import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

/**
 * Logs every request's response time in milliseconds, e.g.
 *   [ResponseTime] POST /order-splitter 201 - 1.84ms
 *
 * Middleware (rather than an interceptor) so the timing also covers validation
 * failures, unknown routes and other errors, with the real status code.
 */
@Injectable()
export class ResponseTimeMiddleware implements NestMiddleware {
  private readonly logger = new Logger('ResponseTime');

  use(req: Request, res: Response, next: NextFunction) {
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      this.logger.log(
        `${req.method} ${req.originalUrl} ${res.statusCode} - ${ms.toFixed(2)}ms`,
      );
    });
    next();
  }
}
