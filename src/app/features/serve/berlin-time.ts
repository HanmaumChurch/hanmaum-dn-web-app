/**
 * Calendar values in Europe/Berlin, whatever zone the browser runs in.
 *
 * Berlin is UTC+1 in winter and UTC+2 in summer. A wall time is converted by
 * trying both offsets and keeping those that format back to the same calendar
 * parts: none means the hour was skipped (spring forward), two mean it happens
 * twice (fall back). Both are rejected so no other time gets saved.
 */
export const BERLIN_TZ = 'Europe/Berlin';

export interface WallTime {
  readonly year: number;
  /** 1–12 */
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
}

export type BerlinConversion =
  | { readonly kind: 'ok'; readonly instant: Date }
  | { readonly kind: 'gap' }
  | { readonly kind: 'ambiguous' };

const BERLIN_OFFSETS_MINUTES = [60, 120] as const;

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: BERLIN_TZ,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});

/** The Berlin calendar parts of an instant. */
export function berlinWallTime(instant: Date): WallTime {
  const parts = Object.fromEntries(
    partsFormatter.formatToParts(instant).map(p => [p.type, p.value]),
  ) as Record<string, string>;
  return {
    year: Number(parts['year']),
    month: Number(parts['month']),
    day: Number(parts['day']),
    hour: Number(parts['hour']),
    minute: Number(parts['minute']),
  };
}

function sameWallTime(a: WallTime, b: WallTime): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day
    && a.hour === b.hour && a.minute === b.minute;
}

export function berlinToInstant(wall: WallTime): BerlinConversion {
  const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute);
  const matches = BERLIN_OFFSETS_MINUTES
    .map(offset => new Date(asUtc - offset * 60_000))
    .filter(candidate => sameWallTime(berlinWallTime(candidate), wall));

  if (matches.length === 0) return { kind: 'gap' };
  if (matches.length > 1) return { kind: 'ambiguous' };
  return { kind: 'ok', instant: matches[0] };
}

/**
 * `HH:mm`, `H:mm`, or digits only (`1000`, `930`) for keyboards without a colon.
 * 00:00–23:59.
 */
export function parseTime(value: string): { hour: number; minute: number } | null {
  const match = /^([01]?\d|2[0-3])(?::?)([0-5]\d)$/.exec(value.trim());
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null;
}

/**
 * Figma: `2026.12.13 (일) 10:00` — date, weekday in the app language, 24h time,
 * all in Berlin time.
 */
export function formatBerlinDateTime(iso: string, lang: string): string {
  const instant = new Date(iso);
  const wall = berlinWallTime(instant);
  const weekday = new Intl.DateTimeFormat(lang, { timeZone: BERLIN_TZ, weekday: 'short' }).format(instant);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${wall.year}.${pad(wall.month)}.${pad(wall.day)} (${weekday}) ${pad(wall.hour)}:${pad(wall.minute)}`;
}
