import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NormalizeSymbol } from '../../common/transformers/normalize-symbol';
import {
  IsDefined,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
} from 'class-validator';

export class OrderListDTO {
  @ApiPropertyOptional({
    example: 120,
    exclusiveMinimum: true,
    minimum: 0,
    description:
      'Market price per share (> 0). Defaults to the fixed price of 100.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  price?: number;

  @ApiPropertyOptional({ example: 'Apple Inc.' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({
    example: 'AAPL',
    description:
      'Trimmed and uppercased. Repeated symbols are summed for the funds check.',
  })
  @NormalizeSymbol()
  @IsString()
  @IsNotEmpty()
  symbol: string;

  @ApiProperty({
    example: 1.5,
    exclusiveMinimum: true,
    minimum: 0,
    description:
      'Shares to buy or sell. Max decimal places = current setting (GET /admin/settings, default 3).',
  })
  @Type(() => Number)
  @IsPositive()
  // Max decimal places is configurable (QUANTITY_DECIMAL_PLACES) and checked in OrdersService.
  @IsNumber()
  @IsDefined({ message: '$property is required' })
  quantity: number;
}
