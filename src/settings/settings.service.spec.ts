import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import RedisMock from 'ioredis-mock';
import { SettingsService } from './settings.service';
import { SettingsRepository } from './settings.repository';
import { REDIS_CLIENT } from '../common/redis/redis.constants';

describe('SettingsService', () => {
  let service: SettingsService;
  let redis: RedisMock;

  beforeEach(async () => {
    redis = new RedisMock();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettingsService,
        SettingsRepository,
        { provide: REDIS_CLIENT, useValue: redis },
        { provide: ConfigService, useValue: { get: () => 3 } }, // env default
      ],
    }).compile();
    service = module.get(SettingsService);
    await service.onApplicationBootstrap();
  });

  it('falls back to the QUANTITY_DECIMAL_PLACES env default', async () => {
    expect(await service.getQuantityDecimalPlaces()).toBe(3);
    expect(await service.getSettings()).toEqual({
      quantityDecimalPlaces: 3,
      source: 'default',
      updatedAt: null,
    });
  });

  it('stores an admin update in Redis and serves it from there', async () => {
    const view = await service.update({ quantityDecimalPlaces: 5 });

    expect(view).toMatchObject({ quantityDecimalPlaces: 5, source: 'admin' });
    expect(view.updatedAt).toEqual(expect.any(String));
    expect(await service.getQuantityDecimalPlaces()).toBe(5);
    expect(await redis.hget('settings:app', 'quantityDecimalPlaces')).toBe('5');
  });

  it('resets to the default on boot (data must not survive a restart)', async () => {
    await service.update({ quantityDecimalPlaces: 6 });
    await service.onApplicationBootstrap();
    expect(await service.getQuantityDecimalPlaces()).toBe(3);
  });
});
