import { Transform } from 'class-transformer';

/** Uppercases string input before validation (e.g. "buy" -> "BUY"); other types pass through unchanged. */
export const ToUpperCase = () =>
  Transform(({ value }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  );
