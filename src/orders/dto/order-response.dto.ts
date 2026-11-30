import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { orderType } from './create-order.dto';

// Documentation-only response models for Swagger (the service returns plain objects of this shape).

export class OrderLineResponse {
  @ApiProperty({ example: 'AAPL' }) symbol: string;
  @ApiPropertyOptional({ example: 'Apple Inc.' }) name?: string;
  @ApiProperty({ example: 100, description: 'Price per share used' })
  price: number;
  @ApiProperty({ example: 1.5 }) quantity: number;
  @ApiProperty({ example: 150, description: 'price × quantity, 2 decimals' })
  amount: number;
}

export class OrderResponse {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ format: 'date-time' }) createdAt: string;
  @ApiProperty({ example: 'demo-user' }) userId: string;
  @ApiProperty({ enum: orderType }) type: orderType;
  @ApiProperty({
    enum: ['EXECUTED', 'SCHEDULED', 'FAILED'],
    description:
      'EXECUTED = ran now (market open). SCHEDULED = runs at scheduledFor. FAILED = funds gone at execution time.',
  })
  status: 'EXECUTED' | 'SCHEDULED' | 'FAILED';
  @ApiProperty({ example: 150 }) totalAmount: number;
  @ApiProperty({ type: [OrderLineResponse] }) orders: OrderLineResponse[];
  @ApiPropertyOptional({
    format: 'date-time',
    description: 'Next market open; set when placed while closed',
  })
  scheduledFor?: string;
  @ApiPropertyOptional({ format: 'date-time' }) executedAt?: string;
  @ApiPropertyOptional({
    example: 'Insufficient TSLA quantity: required 5, available 0',
  })
  failureReason?: string;
}

export class PortfolioResponse {
  @ApiProperty({ example: 'demo-user' }) userId: string;
  @ApiProperty({ example: 10000 }) balance: number;
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'number' },
    example: { AAPL: 10, TSLA: 5 },
    description: 'symbol → quantity held',
  })
  holdings: Record<string, number>;
}
