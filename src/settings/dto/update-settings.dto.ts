import { IsDefined, IsInt, Max, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import {
  QUANTITY_DECIMAL_PLACES_MAX,
  QUANTITY_DECIMAL_PLACES_MIN,
} from '../../../libs/common/src/config/config.constants';

export class UpdateSettingsDto {
  @ApiProperty({
    example: 5,
    minimum: QUANTITY_DECIMAL_PLACES_MIN,
    maximum: QUANTITY_DECIMAL_PLACES_MAX,
    description: 'Max decimal places for share quantities',
  })
  @Max(QUANTITY_DECIMAL_PLACES_MAX)
  @Min(QUANTITY_DECIMAL_PLACES_MIN)
  @IsInt()
  @IsDefined({ message: '$property is required' })
  quantityDecimalPlaces: number;
}
