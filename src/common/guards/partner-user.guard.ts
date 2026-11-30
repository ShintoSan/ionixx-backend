import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { UserVerificationService } from '../../users/user-verification.service';

export const USER_ID_HEADER = 'x-user-id';

/** Request after PartnerUserGuard has run: carries the verified user id. */
export type PartnerUserRequest = Request & { userId?: string };

/**
 * Requires the `x-user-id` header to name a verified user and attaches it as `req.userId`.
 * Use after PartnerApiKeyGuard so callers without a valid key can't probe which users exist.
 */
@Injectable()
export class PartnerUserGuard implements CanActivate {
  constructor(private readonly users: UserVerificationService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<PartnerUserRequest>();
    const userId = req.header(USER_ID_HEADER)?.trim();
    if (!userId) throw new UnauthorizedException(`Missing ${USER_ID_HEADER}`);

    if (!(await this.users.verify(userId))) {
      throw new ForbiddenException('Unknown user');
    }
    req.userId = userId;
    return true;
  }
}
