import { Link } from "react-router-dom";
import {
  WEEKDAY_LABELS,
  bookingStartLabel,
  bookingsByDay,
  buildMonthCells,
  formatDayKey,
  formatMonthLabel,
  isSameMonth,
} from "../lib/bookingCalendar";
import { bookingPath, bookingPillClass, formatCurrency, formatStatus, guestPillClass } from "../lib/format";
import type { SupportBookingListRow } from "../types/booking";

type BookingMonthCalendarProps = {
  month: Date;
  rows: SupportBookingListRow[];
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
};

function cardMeta(booking: SupportBookingListRow, time: string): string {
  if (booking.kind === "bulk_order") {
    const count = booking.vehicle_count;
    const vehicles = `${count} vehicle${count === 1 ? "" : "s"}`;
    const amount = formatCurrency(booking.total_amount);
    return [time, "Bulk", vehicles, amount].filter(Boolean).join(" · ");
  }
  return [time, booking.client_type].filter(Boolean).join(" · ");
}

export default function BookingMonthCalendar({
  month,
  rows,
  onPrevious,
  onNext,
  onToday,
}: BookingMonthCalendarProps) {
  const todayKey = formatDayKey(new Date());
  const byDay = bookingsByDay(rows);
  const cells = buildMonthCells(month);
  const onThisMonth = isSameMonth(month, new Date());

  return (
    <section className="month-calendar" aria-label="Bookings calendar">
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
            const dayBookings = byDay.get(cell.key) ?? [];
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
                  {dayBookings.map((booking) => {
                    const time = bookingStartLabel(booking);
                    return (
                      <Link key={`${booking.kind}-${booking.id}`} to={bookingPath(booking)} className="booking-card">
                        <div className="booking-card-top">
                          <strong>{booking.booking_reference}</strong>
                          <span className={bookingPillClass(booking.status)}>{formatStatus(booking.status)}</span>
                        </div>
                        <p>
                          {booking.client_name}
                          {booking.is_guest ? (
                            <>
                              {" "}
                              <span className={guestPillClass()}>Guest</span>
                            </>
                          ) : null}
                        </p>
                        <p className="muted">{cardMeta(booking, time)}</p>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
