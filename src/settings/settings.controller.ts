import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AdminApiKeyGuard } from '../common/guards/admin-api-key.guard';
import { SettingsService } from './settings.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { SettingsResponse } from './dto/settings-response.dto';
import { ErrorResponse } from '../common/dto/error-response.dto';
import { ADMIN_API_KEY_SECURITY } from '../swagger';

@ApiTags('admin')
@ApiSecurity(ADMIN_API_KEY_SECURITY)
@ApiUnauthorizedResponse({
  type: ErrorResponse,
  description: 'Missing or wrong x-api-key',
})
@ApiForbiddenResponse({
  type: ErrorResponse,
  description: 'Admin API disabled (ADMIN_API_KEY not set)',
})
@Controller('admin/settings')
@UseGuards(AdminApiKeyGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Current settings' })
  @ApiOkResponse({ type: SettingsResponse })
  get() {
    return this.settingsService.getSettings();
  }

  @Patch()
  @ApiOperation({
    summary: 'Update settings',
    description:
      'Applies to the next request; stored in Redis and reset to the env default on restart.',
  })
  @ApiOkResponse({ type: SettingsResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  update(@Body() body: UpdateSettingsDto) {
    return this.settingsService.update(body);
  }
}
