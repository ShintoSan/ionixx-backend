import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AdminApiKeyGuard } from './admin-api-key.guard';

const KEY = 'test-admin-key-0123456789';

const guardWith = (adminKey?: string) =>
  new AdminApiKeyGuard({ get: () => adminKey } as any);
const contextWith = (header?: string) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({
        header: (name: string) => (name === 'x-api-key' ? header : undefined),
      }),
    }),
  }) as any;

describe('AdminApiKeyGuard', () => {
  it('allows a matching x-api-key', () => {
    expect(guardWith(KEY).canActivate(contextWith(KEY))).toBe(true);
  });

  it('rejects a missing or wrong key with 401', () => {
    expect(() => guardWith(KEY).canActivate(contextWith())).toThrow(
      UnauthorizedException,
    );
    expect(() => guardWith(KEY).canActivate(contextWith('wrong'))).toThrow(
      UnauthorizedException,
    );
  });

  it('returns 403 when ADMIN_API_KEY is not configured', () => {
    expect(() => guardWith(undefined).canActivate(contextWith(KEY))).toThrow(
      ForbiddenException,
    );
  });
});
