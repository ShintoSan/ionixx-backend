import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { matchesApiKey } from './api-key.util';

/** Allows the request only if the `x-api-key` header matches PARTNER_API_KEY (the robo-advisor's key). */
@Injectable()
export class PartnerApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('PARTNER_API_KEY');
    if (!expected)
      throw new ForbiddenException(
        'Partner API is disabled: PARTNER_API_KEY is not set',
      );

    const provided = context
      .switchToHttp()
      .getRequest<Request>()
      .header('x-api-key');
    if (!matchesApiKey(provided, expected)) {
      throw new UnauthorizedException('Invalid or missing x-api-key');
    }
    return true;
  }
}
