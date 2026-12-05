/**
 * Bookings for the month calendar, with client-side search (same fields as the support app).
 * @module app-hooks/useBookingsListFlow
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { bookingDayKey, startOfMonth } from "../lib/bookingCalendar";
import { getSupportBookingsList } from "../store/api/bookingApi";
import type { SupportBookingListRow } from "../types/booking";
import { loadError, type LoadState } from "../lib/load";

function normalizeQuery(q: string): string {
  return q.trim().toLowerCase();
}

function rowMatchesSearch(row: SupportBookingListRow, q: string): boolean {
  if (!q) return true;
  const name = (row.client_name ?? "").toLowerCase();
  const ref = (row.booking_reference ?? "").toLowerCase();
  return name.includes(q) || ref.includes(q);
}

export function useBookingsListFlow() {
  const [searchQuery, setSearchQuery] = useState("");
  const [guestOnly, setGuestOnly] = useState(false);
  const [rows, setRows] = useState<LoadState<SupportBookingListRow[]>>({
    status: "loading",
  });
  const [refreshing, setRefreshing] = useState(false);
  const [month, setMonth] = useState(() => startOfMonth(new Date()));

  useEffect(() => {
    let cancelled = false;
    void getSupportBookingsList()
      .then((data) => {
        if (!cancelled) setRows({ status: "ok", data });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setRows({
            status: "error",
            message: loadError(
              err,
              "Could not load bookings. Check CLIENT_API_URL and SUPPORT_INTERNAL_API_KEY on the support server.",
            ),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void getSupportBookingsList()
      .then((data) => setRows({ status: "ok", data }))
      .catch((err: unknown) => {
        setRows({
          status: "error",
          message: loadError(err, "Could not load bookings"),
        });
      })
      .finally(() => setRefreshing(false));
  }, []);

  const filtered = useMemo(() => {
    const data = rows.status === "ok" ? rows.data : [];
    const q = normalizeQuery(searchQuery);
    return data.filter((row) => {
      if (guestOnly && row.kind === "appointment" && !row.is_guest) return false;
      if (guestOnly && row.kind === "bulk_order" && !row.is_guest) return false;
      return rowMatchesSearch(row, q);
    });
  }, [rows, searchQuery, guestOnly]);

  const total = rows.status === "ok" ? rows.data.length : 0;
  const q = normalizeQuery(searchQuery);
  const monthPrefix = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
  const inMonth = filtered.filter((row) => bookingDayKey(row)?.startsWith(monthPrefix)).length;
  const queueHint =
    rows.status === "loading" && total === 0
      ? "Loading bookings…"
      : q && filtered.length !== total
        ? `${inMonth} this month · ${filtered.length} of ${total} match`
        : `${inMonth} this month · ${total} appointments`;

  const goToPreviousMonth = () => {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1));
  };
  const goToNextMonth = () => {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1));
  };
  const goToToday = () => {
    setMonth(startOfMonth(new Date()));
  };

  return {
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
  };
}
