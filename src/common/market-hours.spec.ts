import { isMarketOpen, nextMarketOpen } from './market-hours';

describe('market hours (America/New_York, Mon–Fri 09:30–16:00)', () => {
  it.each([
    ['2026-12-01T14:29:59Z', false], // Tue 09:29:59 EST
    ['2026-12-01T14:30:00Z', true], // Tue 09:30 EST
    ['2026-12-01T20:59:59Z', true], // Tue 15:59:59 EST
    ['2026-12-01T21:00:00Z', false], // Tue 16:00 EST
    ['2026-07-01T13:30:00Z', true], // Wed 09:30 EDT
    ['2026-12-05T15:00:00Z', false], // Saturday
  ])('isMarketOpen(%s) = %s', (iso, expected) => {
    expect(isMarketOpen(new Date(iso))).toBe(expected);
  });

  it.each([
    ['2026-12-01T15:00:00Z', '2026-12-01T15:00:00.000Z'], // open -> now
    ['2026-12-01T12:00:00Z', '2026-12-01T14:30:00.000Z'], // Tue pre-market -> same day
    ['2026-12-04T22:00:00Z', '2026-12-07T14:30:00.000Z'], // Fri after close -> Mon
    ['2026-12-06T12:00:00Z', '2026-12-07T14:30:00.000Z'], // Sunday -> Mon
    ['2026-07-01T12:00:00Z', '2026-07-01T13:30:00.000Z'], // summer (EDT)
    ['2026-03-07T12:00:00Z', '2026-03-09T13:30:00.000Z'], // Sat before DST starts -> Mon EDT
  ])('nextMarketOpen(%s) = %s', (iso, expected) => {
    expect(nextMarketOpen(new Date(iso)).toISOString()).toBe(expected);
  });
});
