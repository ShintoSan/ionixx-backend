import { Module } from '@nestjs/common';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { SettingsRepository } from './settings.repository';
import { AdminApiKeyGuard } from '../common/guards/admin-api-key.guard';

@Module({
  controllers: [SettingsController],
  providers: [SettingsService, SettingsRepository, AdminApiKeyGuard],
  exports: [SettingsService],
})
export class SettingsModule {}
