import { MARKET_CLOSE, MARKET_OPEN, MARKET_TIMEZONE } from './constant';

/**
 * Market session: Monday–Friday, MARKET_OPEN (inclusive) to MARKET_CLOSE (exclusive),
 * in MARKET_TIMEZONE wall-clock time (DST-aware via Intl). Exchange holidays are not modelled.
 */

interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatter = new Intl.DateTimeFormat('en-US', {
  timeZone: MARKET_TIMEZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

function zonedParts(date: Date): ZonedParts {
  const p = Object.fromEntries(
    formatter
      .formatToParts(date)
      .map(({ type, value }) => [type, Number(value)]),
  );
  return {
    year: p.year,
    month: p.month,
    day: p.day,
    hour: p.hour,
    minute: p.minute,
    second: p.second,
  };
}

/** Offset (ms) of MARKET_TIMEZONE from UTC at the given instant. */
function offsetMs(date: Date): number {
  const p = zonedParts(date);
  const asUtc = Date.UTC(
    p.year,
    p.month - 1,
    p.day,
    p.hour,
    p.minute,
    p.second,
  );
  return asUtc - (date.getTime() - date.getUTCMilliseconds());
}

/** UTC instant for a wall-clock time in MARKET_TIMEZONE. */
function zonedToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  let ts = guess - offsetMs(new Date(guess));
  ts = guess - offsetMs(new Date(ts)); // second pass corrects across a DST boundary
  return new Date(ts);
}

const isWeekday = (year: number, month: number, day: number) => {
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return dow >= 1 && dow <= 5;
};

const toMinutes = ({ hour, minute }: { hour: number; minute: number }) =>
  hour * 60 + minute;

export function isMarketOpen(now: Date = new Date()): boolean {
  const p = zonedParts(now);
  if (!isWeekday(p.year, p.month, p.day)) return false;
  const minutes = toMinutes(p);
  return minutes >= toMinutes(MARKET_OPEN) && minutes < toMinutes(MARKET_CLOSE);
}

/** `now` if the market is open, otherwise the start of the next session. */
export function nextMarketOpen(now: Date = new Date()): Date {
  if (isMarketOpen(now)) return now;
  const p = zonedParts(now);
  for (let i = 0; i <= 7; i++) {
    const d = new Date(Date.UTC(p.year, p.month - 1, p.day + i));
    const [y, m, day] = [
      d.getUTCFullYear(),
      d.getUTCMonth() + 1,
      d.getUTCDate(),
    ];
    if (!isWeekday(y, m, day)) continue;
    const open = zonedToUtc(y, m, day, MARKET_OPEN.hour, MARKET_OPEN.minute);
    if (open.getTime() > now.getTime()) return open;
  }
  throw new Error('Unable to determine next market open');
}
