import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { PartnerUserGuard } from './partner-user.guard';

const KNOWN = 'demo-user';

const guard = new PartnerUserGuard({
  verify: async (userId: string) => userId === KNOWN,
} as any);

const requestWith = (header?: string) =>
  ({
    header: (name: string) => (name === 'x-user-id' ? header : undefined),
  }) as any;
const contextFor = (req: object) =>
  ({ switchToHttp: () => ({ getRequest: () => req }) }) as any;

describe('PartnerUserGuard', () => {
  it('allows a known user and attaches the trimmed id to the request', async () => {
    const req = requestWith(`  ${KNOWN} `);
    await expect(guard.canActivate(contextFor(req))).resolves.toBe(true);
    expect(req.userId).toBe(KNOWN);
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['blank', '   '],
  ])('rejects a %s x-user-id with 401', async (_label, header) => {
    const req = requestWith(header);
    await expect(guard.canActivate(contextFor(req))).rejects.toThrow(
      new UnauthorizedException('Missing x-user-id'),
    );
    expect(req.userId).toBeUndefined();
  });

  it('rejects an unknown user with 403', async () => {
    const req = requestWith('someone-else');
    await expect(guard.canActivate(contextFor(req))).rejects.toThrow(
      new ForbiddenException('Unknown user'),
    );
    expect(req.userId).toBeUndefined();
  });
});
