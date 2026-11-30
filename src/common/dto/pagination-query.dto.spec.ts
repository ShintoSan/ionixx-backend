import { PaginationQueryDto } from './pagination-query.dto';
import { bodyValidator } from '../testing/validate-body';

// Query values arrive as strings.
const { validate: parse, messages } = bodyValidator(
  PaginationQueryDto,
  'query',
);

describe('PaginationQueryDto', () => {
  it('defaults to offset 0, limit 50', async () => {
    expect(await parse({})).toEqual({ offset: 0, limit: 50 });
  });

  it('converts numeric strings', async () => {
    expect(await parse({ offset: '20', limit: '100' })).toEqual({
      offset: 20,
      limit: 100,
    });
  });

  it.each([
    [{ offset: '-1' }, 'offset must not be less than 0'],
    [{ offset: '1.5' }, 'offset must be an integer number'],
    [{ limit: '0' }, 'limit must not be less than 1'],
    [{ limit: '101' }, 'limit must not be greater than 100'],
    [{ limit: 'abc' }, 'limit must be an integer number'],
  ])('rejects %p', async (query, message) => {
    expect(await messages(query)).toEqual([message]);
  });
});
