import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { orderType } from './create-order-splitter.dto';

// Documentation-only response models for Swagger (the service returns plain objects of this shape).

export class SplitLineResponse {
  @ApiProperty({ example: 'AAPL' }) symbol: string;
  @ApiPropertyOptional({ example: 'Apple Inc.' }) name?: string;
  @ApiProperty({ example: 60 }) sharePercentage: number;
  @ApiProperty({
    example: 100,
    description: 'Price per share used (partner price, else 100)',
  })
  price: number;
  @ApiProperty({
    example: 40,
    description:
      'Target amount for this stock, in cents. Line amounts always add up to the total (largest-remainder rounding).',
  })
  amount: number;
  @ApiProperty({
    example: 0.6,
    description: 'amount ÷ price, rounded down to the decimal places setting',
  })
  quantity: number;
  @ApiProperty({
    example: 39.96,
    description:
      'What the quantity actually costs: quantity × price (≤ amount)',
  })
  value: number;
}

export class OrderSplitResponse {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ format: 'date-time' }) createdAt: string;
  @ApiProperty({ example: 'Growth' }) modelName: string;
  @ApiProperty({ enum: orderType }) type: orderType;
  @ApiProperty({ example: 100, description: 'Total amount that was split' })
  amount: number;
  @ApiProperty({
    example: 99.96,
    description: 'Sum of line values: what the quantities actually cost',
  })
  investedAmount: number;
  @ApiProperty({
    example: 0.04,
    description:
      'amount − investedAmount: left over because quantities are rounded down to the decimal places setting',
  })
  uninvestedAmount: number;
  @ApiProperty({
    description: 'Whether the market was open when the split was requested',
  })
  marketOpen: boolean;
  @ApiProperty({
    format: 'date-time',
    description:
      'When to execute: now if open, else the next Mon–Fri 09:30 America/New_York',
  })
  executeAt: string;
  @ApiProperty({ type: [SplitLineResponse] }) orders: SplitLineResponse[];
}
