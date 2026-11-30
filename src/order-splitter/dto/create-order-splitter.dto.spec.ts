import { CreateOrderSplitterDto } from './create-order-splitter.dto';
import { bodyValidator } from '../../common/testing/validate-body';

const { validate, messages } = bodyValidator(CreateOrderSplitterDto);

const valid = {
  type: 'BUY',
  totalAmount: 100,
  modelName: 'Growth',
  model: [{ symbol: 'AAPL', sharePercentage: 100 }],
};

describe('CreateOrderSplitterDto', () => {
  it.each([
    ['BUY', 'BUY'],
    ['SELL', 'SELL'],
    ['buy', 'BUY'],
    ['sell', 'SELL'],
    ['Sell', 'SELL'],
  ])('accepts type %s and normalises it to %s', async (type, expected) => {
    await expect(validate({ ...valid, type })).resolves.toMatchObject({
      type: expected,
    });
  });

  it.each(['HOLD', 'hold', 'buy ', '', 42])('rejects type %p', async (type) => {
    expect(await messages({ ...valid, type })).toEqual([
      'type must be one of: BUY, SELL',
    ]);
  });

  it('reports a missing type as required', async () => {
    const { type, ...body } = valid;
    expect(await messages(body)).toEqual(['type is required.']);
  });

  describe('totalAmount', () => {
    it.each([
      [100, 100],
      [0.01, 0.01],
      [99.99, 99.99],
      ['250.5', 250.5], // numeric strings are converted
      [1_000_000_000, 1_000_000_000],
    ])('accepts %p', async (totalAmount, expected) => {
      await expect(validate({ ...valid, totalAmount })).resolves.toMatchObject({
        totalAmount: expected,
      });
    });

    it.each([
      ['abc', 'totalAmount must be a number with at most 2 decimal places'],
      [100.999, 'totalAmount must be a number with at most 2 decimal places'],
      [0, 'totalAmount must be a positive number'],
      [-50, 'totalAmount must be a positive number'],
      ['', 'totalAmount must be a positive number'],
      [1_000_000_000.01, 'totalAmount must not be greater than 1000000000'],
    ])('rejects %p', async (totalAmount, message) => {
      expect(await messages({ ...valid, totalAmount })).toEqual([message]);
    });

    it.each([undefined, null])(
      'reports %p as required',
      async (totalAmount) => {
        expect(await messages({ ...valid, totalAmount })).toEqual([
          'totalAmount is required.',
        ]);
      },
    );
  });

  describe('model[].price', () => {
    const withPrice = (price: unknown) => ({
      ...valid,
      model: [{ symbol: 'AAPL', sharePercentage: 100, price }],
    });

    it.each([
      [333, 333],
      [0.5, 0.5],
      ['120', 120],
    ])('accepts %p', async (price, expected) => {
      const dto = await validate(withPrice(price));
      expect(dto.model[0].price).toBe(expected);
    });

    it.each([0, -1])('rejects %p', async (price) => {
      expect(await messages(withPrice(price))).toEqual([
        'AAPL price must be a positive number',
      ]);
    });

    it.each([undefined, null])('treats %p as not provided', async (price) => {
      expect(await messages(withPrice(price))).toEqual([]);
    });
  });

  describe('model[].symbol', () => {
    const withModel = (...entries: [unknown, number][]) => ({
      ...valid,
      model: entries.map(([symbol, sharePercentage]) => ({
        symbol,
        sharePercentage,
      })),
    });

    it('trims and uppercases symbols', async () => {
      const dto = await validate(withModel([' aapl ', 60], ['Tsla', 40]));
      expect(dto.model.map((m) => m.symbol)).toEqual(['AAPL', 'TSLA']);
    });

    it.each([
      ['exact duplicate', withModel(['AAPL', 50], ['AAPL', 50])],
      ['different case', withModel(['aapl', 50], ['AAPL', 50])],
      ['surrounding spaces', withModel(['AAPL ', 50], [' AAPL', 50])],
    ])('rejects a duplicate symbol (%s)', async (_, body) => {
      expect(await messages(body)).toEqual([
        'model must not contain duplicate symbol: AAPL',
      ]);
    });

    it('lists every duplicated symbol once', async () => {
      const body = withModel(
        ['AAPL', 25],
        ['TSLA', 25],
        ['aapl', 25],
        ['tsla', 25],
      );
      expect(await messages(body)).toEqual([
        'model must not contain duplicate symbol: AAPL, TSLA',
      ]);
    });

    it('rejects a whitespace-only symbol', async () => {
      expect(await messages(withModel(['   ', 100]))).toEqual([
        'model.0.symbol should not be empty',
      ]);
    });
  });

  it('ignores a client-supplied uuid instead of validating it', async () => {
    const dto = await validate({ ...valid, uuid: 'not-a-uuid' });
    expect(dto).not.toHaveProperty('uuid');
  });
});
