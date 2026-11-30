import { Transform } from 'class-transformer';

/**
 * Trims and uppercases a stock symbol before validation (" aapl " -> "AAPL"), so the same
 * stock is always one key (duplicate checks, holdings). Whitespace-only becomes "" and is
 * rejected by @IsNotEmpty. Non-strings pass through for @IsString to report.
 */
export const NormalizeSymbol = () =>
  Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  );
