import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'crypto';
import { Request } from 'express';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Allows the request only if the `x-api-key` header matches ADMIN_API_KEY. */
@Injectable()
export class AdminApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('ADMIN_API_KEY');
    if (!expected) throw new ForbiddenException('Admin API is disabled: ADMIN_API_KEY is not set');

    const provided = context.switchToHttp().getRequest<Request>().header('x-api-key');
    // Compare fixed-length digests so the check doesn't leak the key length or contents via timing.
    if (!provided || !timingSafeEqual(digest(provided), digest(expected))) {
      throw new UnauthorizedException('Invalid or missing x-api-key');
    }
    return true;
  }
}
