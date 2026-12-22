export type Clock = { now(): Date };
export const realClock: Clock = { now: () => new Date() };

const UNITS: Record<string, number> = { second: 1_000, minute: 60_000, hour: 3_600_000, day: 86_400_000, week: 604_800_000 };

/** Reads the first length of time in a text, such as '10 minutes before asking again'. In milliseconds. */
export function duration(text: string): number | undefined {
  const match = text.match(/(\d+(?:\.\d+)?)\s*(second|minute|hour|day|week)s?\b/i);
  return match ? Number(match[1]) * UNITS[match[2]!.toLowerCase()]! : undefined;
}

/** Minutes since midnight for '10pm', '7am', '22:00' or '7:30 am'. */
export function minuteOfDay(text: string): number | undefined {
  const match = text.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!match) return undefined;
  const half = match[3]?.toLowerCase();
  const hour = half ? (Number(match[1]) % 12) + (half === 'pm' ? 12 : 0) : Number(match[1]);
  const minute = Number(match[2] ?? 0);
  return hour < 24 && minute < 60 ? hour * 60 + minute : undefined;
}

export function localMinute(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  const part = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return part('hour') * 60 + part('minute');
}

/** If `at` falls in quiet hours such as '10pm to 7am', returns when they end. Otherwise returns `at`. */
export function afterQuietHours(at: Date, quietHours: string | undefined, timeZone: string): Date {
  const [from, to] = (quietHours ?? '').split(/\s+to\s+|\s*-\s*/).map(minuteOfDay);
  if (from === undefined || to === undefined || from === to) return at;
  const minute = localMinute(at, timeZone);
  const quiet = from < to ? minute >= from && minute < to : minute >= from || minute < to;
  if (!quiet) return at;
  const end = new Date(at.getTime() + ((to - minute + 1440) % 1440) * 60_000);
  end.setUTCSeconds(0, 0);
  return end;
}

export function validTimeZone(timeZone: string | undefined): string {
  try { new Intl.DateTimeFormat('en', { timeZone }); return timeZone ?? 'UTC'; } catch { return 'UTC'; }
}

/** 'Tue 22 Dec, 10:02', in the project's time zone. */
export const shortTime = (at: string | Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(at));

/** '2026-12-22', in the project's time zone. */
export const localDate = (at: Date, timeZone: string) => new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' }).format(at);

/** Reads '2026-12-23T09:00' as a time in the project's own time zone. */
export function localTime(value: string, timeZone: string): Date | undefined {
  const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::\d{2})?(Z|[+-]\d{2}:\d{2})?$/);
  if (!match) return undefined;
  const asUtc = new Date(`${match[1]}T${match[2]}:00${match[3] ?? 'Z'}`);
  if (match[3] || Number.isNaN(asUtc.getTime())) return Number.isNaN(asUtc.getTime()) ? undefined : asUtc;
  const shown = new Date(`${new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'medium' }).format(asUtc).replace(' ', 'T')}Z`);
  return new Date(asUtc.getTime() - (shown.getTime() - asUtc.getTime()));
}
