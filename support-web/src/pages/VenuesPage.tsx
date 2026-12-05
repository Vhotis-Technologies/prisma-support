import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AppShell from "../components/AppShell";
import EmptyState from "../components/EmptyState";
import LoadingLine from "../components/LoadingLine";
import StatusBanner from "../components/StatusBanner";
import { loadError, type LoadState } from "../lib/load";
import { getVenuesList } from "../store/api/venueApi";
import type { VenueSummary } from "../types/venue";

type Cache = { state: LoadState<VenueSummary[]> };

export default function VenuesPage() {
  const [cache, setCache] = useState<Cache>({ state: { status: "loading" } });
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const payload = await getVenuesList();
    return payload.venues;
  }, []);

  useEffect(() => {
    let cancelled = false;
    void load()
      .then((venues) => {
        if (!cancelled) setCache({ state: { status: "ok", data: venues } });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setCache({
            state: {
              status: "error",
              message: loadError(err, "Could not load venues."),
            },
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    try {
      const venues = await load();
      setCache({ state: { status: "ok", data: venues } });
    } catch (err: unknown) {
      setCache({
        state: { status: "error", message: loadError(err, "Could not load venues.") },
      });
    } finally {
      setRefreshing(false);
    }
  }

  const venues = cache.state.status === "ok" ? cache.state.data : [];
  const needle = query.trim().toLowerCase();
  const filtered = needle
    ? venues.filter((venue) =>
        [venue.name, venue.code, venue.address, venue.slug].join(" ").toLowerCase().includes(needle),
      )
    : venues;
  const errorMessage = cache.state.status === "error" ? cache.state.message : null;

  return (
    <AppShell>
      <section className="welcome welcome--split">
        <div>
          <p className="kicker">Work</p>
          <h1 className="page-title">Venues</h1>
          <p className="lede">
            Sites where Prisma runs a valet day. Customers book with the venue code. Terms stay internal.
          </p>
        </div>
        <div className="chip-row chip-row--flush">
          <button type="button" className="btn btn-ghost" disabled={refreshing} onClick={onRefresh}>
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
          <Link to="/venues/new" className="btn btn-primary">
            New venue
          </Link>
        </div>
      </section>

      <StatusBanner notice={errorMessage ? { type: "error", message: errorMessage } : null} />

      <div className="toolbar-row">
        <label className="field">
          <span className="visually-hidden">Search venues</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, code, or address"
            autoComplete="off"
          />
        </label>
      </div>

      {cache.state.status === "loading" ? (
        <LoadingLine>Loading venues…</LoadingLine>
      ) : filtered.length === 0 ? (
        <EmptyState
          message={
            needle
              ? "No matches for your search."
              : errorMessage
                ? "Could not load venues. Retry to try again."
                : "Create a venue to give customers a code and a booking link."
          }
          actionLabel={errorMessage ? "Retry" : undefined}
          onAction={errorMessage ? onRefresh : undefined}
          actionDisabled={refreshing}
        />
      ) : (
        <ul className="booking-list">
          {filtered.map((venue) => (
            <li key={venue.id}>
              <Link to={`/venues/${venue.id}`} className="booking-item history-link">
                <div className="booking-item-top">
                  <strong>{venue.name}</strong>
                  <span className={venue.status === "active" ? "pill pill-ok" : "pill"}>{venue.status}</span>
                </div>
                <p>
                  {venue.code} · {venue.venueType}
                </p>
                <p className="muted">
                  {venue.activeTerms
                    ? `${venue.activeTerms.discountPercent}% off · ${venue.activeTerms.allowedServiceTypes.join(", ")}`
                    : "No active terms"}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}
