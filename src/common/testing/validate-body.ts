import {
  BadRequestException,
  Paramtype,
  Type,
  ValidationPipe,
} from '@nestjs/common';
import { validationPipeOptions } from '../../app.setup';

const pipe = new ValidationPipe(validationPipeOptions);

/**
 * Test helpers: run a request body (or query, with type 'query') through the app's
 * ValidationPipe for the given DTO.
 */
export const bodyValidator = <T>(dto: Type<T>, type: Paramtype = 'body') => {
  const validate = (input: Record<string, unknown>): Promise<T> =>
    pipe.transform(input, { type, metatype: dto });

  const messages = (input: Record<string, unknown>): Promise<string[]> =>
    validate(input).then(
      () => [],
      (err: BadRequestException) =>
        (err.getResponse() as { message: string[] }).message,
    );

  return { validate, messages };
};
