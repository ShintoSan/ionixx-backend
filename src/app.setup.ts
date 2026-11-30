import {
  INestApplication,
  ValidationPipe,
  ValidationPipeOptions,
} from '@nestjs/common';
import { validationExceptionFactory } from './common/validation-exception.factory';
import { setupSwagger } from './swagger';

/** Options for the global ValidationPipe. Also used by DTO unit tests (src/common/testing/validate-body.ts). */
export const validationPipeOptions: ValidationPipeOptions = {
  whitelist: true,
  transform: true,
  stopAtFirstError: true,
  validationError: { target: true },
  exceptionFactory: validationExceptionFactory,
};

/**
 * App-level setup that isn't part of AppModule. Called by main.ts and by the e2e tests,
 * so tests exercise the same validation and error format as the running app.
 */
export function configureApp(app: INestApplication): INestApplication {
  app.useGlobalPipes(new ValidationPipe(validationPipeOptions));
  setupSwagger(app);
  return app;
}
