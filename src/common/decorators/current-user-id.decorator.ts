import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { PartnerUserRequest } from '../guards/partner-user.guard';

/** The user id verified by PartnerUserGuard. Only valid on routes guarded by it. */
export const CurrentUserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string | undefined =>
    context.switchToHttp().getRequest<PartnerUserRequest>().userId,
);
