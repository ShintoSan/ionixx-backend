import { EventEmitter } from 'events';
import { Logger } from '@nestjs/common';
import { ResponseTimeMiddleware } from './response-time.middleware';

describe('ResponseTimeMiddleware', () => {
  it('logs method, url, status and duration in ms when the response finishes', () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const res = Object.assign(new EventEmitter(), { statusCode: 201 });
    const next = jest.fn();

    new ResponseTimeMiddleware().use(
      { method: 'POST', originalUrl: '/order-splitter' } as any,
      res as any,
      next,
    );
    expect(next).toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();

    res.emit('finish');
    expect(log).toHaveBeenCalledWith(
      expect.stringMatching(/^POST \/order-splitter 201 - \d+\.\d{2}ms$/),
    );
    log.mockRestore();
  });
});
