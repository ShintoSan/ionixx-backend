import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';

/**
 * Validates that `field` summed across every item of an array property equals `total`.
 *
 *   @SumEquals('sharePercentage', 100)
 *   model: ModelPortfolioDTO[];
 *
 * The comparison is exact (no tolerance).
 *
 * Items with a missing / non-numeric value are skipped here so the per-item
 * validators can report those errors instead of a misleading total.
 */
export function SumEquals(
  field: string,
  total: number,
  validationOptions?: ValidationOptions,
) {
  // Exact sum, no tolerance. Values are scaled to integers by their max number of
  // decimal places so float artifacts (e.g. 0.1 + 0.2 = 0.30000000000000004) can't
  // make a genuinely exact total fail.
  const decimals = (n: number) => (String(n).split('.')[1] ?? '').length;

  const sumOf = (items: unknown[]) => {
    const values = items.map((item) => Number((item as any)?.[field]));
    const scale = 10 ** Math.max(0, ...values.map(decimals));
    return values.reduce((acc, v) => acc + Math.round(v * scale), 0) / scale;
  };

  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'sumEquals',
      target: object.constructor,
      propertyName,
      constraints: [field, total],
      options: {
        message: (args: ValidationArguments) =>
          `Total ${field} must be ${total}, got ${sumOf(args.value as unknown[])}`,
        ...validationOptions,
      },
      validator: {
        validate(value: unknown) {
          if (!Array.isArray(value) || value.length === 0) return true; // @IsArray/@ArrayNotEmpty handle this
          const allNumeric = value.every((item) =>
            Number.isFinite(Number((item as any)?.[field] ?? NaN)),
          );
          if (!allNumeric) return true; // let item-level validators report it
          return sumOf(value) === total;
        },
      },
    });
  };
}
