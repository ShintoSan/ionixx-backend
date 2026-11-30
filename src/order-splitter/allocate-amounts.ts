import Decimal from 'decimal.js';

/**
 * Splits `total` (at most 2 decimal places) by `percentages` (summing to 100) into cent amounts
 * that add up to exactly `total`, using the largest-remainder method:
 *
 *   1. every share is rounded down to the cent;
 *   2. the cents lost in step 1 are handed out one at a time to the shares that lost the most,
 *      ties going to the earlier line.
 *
 * Each amount is therefore within 1 cent of its exact share, and none exceeds it by more than
 * that. Example: $10 at 33.33 / 33.33 / 33.34 % -> 3.33 / 3.33 / 3.34 (not 3.33 × 3 = 9.99).
 */
export function allocateAmounts(
  total: Decimal,
  percentages: number[],
): Decimal[] {
  const exact = percentages.map((pct) => total.times(pct).dividedBy(100));
  const amounts = exact.map((share) =>
    share.toDecimalPlaces(2, Decimal.ROUND_DOWN),
  );

  // Fewer than one cent is lost per line, so this is a whole number below percentages.length.
  let leftoverCents = total
    .minus(Decimal.sum(0, ...amounts))
    .times(100)
    .round()
    .toNumber();

  const byLargestLoss = exact
    .map((share, index) => ({ index, loss: share.minus(amounts[index]) }))
    .sort((a, b) => b.loss.comparedTo(a.loss) || a.index - b.index);

  for (const { index } of byLargestLoss) {
    if (leftoverCents <= 0) break;
    amounts[index] = amounts[index].plus('0.01');
    leftoverCents--;
  }
  return amounts;
}
