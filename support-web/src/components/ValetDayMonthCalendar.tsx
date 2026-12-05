import { Link } from "react-router-dom";
import {
  WEEKDAY_LABELS,
  buildMonthCells,
  formatDayKey,
  formatMonthLabel,
  isSameMonth,
} from "../lib/bookingCalendar";
import type { ValetDay } from "../types/valetDay";

type ValetDayMonthCalendarProps = {
  month: Date;
  rows: ValetDay[];
  detailerNames: Map<string, string>;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
};

function statusClass(status: ValetDay["status"]): string {
  if (status === "open" || status === "confirmed" || status === "completed") return "pill pill-ok";
  if (status === "cancelled") return "pill pill-error";
  return "pill pill-pending";
}

function daysByDate(rows: ValetDay[]): Map<string, ValetDay[]> {
  const grouped = new Map<string, ValetDay[]>();
  for (const day of rows) {
    const key = day.date.slice(0, 10);
    const bucket = grouped.get(key);
    if (bucket) bucket.push(day);
    else grouped.set(key, [day]);
  }
  for (const bucket of grouped.values()) {
    bucket.sort((a, b) => a.startTime.localeCompare(b.startTime) || a.venueName.localeCompare(b.venueName));
  }
  return grouped;
}

export default function ValetDayMonthCalendar({
  month,
  rows,
  detailerNames,
  onPrevious,
  onNext,
  onToday,
}: ValetDayMonthCalendarProps) {
  const todayKey = formatDayKey(new Date());
  const byDay = daysByDate(rows);
  const cells = buildMonthCells(month);
  const onThisMonth = isSameMonth(month, new Date());

  return (
    <section className="month-calendar" aria-label="Valet days calendar">
      <div className="month-nav">
        <button type="button" className="btn btn-ghost month-nav-arrow" onClick={onPrevious} aria-label="Previous month">
          ‹
        </button>
        <h2 className="month-label">{formatMonthLabel(month)}</h2>
        <button type="button" className="btn btn-ghost month-nav-arrow" onClick={onNext} aria-label="Next month">
          ›
        </button>
        <button type="button" className="btn btn-ghost" onClick={onToday} disabled={onThisMonth}>
          Today
        </button>
      </div>

      <div className="month-scroll">
        <div className="month-grid">
          {WEEKDAY_LABELS.map((label) => (
            <div key={label} className="month-dow">
              {label}
            </div>
          ))}
          {cells.map((cell) => {
            const dayRows = byDay.get(cell.key) ?? [];
            const className = [
              "month-cell",
              cell.inMonth ? "" : "month-cell--outside",
              cell.key === todayKey ? "month-cell--today" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <div key={cell.key} className={className}>
                <div className="month-day-num">{cell.date.getDate()}</div>
                <div className="month-cards">
                  {dayRows.map((day) => (
                    <Link
                      key={day.id}
                      to={`/valet-days/${day.id}`}
                      className={day.conflict ? "booking-card booking-card--conflict" : "booking-card"}
                    >
                      <div className="booking-card-top">
                        <strong>{day.venueName}</strong>
                        <span className="pill-row">
                          {day.conflict ? <span className="pill pill-error">conflict</span> : null}
                          <span className={statusClass(day.status)}>{day.status}</span>
                        </span>
                      </div>
                      <p>{detailerNames.get(day.detailerId) || "Detailer"}</p>
                      <p className="muted">
                        {day.startTime}–{day.endTime} · {day.bookingCount} of {day.capacity}
                      </p>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
