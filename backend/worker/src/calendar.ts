import { DateTime } from 'luxon';
import type { Target, Ticket } from '@supportflow/contracts';
export interface Calendar {
  timezone: string;
  hours: string[];
  holidays: string[];
}
export type Pauses = [string, string][];
function windowOn(day: DateTime, calendar: Calendar) {
  const hours = calendar.hours[day.weekday - 1];
  if (!hours || hours === 'closed' || calendar.holidays.includes(day.toISODate()!)) return;
  const at = (v: string) =>
    day
      .set({ hour: Number(v.slice(0, 2)), minute: Number(v.slice(3)), second: 0, millisecond: 0 })
      .toMillis();
  return [at(hours.slice(0, 5)), at(hours.slice(6))] as const;
}
export function available(calendar: Calendar, shift: string, businessHours: boolean, now: Date) {
  const local = DateTime.fromJSDate(now, { zone: calendar.timezone });
  const time = local.toFormat('HH:mm');
  if (shift && (time < shift.slice(0, 5) || time >= shift.slice(6))) return false;
  if (!businessHours) return true;
  const range = windowOn(local, calendar);
  return !!range && now.getTime() >= range[0] && now.getTime() < range[1];
}
export function matchTarget(
  targets: Target[],
  ticket: Pick<Ticket, 'priority' | 'categoryId' | 'departmentId'>,
) {
  const weight = (r: Target) => Number(!!r.departmentId) * 2 + Number(!!r.categoryId);
  return targets
    .filter(
      (r) =>
        r.priority === ticket.priority &&
        (!r.departmentId || r.departmentId === ticket.departmentId) &&
        (!r.categoryId || r.categoryId === ticket.categoryId),
    )
    .sort((a, b) => weight(b) - weight(a))[0];
}
// Spend a working-minute budget inside local calendar windows, skipping each pause exactly once.
export function deadline(
  start: Date,
  minutes: number,
  pauses: Pauses,
  calendar?: Calendar,
): Date | null {
  let remaining = minutes * 60000;
  let day = DateTime.fromJSDate(start, { zone: calendar?.timezone ?? 'UTC' }).startOf('day');
  const blocked = pauses.map(([a, b]) => [Date.parse(a), Date.parse(b)] as const);
  if (calendar && !calendar.hours.some((h) => h !== 'closed')) return null;
  for (let i = 0; i < 3660; i++, day = day.plus({ days: 1 })) {
    const range = calendar ? windowOn(day, calendar) : ([start.getTime(), Infinity] as const);
    if (!range) continue;
    let from = Math.max(range[0], start.getTime());
    const end = range[1];
    if (end <= from) continue;
    for (const [a, b] of blocked) {
      if (b <= from) continue;
      if (a >= end) break;
      if (a - from >= remaining) return new Date(from + remaining);
      remaining -= Math.max(0, a - from);
      from = Math.max(from, b);
      if (from >= end) break;
    }
    if (end - from >= remaining) return new Date(from + remaining);
    remaining -= Math.max(0, end - from);
  }
  return null;
}
