import AppShell from "../components/AppShell";
import BookingMonthCalendar from "../components/BookingMonthCalendar";
import EmptyState from "../components/EmptyState";
import LoadingLine from "../components/LoadingLine";
import StatusBanner from "../components/StatusBanner";
import { useBookingsListFlow } from "../app-hooks/useBookingsListFlow";

export default function BookingsPage() {
  const {
    searchQuery,
    setSearchQuery,
    guestOnly,
    setGuestOnly,
    rows,
    filtered,
    month,
    goToPreviousMonth,
    goToNextMonth,
    goToToday,
    queueHint,
    refreshing,
    onRefresh,
  } = useBookingsListFlow();

  const showCalendar = rows.status === "ok" || filtered.length > 0;

  return (
    <AppShell>
      <section className="welcome welcome--split">
        <div>
          <p className="kicker">Work</p>
          <h1 className="page-title">Bookings</h1>
          <p className="lede">Month by month. Open a card for the appointment or fleet order.</p>
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={refreshing || rows.status === "loading"}
          onClick={onRefresh}
        >
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </section>

      <StatusBanner
        notice={rows.status === "error" ? { type: "error", message: rows.message } : null}
      />

      <div className="toolbar-row">
        <label className="field">
          <span className="visually-hidden">Search bookings</span>
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search by reference or client name"
            autoComplete="off"
          />
        </label>
        <p className="muted">{queueHint}</p>
        <label className="check-row">
          <input
            type="checkbox"
            checked={guestOnly}
            onChange={(event) => setGuestOnly(event.target.checked)}
          />
          <span>Guests only</span>
        </label>
      </div>

      {rows.status === "loading" && filtered.length === 0 ? (
        <LoadingLine>Loading bookings…</LoadingLine>
      ) : rows.status === "error" && filtered.length === 0 ? (
        <EmptyState
          message="Could not load bookings. Retry to try again."
          actionLabel="Retry"
          onAction={onRefresh}
          actionDisabled={refreshing}
        />
      ) : showCalendar ? (
        <BookingMonthCalendar
          month={month}
          rows={filtered}
          onPrevious={goToPreviousMonth}
          onNext={goToNextMonth}
          onToday={goToToday}
        />
      ) : null}
    </AppShell>
  );
}
