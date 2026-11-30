import { DEMO_USER } from '../common/constant';
import { UserVerificationService } from './user-verification.service';

describe('UserVerificationService', () => {
  const service = new UserVerificationService();

  it.each([DEMO_USER.userId, 'empty-user'])('verifies known user %s', async (userId) => {
    await expect(service.verify(userId)).resolves.toBe(true);
  });

  it.each(['unknown-user', '', 'DEMO-USER'])('rejects unknown user "%s"', async (userId) => {
    await expect(service.verify(userId)).resolves.toBe(false);
  });
});
