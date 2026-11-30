import { BadRequestException, ValidationError } from '@nestjs/common';

function flattenErrors(errors: ValidationError[], parentPath = ''): string[] {
  return errors.flatMap((error) => {
    const target = error.target as Record<string, unknown> | undefined;
    const symbol =
      typeof target?.symbol === 'string' && target.symbol.trim()
        ? target.symbol
        : undefined;

    const messages = Object.values(error.constraints ?? {}).map((message) => {
      if (symbol) return `${symbol} ${message}`;
      return parentPath ? `${parentPath}.${message}` : message;
    });

    const childPath = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;

    return [...messages, ...flattenErrors(error.children ?? [], childPath)];
  });
}

export function validationExceptionFactory(errors: ValidationError[]) {
  return new BadRequestException(flattenErrors(errors));
}
