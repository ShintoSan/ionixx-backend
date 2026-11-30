import { ApiProperty } from '@nestjs/swagger';

export class SettingsResponse {
  @ApiProperty({ example: 5 }) quantityDecimalPlaces: number;
  @ApiProperty({
    enum: ['admin', 'default'],
    description:
      'admin = set via API (Redis); default = QUANTITY_DECIMAL_PLACES env',
  })
  source: 'admin' | 'default';
  @ApiProperty({ format: 'date-time', nullable: true }) updatedAt:
    string | null;
}
