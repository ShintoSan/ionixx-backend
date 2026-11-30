import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { PartnerApiKeyGuard } from './partner-api-key.guard';

const KEY = 'test-partner-key-0123456789';

const guardWith = (partnerKey?: string) =>
  new PartnerApiKeyGuard({ get: () => partnerKey } as any);
const contextWith = (header?: string) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({
        header: (name: string) => (name === 'x-api-key' ? header : undefined),
      }),
    }),
  }) as any;

describe('PartnerApiKeyGuard', () => {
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

  it('returns 403 when PARTNER_API_KEY is not configured', () => {
    expect(() => guardWith(undefined).canActivate(contextWith(KEY))).toThrow(
      ForbiddenException,
    );
  });
});
