import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AppShell from "../components/AppShell";
import EmptyState from "../components/EmptyState";
import LoadingLine from "../components/LoadingLine";
import StatusBanner from "../components/StatusBanner";
import ValetDayMonthCalendar from "../components/ValetDayMonthCalendar";
import { startOfMonth } from "../lib/bookingCalendar";
import { loadError, type LoadState } from "../lib/load";
import { getCrewList } from "../store/api/crewApi";
import { getValetDays } from "../store/api/valetDayApi";
import type { CrewMemberListItem } from "../types/crew";
import type { ValetDay } from "../types/valetDay";

export default function ValetDaysPage() {
  const [cache, setCache] = useState<LoadState<ValetDay[]>>({ status: "loading" });
  const [crew, setCrew] = useState<CrewMemberListItem[]>([]);
  const [month, setMonth] = useState(() => startOfMonth(new Date()));

  const load = useCallback(async () => {
    const [rows, crewRows] = await Promise.all([getValetDays(), getCrewList().catch(() => [] as CrewMemberListItem[])]);
    setCache({ status: "ok", data: rows });
    setCrew(crewRows);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void load().catch((err: unknown) => {
      if (!cancelled) setCache({ status: "error", message: loadError(err, "Could not load valet days.") });
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  const rows = cache.status === "ok" ? cache.data : [];
  const names = new Map(crew.map((member) => [member.id, member.name]));
  const monthPrefix = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
  const inMonth = rows.filter((day) => day.date.startsWith(monthPrefix)).length;

  return (
    <AppShell>
      <section className="welcome welcome--split">
        <div>
          <p className="kicker">Work</p>
          <h1 className="page-title">Valet days</h1>
          <p className="lede">
            Month by month. One detailer is blocked for the whole window. The first customer slot is 30 minutes after
            the window starts.
          </p>
        </div>
        <Link to="/valet-days/new" className="btn btn-primary">
          New valet day
        </Link>
      </section>
      {cache.status === "error" ? <StatusBanner notice={{ type: "error", message: cache.message }} /> : null}
      {cache.status === "ok" ? (
        <p className="muted">
          {inMonth} this month · {rows.length} valet day{rows.length === 1 ? "" : "s"}
        </p>
      ) : null}
      {cache.status === "loading" ? <LoadingLine>Loading valet days…</LoadingLine> : null}
      {cache.status === "error" ? (
        <EmptyState
          message="Could not load valet days. Retry to try again."
          actionLabel="Retry"
          onAction={() =>
            void load().catch((err: unknown) =>
              setCache({ status: "error", message: loadError(err, "Could not load valet days.") }),
            )
          }
        />
      ) : null}
      {cache.status === "ok" ? (
        <ValetDayMonthCalendar
          month={month}
          rows={rows}
          detailerNames={names}
          onPrevious={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}
          onNext={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}
          onToday={() => setMonth(startOfMonth(new Date()))}
        />
      ) : null}
    </AppShell>
  );
}
