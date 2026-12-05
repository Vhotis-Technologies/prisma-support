/**
 * Place support booking rows on a Monday-first month grid.
 * Prefers `appointment_date_iso`; falls back to the display label
 * (`05 Dec 2026, 14:00`) so older payloads still land on a day.
 */
import type { SupportBookingListRow } from "../types/booking";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function formatDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function formatMonthLabel(month: Date): string {
  return month.toLocaleDateString("en-IE", { month: "long", year: "numeric" });
}

export function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

export function bookingDayKey(row: SupportBookingListRow): string | null {
  const iso = row.appointment_date_iso?.trim() ?? "";
  if (/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso.slice(0, 10);

  const label = row.appointment_date ?? "";
  const match = label.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})/);
  if (!match) return null;
  const month = MONTHS.indexOf(match[2].toLowerCase());
  if (month < 0) return null;
  return `${match[3]}-${String(month + 1).padStart(2, "0")}-${String(Number(match[1])).padStart(2, "0")}`;
}

export function bookingStartLabel(row: SupportBookingListRow): string {
  const explicit = row.start_time_hhmm?.trim();
  if (explicit) return explicit;
  const match = (row.appointment_date ?? "").match(/(\d{2}:\d{2})/);
  return match?.[1] ?? "";
}

export type MonthCell = {
  key: string;
  date: Date;
  inMonth: boolean;
};

/** Six weeks, Monday first, including leading and trailing days. */
export function buildMonthCells(month: Date): MonthCell[] {
  const first = startOfMonth(month);
  const lead = (first.getDay() + 6) % 7;
  const start = new Date(first);
  start.setDate(first.getDate() - lead);

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return {
      key: formatDayKey(date),
      date,
      inMonth: date.getMonth() === first.getMonth(),
    };
  });
}

export function bookingsByDay(rows: SupportBookingListRow[]): Map<string, SupportBookingListRow[]> {
  const grouped = new Map<string, SupportBookingListRow[]>();
  for (const row of rows) {
    const key = bookingDayKey(row);
    if (!key) continue;
    const bucket = grouped.get(key);
    if (bucket) bucket.push(row);
    else grouped.set(key, [row]);
  }
  for (const bucket of grouped.values()) {
    bucket.sort((a, b) => {
      const time = bookingStartLabel(a).localeCompare(bookingStartLabel(b));
      if (time !== 0) return time;
      return a.booking_reference.localeCompare(b.booking_reference);
    });
  }
  return grouped;
}
