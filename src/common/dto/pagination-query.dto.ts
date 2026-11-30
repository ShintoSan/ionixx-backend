import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export const DEFAULT_PAGE_LIMIT = 50;
export const MAX_PAGE_LIMIT = 100;

/** ?offset=&limit= for history lists. The total is returned in the X-Total-Count header. */
export class PaginationQueryDto {
  @ApiPropertyOptional({
    minimum: 0,
    default: 0,
    description: 'Number of records to skip (newest first)',
  })
  // class-validator runs these bottom-up: type check first.
  @Type(() => Number)
  @Min(0)
  @IsInt()
  offset: number = 0;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_PAGE_LIMIT,
    default: DEFAULT_PAGE_LIMIT,
  })
  @Type(() => Number)
  @Max(MAX_PAGE_LIMIT)
  @Min(1)
  @IsInt()
  limit: number = DEFAULT_PAGE_LIMIT;
}

export interface Page<T> {
  items: T[];
  total: number;
}

export const TOTAL_COUNT_HEADER = 'X-Total-Count';

/** Swagger description of the X-Total-Count response header. */
export const totalCountHeader = {
  [TOTAL_COUNT_HEADER]: {
    description: 'Total number of records',
    schema: { type: 'integer' },
  },
};
