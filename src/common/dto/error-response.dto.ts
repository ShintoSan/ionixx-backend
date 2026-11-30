import { ApiProperty } from '@nestjs/swagger';

/** Shape of every 4xx error. Validation errors return `message` as a list. */
export class ErrorResponse {
  @ApiProperty({ example: 400 })
  statusCode: number;

  @ApiProperty({
    oneOf: [{ type: 'array', items: { type: 'string' } }, { type: 'string' }],
    example: ['AAPL quantity must be a number with at most 3 decimal places'],
  })
  message: string[] | string;

  @ApiProperty({ example: 'Bad Request' })
  error: string;
}
