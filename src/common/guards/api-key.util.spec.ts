import { matchesApiKey } from './api-key.util';

describe('matchesApiKey', () => {
  const expected = 'secret-key-0123456789';

  it('matches the exact key', () => {
    expect(matchesApiKey(expected, expected)).toBe(true);
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['wrong', 'wrong-key-0123456789'],
    ['a prefix', 'secret-key'],
    ['longer', `${expected}x`],
  ])('rejects a %s key', (_label, provided) => {
    expect(matchesApiKey(provided, expected)).toBe(false);
  });
});
