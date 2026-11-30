import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';

/**
 * Validates that no two items of an array property share the same `field` value.
 *
 *   @UniqueBy('symbol')
 *   model: ModelPortfolioDTO[];
 *
 * Values are compared as given, so normalise them first (e.g. @NormalizeSymbol on the item).
 * Items with a missing / non-string value are skipped so the per-item validators report them.
 */
export function UniqueBy(field: string, validationOptions?: ValidationOptions) {
  const duplicatesOf = (items: unknown[]) => {
    const seen = new Set<string>();
    const duplicates = new Set<string>();
    for (const item of items) {
      const value = (item as any)?.[field];
      if (typeof value !== 'string' || !value) continue;
      if (seen.has(value)) duplicates.add(value);
      seen.add(value);
    }
    return [...duplicates];
  };

  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'uniqueBy',
      target: object.constructor,
      propertyName,
      constraints: [field],
      options: {
        message: (args: ValidationArguments) =>
          `${args.property} must not contain duplicate ${field}: ${duplicatesOf(args.value as unknown[]).join(', ')}`,
        ...validationOptions,
      },
      validator: {
        validate(value: unknown) {
          if (!Array.isArray(value)) return true; // @IsArray handles this
          return duplicatesOf(value).length === 0;
        },
      },
    });
  };
}
