const MINUTE = 60_000; const HOUR = 60 * MINUTE; const DAY = 24 * HOUR;
const many = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** How long something has taken, as "18 min", "2 hours" or "3 days". */
export function span(since: string, now = Date.now()): string {
  const ms = Math.max(0, now - Date.parse(since));
  if (ms < MINUTE) return 'just now';
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)} min`;
  return ms < DAY ? many(Math.floor(ms / HOUR), 'hour') : many(Math.floor(ms / DAY), 'day');
}

/** Counts calendar days in the project's time zone, so "yesterday" means the day before today and not 24 hours ago. */
const daysAgo = (at: string, timeZone: string | undefined, now: number) => {
  const day = (time: number) => Date.parse(new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' }).format(time));
  return Math.round((day(now) - day(Date.parse(at))) / DAY);
};
const format = (at: string, timeZone: string | undefined, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone, ...options }).format(new Date(at));

/** The day something happened, as "Today", "Yesterday", "Tuesday" or "11 June". */
export function dayOf(at: string, timeZone?: string, now = Date.now()): string {
  const days = daysAgo(at, timeZone, now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return format(at, timeZone, days < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long', ...(days > 300 && { year: 'numeric' }) });
}
/** Inside a sentence: "yesterday", but still "Tuesday". */
const inWords = (text: string) => text.replace(/^(Today|Yesterday)\b/, (day) => day.toLowerCase());
export const dayInWords = (at: string, timeZone?: string, now = Date.now()) => inWords(dayOf(at, timeZone, now));
/** How old something is, as "18 min ago", "Yesterday" or "3 days ago". */
export function ago(at: string, timeZone?: string, now = Date.now()): string {
  const days = daysAgo(at, timeZone, now);
  if (days === 1 && now - Date.parse(at) > 12 * HOUR) return 'Yesterday';
  if (days > 1) return `${days} days ago`;
  const text = span(at, now);
  return text === 'just now' ? 'Just now' : `${text} ago`;
}
/** "Monday 10:02" or "11 June, 10:02". */
export function moment(at: string, timeZone?: string, now = Date.now()): string {
  const day = dayOf(at, timeZone, now);
  return `${day}${/\d/.test(day) ? ',' : ''} ${format(at, timeZone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
}
export const momentInWords = (at: string, timeZone?: string, now = Date.now()) => inWords(moment(at, timeZone, now));
