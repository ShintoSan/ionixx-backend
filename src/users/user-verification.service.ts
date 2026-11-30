import { Injectable } from '@nestjs/common';
import { MOCK_USERS } from '../common/constant';

/**
 * Verifies that a userId sent by the partner is a known user.
 * Mock: checks a static list. Async so a real check (partner callback, IdP lookup, users table)
 * can replace it without changing callers.
 */
@Injectable()
export class UserVerificationService {
  async verify(userId: string): Promise<boolean> {
    return MOCK_USERS.includes(userId);
  }
}
