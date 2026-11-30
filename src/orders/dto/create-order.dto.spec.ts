import { CreateOrderDTO } from './create-order.dto';
import { bodyValidator } from '../../common/testing/validate-body';

const { validate, messages } = bodyValidator(CreateOrderDTO);

const withPrice = (price: unknown) => ({
  type: 'BUY',
  orderList: [{ symbol: 'AAPL', quantity: 1, price }],
});

describe('CreateOrderDTO orderList[].price', () => {
  it.each([
    [120, 120],
    [0.5, 0.5],
    ['120', 120],
  ])('accepts %p', async (price, expected) => {
    const dto = await validate(withPrice(price));
    expect(dto.orderList[0].price).toBe(expected);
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

describe('CreateOrderDTO orderList[].symbol', () => {
  const withSymbols = (...symbols: unknown[]) => ({
      type: 'SELL',
    orderList: symbols.map((symbol) => ({ symbol, quantity: 1 })),
  });

  it('trims and uppercases symbols, and still allows repeats (summed by the funds check)', async () => {
    const dto = await validate(withSymbols(' aapl', 'AAPL', 'tsla '));
    expect(dto.orderList.map((o) => o.symbol)).toEqual([
      'AAPL',
      'AAPL',
      'TSLA',
    ]);
  });

  it('rejects a whitespace-only symbol', async () => {
    expect(await messages(withSymbols('  '))).toEqual([
      'orderList.0.symbol should not be empty',
    ]);
  });
});

describe('CreateOrderDTO userId', () => {
  it('strips a userId sent in the body (the user comes only from x-user-id)', async () => {
    const dto = await validate({
      userId: 'someone-else',
      type: 'BUY',
      orderList: [{ symbol: 'AAPL', quantity: 1 }],
    });
    expect(dto).not.toHaveProperty('userId');
  });
});
