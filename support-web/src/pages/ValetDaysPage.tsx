import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AppShell from "../components/AppShell";
import EmptyState from "../components/EmptyState";
import LoadingLine from "../components/LoadingLine";
import StatusBanner from "../components/StatusBanner";
import { loadError, type LoadState } from "../lib/load";
import { getCrewList } from "../store/api/crewApi";
import { getValetDays } from "../store/api/valetDayApi";
import type { CrewMemberListItem } from "../types/crew";
import type { ValetDay } from "../types/valetDay";

export default function ValetDaysPage() {
  const [cache, setCache] = useState<LoadState<ValetDay[]>>({ status: "loading" });
  const [crew, setCrew] = useState<CrewMemberListItem[]>([]);

  const load = useCallback(async () => {
    const rows = await getValetDays();
    setCache({ status: "ok", data: rows });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([getValetDays(), getCrewList().catch(() => [] as CrewMemberListItem[])])
      .then(([rows, crewRows]) => {
        if (!cancelled) {
          setCache({ status: "ok", data: rows });
          setCrew(crewRows);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setCache({ status: "error", message: loadError(err, "Could not load valet days.") });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = cache.status === "ok" ? cache.data : [];
  const names = new Map(crew.map((member) => [member.id, member.name]));
  const groups = new Map<string, ValetDay[]>();
  for (const day of rows) {
    const key = day.detailerId || "unassigned";
    groups.set(key, [...(groups.get(key) ?? []), day]);
  }

  return (
    <AppShell>
      <section className="welcome welcome--split">
        <div>
          <p className="kicker">Work</p>
          <h1 className="page-title">Valet days</h1>
          <p className="lede">
            One detailer is blocked for the whole window. The first customer slot is 30 minutes after the window starts.
          </p>
        </div>
        <Link to="/valet-days/new" className="btn btn-primary">
          New valet day
        </Link>
      </section>
      {cache.status === "error" ? <StatusBanner notice={{ type: "error", message: cache.message }} /> : null}
      {cache.status === "loading" ? <LoadingLine>Loading valet days…</LoadingLine> : null}
      {cache.status === "ok" && rows.length === 0 ? (
        <EmptyState message="Schedule a draft, then open it to block the detailer." />
      ) : null}
      {rows.length > 0
        ? [...groups.entries()].map(([detailerId, days]) => (
            <section key={detailerId} className="card stack-form">
              <h2>{names.get(detailerId) || "Detailer"}</h2>
              <ul className="booking-list">
                {days.map((day) => (
                  <li key={day.id}>
                    <Link to={`/valet-days/${day.id}`} className="booking-item history-link">
                      <div className="booking-item-top">
                        <strong>{day.venueName}</strong>
                        <span className="pill-row">
                          {day.conflict ? <span className="pill pill-error">conflict</span> : null}
                          <span className={day.status === "open" ? "pill pill-ok" : "pill"}>{day.status}</span>
                        </span>
                      </div>
                      <p>
                        {day.date} · {day.startTime}–{day.endTime}
                      </p>
                      <p className="muted">
                        {day.bookingCount} of {day.capacity} slots · {day.serviceTypes.join(", ")}
                        {day.forceRun ? " · force run" : ""}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))
        : null}
      {cache.status === "error" ? (
        <button type="button" className="btn btn-ghost" onClick={() => void load()}>
          Retry
        </button>
      ) : null}
    </AppShell>
  );
}
