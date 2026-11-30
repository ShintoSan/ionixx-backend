import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SettingsRepository } from './settings.repository';
import { UpdateSettingsDto } from './dto/update-settings.dto';

const QUANTITY_DECIMAL_PLACES = 'quantityDecimalPlaces';
const UPDATED_AT = 'updatedAt';

export interface SettingsView {
  quantityDecimalPlaces: number;
  /** 'admin' = set via the API and stored in Redis; 'default' = QUANTITY_DECIMAL_PLACES env var. */
  source: 'admin' | 'default';
  updatedAt: string | null;
}

@Injectable()
export class SettingsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SettingsService.name);

  constructor(
    private readonly settingsRepository: SettingsRepository,
    private readonly config: ConfigService,
  ) {}

  // Data must not survive a restart, so admin overrides reset to the env default on boot.
  async onApplicationBootstrap() {
    await this.settingsRepository.clear();
  }

  /** Read on every request (not cached) so all app instances see an admin change at once. */
  async getQuantityDecimalPlaces(): Promise<number> {
    const stored = await this.settingsRepository.get(QUANTITY_DECIMAL_PLACES);
    return stored !== null ? Number(stored) : this.defaultQuantityDecimalPlaces;
  }

  async getSettings(): Promise<SettingsView> {
    const stored = await this.settingsRepository.getAll();
    const isSet = stored[QUANTITY_DECIMAL_PLACES] !== undefined;
    return {
      quantityDecimalPlaces: isSet
        ? Number(stored[QUANTITY_DECIMAL_PLACES])
        : this.defaultQuantityDecimalPlaces,
      source: isSet ? 'admin' : 'default',
      updatedAt: stored[UPDATED_AT] ?? null,
    };
  }

  async update(dto: UpdateSettingsDto): Promise<SettingsView> {
    await this.settingsRepository.set({
      [QUANTITY_DECIMAL_PLACES]: String(dto.quantityDecimalPlaces),
      [UPDATED_AT]: new Date().toISOString(),
    });
    this.logger.log(
      `quantityDecimalPlaces set to ${dto.quantityDecimalPlaces}`,
    );
    return this.getSettings();
  }

  private get defaultQuantityDecimalPlaces(): number {
    return this.config.get<number>('QUANTITY_DECIMAL_PLACES');
  }
}
