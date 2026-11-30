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
  Max,
  Min,
} from 'class-validator';

export class ModelPortfolioDTO {
  @ApiPropertyOptional({
    example: 333,
    exclusiveMinimum: true,
    minimum: 0,
    description:
      'Market price per share (> 0). Takes priority over the fixed price of 100.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  price?: number;

  @ApiPropertyOptional({ example: 'Tesla Inc.' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({
    example: 'TSLA',
    description: 'Trimmed and uppercased; must be unique within the model',
  })
  @NormalizeSymbol()
  @IsString()
  @IsNotEmpty()
  symbol: string;

  @ApiProperty({
    example: 40,
    minimum: 1,
    maximum: 100,
    description: 'Share of the total amount, up to 2 decimal places',
  })
  @Type(() => Number)
  @Max(100)
  @Min(1)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: '$property must be a number with at most 2 decimal places' },
  )
  @IsDefined({ message: '$property is required' })
  sharePercentage: number;
}
