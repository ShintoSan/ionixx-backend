import Decimal from 'decimal.js';
import { allocateAmounts } from './allocate-amounts';

const allocate = (total: number, percentages: number[]) =>
  allocateAmounts(new Decimal(total), percentages).map((a) => a.toNumber());

describe('allocateAmounts', () => {
  it('hands the lost cent to the line that lost the most', () => {
    // exact: 3.333, 3.333, 3.334 -> rounded down 9.99; C lost most
    expect(allocate(10, [33.33, 33.33, 33.34])).toEqual([3.33, 3.33, 3.34]);
  });

  it('breaks ties in favour of the earlier line', () => {
    expect(allocate(0.01, [50, 50])).toEqual([0.01, 0]);
    expect(allocate(0.03, [25, 25, 25, 25])).toEqual([0.01, 0.01, 0.01, 0]);
  });

  it('leaves exact splits untouched', () => {
    expect(allocate(100, [60, 40])).toEqual([60, 40]);
  });

  it('always adds up to the total, with each line within a cent of its exact share', () => {
    let seed = 42;
    const random = () =>
      ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

    for (let run = 0; run < 2000; run++) {
      const total = new Decimal(
        Math.floor(random() * 10_000_000) + 1,
      ).dividedBy(100); // 0.01 .. 100,000.00
      const lines = 1 + Math.floor(random() * 10);
      // random percentages in hundredths that sum to exactly 100
      const cuts = Array.from({ length: lines - 1 }, () =>
        Math.floor(random() * 10_000),
      ).sort((a, b) => a - b);
      const bounds = [0, ...cuts, 10_000];
      const percentages = bounds.slice(1).map((b, i) => (b - bounds[i]) / 100);

      const amounts = allocateAmounts(total, percentages);
      expect(Decimal.sum(...amounts).equals(total)).toBe(true);
      amounts.forEach((amount, i) => {
        const exact = total.times(percentages[i]).dividedBy(100);
        expect(amount.minus(exact).abs().lessThan('0.01')).toBe(true);
        expect(amount.decimalPlaces()).toBeLessThanOrEqual(2);
      });
    }
  });
});
