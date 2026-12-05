import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import LoadingLine from "../components/LoadingLine";
import StatusBanner from "../components/StatusBanner";
import { loadError, type LoadState, type Notice } from "../lib/load";
import { formatCurrency } from "../lib/format";
import { getCrewList } from "../store/api/crewApi";
import {
  cancelValetDay,
  createValetDay,
  downloadValetLedger,
  getValetDay,
  markEarningPaid,
  openValetDay,
  reassignValetDay,
  redeemFreeWash,
  updateValetDay,
} from "../store/api/valetDayApi";
import { getVenuesList } from "../store/api/venueApi";
import type { CrewMemberListItem } from "../types/crew";
import type { ValetDay, ValetDayWrite } from "../types/valetDay";
import type { VenueSummary } from "../types/venue";

function emptyWrite(): ValetDayWrite {
  return {
    venue_id: "",
    date: "",
    start_time: "10:00",
    end_time: "16:00",
    service_types: [],
    detailer_id: "",
    booking_cutoff_hours: 48,
    min_bookings: 4,
    force_run: false,
    concession_fee_override: "",
    internal_notes: "",
  };
}

function fromDay(day: ValetDay): ValetDayWrite {
  return {
    venue_id: day.venueId,
    date: day.date,
    start_time: day.startTime,
    end_time: day.endTime,
    service_types: day.serviceTypes,
    detailer_id: day.detailerId,
    booking_cutoff_hours: day.bookingCutoffHours,
    min_bookings: day.minBookings,
    force_run: day.forceRun,
    concession_fee_override: day.concessionFeeOverride ?? "",
    internal_notes: day.internalNotes,
  };
}

type Cache = { id: string; state: LoadState<ValetDay | null> };

export default function ValetDayEditorPage() {
  const { valetDayId = "new" } = useParams();
  const isNew = valetDayId === "new";
  const navigate = useNavigate();
  const [cache, setCache] = useState<Cache>({ id: valetDayId, state: { status: "loading" } });
  const [venues, setVenues] = useState<VenueSummary[]>([]);
  const [crew, setCrew] = useState<CrewMemberListItem[]>([]);
  const [form, setForm] = useState<ValetDayWrite>(emptyWrite);
  const [reassignTo, setReassignTo] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([getVenuesList(), getCrewList()])
      .then(([venuePayload, crewRows]) => {
        if (cancelled) return;
        setVenues(venuePayload.venues);
        setCrew(crewRows.filter((member) => member.is_active && member.is_verified));
      })
      .catch(() => {
        if (!cancelled) setNotice({ type: "error", message: "Could not load venues or crew." });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isNew) {
      setCache({ id: valetDayId, state: { status: "ok", data: null } });
      setForm(emptyWrite());
      return;
    }
    let cancelled = false;
    void getValetDay(valetDayId)
      .then((day) => {
        if (cancelled) return;
        setCache({ id: valetDayId, state: { status: "ok", data: day } });
        setForm(fromDay(day));
        setReassignTo(day.detailerId);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setCache({
            id: valetDayId,
            state: { status: "error", message: loadError(err, "Could not load this valet day.") },
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isNew, valetDayId]);

  const ready = cache.id === valetDayId ? cache.state : { status: "loading" as const };
  const day = ready.status === "ok" ? ready.data : null;
  const locked = Boolean(day && day.status !== "draft");
  const venue = venues.find((item) => item.id === form.venue_id);
  const services = venue?.activeTerms?.allowedServiceTypes ?? [];

  function setField<K extends keyof ValetDayWrite>(key: K, value: ValetDayWrite[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSave(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    setBusy("save");
    try {
      if (isNew) {
        const created = await createValetDay(form);
        navigate(`/valet-days/${created.id}`, { replace: true });
        return;
      }
      const saved = await updateValetDay(valetDayId, form);
      setCache({ id: valetDayId, state: { status: "ok", data: saved } });
      setForm(fromDay(saved));
      setNotice({ type: "ok", message: locked ? "Notes and run settings saved." : "Draft saved." });
    } catch (err: unknown) {
      setNotice({ type: "error", message: loadError(err, "Could not save the valet day.") });
    } finally {
      setBusy(null);
    }
  }

  async function run(label: string, action: () => Promise<ValetDay>, ok: string) {
    setNotice(null);
    setBusy(label);
    try {
      const saved = await action();
      setCache({ id: valetDayId, state: { status: "ok", data: saved } });
      setForm(fromDay(saved));
      setNotice({ type: "ok", message: ok });
    } catch (err: unknown) {
      setNotice({ type: "error", message: loadError(err, "That action failed.") });
    } finally {
      setBusy(null);
    }
  }

  return (
    <AppShell>
      <section className="welcome">
        <p className="kicker">
          <Link to="/valet-days">Valet days</Link>
        </p>
        <h1 className="page-title">{isNew ? "New valet day" : day?.venueName || "Valet day"}</h1>
      </section>
      <StatusBanner notice={notice} onDismiss={() => setNotice(null)} />
      {ready.status === "loading" ? <LoadingLine>Loading valet day…</LoadingLine> : null}
      {ready.status === "error" ? <StatusBanner notice={{ type: "error", message: ready.message }} /> : null}
      {ready.status === "ok" ? (
        <form className="card stack-form" onSubmit={onSave}>
          <label className="field">
            <span>Venue</span>
            <select
              value={form.venue_id}
              disabled={locked}
              onChange={(event) => {
                setField("venue_id", event.target.value);
                setField("service_types", []);
              }}
              required
            >
              <option value="">Choose a venue</option>
              {venues.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.code})
                </option>
              ))}
            </select>
          </label>
          <div className="field-grid">
            <label className="field">
              <span>Date</span>
              <input type="date" value={form.date} disabled={locked} onChange={(event) => setField("date", event.target.value)} required />
            </label>
            <label className="field">
              <span>Detailer</span>
              <select
                value={form.detailer_id}
                disabled={locked}
                onChange={(event) => setField("detailer_id", event.target.value)}
                required
              >
                <option value="">Choose a detailer</option>
                {crew.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="field-grid">
            <label className="field">
              <span>Window start</span>
              <input type="time" value={form.start_time} disabled={locked} onChange={(event) => setField("start_time", event.target.value)} required />
            </label>
            <label className="field">
              <span>Window end</span>
              <input type="time" value={form.end_time} disabled={locked} onChange={(event) => setField("end_time", event.target.value)} required />
            </label>
          </div>
          <p className="field-hint">09:00–21:00. The first bookable slot is 30 minutes after the start. Slots then sit back to back.</p>
          <fieldset>
            <legend className="field-label">Services</legend>
            {services.length === 0 ? <p className="muted">Choose a venue to see its allowed services.</p> : null}
            {services.map((name) => (
              <label key={name} className="pref-row">
                <input
                  type="checkbox"
                  disabled={locked}
                  checked={form.service_types.includes(name)}
                  onChange={() => {
                    setForm((current) => {
                      const has = current.service_types.includes(name);
                      return {
                        ...current,
                        service_types: has
                          ? current.service_types.filter((item) => item !== name)
                          : [...current.service_types, name],
                      };
                    });
                  }}
                />
                <span>{name}</span>
              </label>
            ))}
          </fieldset>
          <div className="field-grid">
            <label className="field">
              <span>Cut-off hours</span>
              <input
                type="number"
                min={0}
                value={form.booking_cutoff_hours}
                onChange={(event) => setField("booking_cutoff_hours", Number(event.target.value))}
              />
            </label>
            <label className="field">
              <span>Minimum bookings</span>
              <input
                type="number"
                min={0}
                value={form.min_bookings}
                onChange={(event) => setField("min_bookings", Number(event.target.value))}
              />
            </label>
          </div>
          <label className="pref-row">
            <span>Force run if the minimum is missed</span>
            <input type="checkbox" checked={form.force_run} onChange={(event) => setField("force_run", event.target.checked)} />
          </label>
          <label className="field">
            <span>Concession fee override</span>
            <input
              inputMode="decimal"
              value={form.concession_fee_override}
              onChange={(event) => setField("concession_fee_override", event.target.value)}
            />
          </label>
          <label className="field">
            <span>Internal notes</span>
            <textarea rows={3} value={form.internal_notes} onChange={(event) => setField("internal_notes", event.target.value)} />
          </label>
          {day ? (
            <p className="muted">
              {day.capacity} slots of {day.slotMinutes} minutes. {day.bookingCount} booked, {day.slotsRemaining} left.{" "}
              {day.slots.join(", ")}
            </p>
          ) : null}
          <button type="submit" className="btn btn-primary" disabled={busy !== null}>
            {busy === "save" ? "Saving…" : isNew ? "Create draft" : "Save"}
          </button>
        </form>
      ) : null}
      {day && day.status === "draft" ? (
        <section className="card stack-form">
          <h2>Open</h2>
          <p className="muted">This blocks the detailer for the window. If they already have a job in it, nothing changes.</p>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy !== null}
            onClick={() => void run("open", () => openValetDay(day.id), "Valet day is open and the detailer is blocked.")}
          >
            {busy === "open" ? "Opening…" : "Open valet day"}
          </button>
        </section>
      ) : null}
      {day && (day.status === "open" || day.status === "confirmed") ? (
        <section className="card stack-form">
          <h2>Reassign detailer</h2>
          <label className="field">
            <span>New detailer</span>
            <select value={reassignTo} onChange={(event) => setReassignTo(event.target.value)}>
              {crew.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy !== null || !reassignTo}
            onClick={() =>
              void run("reassign", () => reassignValetDay(day.id, reassignTo), "Detailer moved. The block moved with them.")
            }
          >
            {busy === "reassign" ? "Moving…" : "Reassign"}
          </button>
        </section>
      ) : null}
      {day ? (
        <section className="card stack-form">
          <h2>Day report</h2>
          {day.conflict ? <p className="muted">This window overlaps another valet day for the same detailer.</p> : null}
          <p className="muted">
            {day.bookingCount} of {day.capacity} slots filled.
            {Object.entries(day.metrics.statusCounts)
              .map(([name, count]) => ` ${count} ${name}`)
              .join(".")}
          </p>
          <dl className="meta meta-2">
            <div>
              <dt>Revenue</dt>
              <dd>{formatCurrency(Number(day.metrics.revenue))}</dd>
            </div>
            <div>
              <dt>Discounts given</dt>
              <dd>{formatCurrency(Number(day.metrics.discounts))}</dd>
            </div>
            <div>
              <dt>Commission</dt>
              <dd>{formatCurrency(Number(day.metrics.commission))}</dd>
            </div>
            <div>
              <dt>Concession</dt>
              <dd>{formatCurrency(Number(day.metrics.concession))}</dd>
            </div>
            <div>
              <dt>Contribution</dt>
              <dd>{formatCurrency(Number(day.metrics.contribution))}</dd>
            </div>
          </dl>
          <p className="muted">Contribution is revenue excluding VAT, minus commission and the concession fee.</p>
          {day.bookings.length === 0 ? <p className="muted">No bookings yet.</p> : null}
          {day.bookings.length > 0 ? (
            <ul className="booking-list">
              {day.bookings.map((booking) => (
                <li key={booking.reference} className="booking-item">
                  <div className="booking-item-top">
                    <strong>
                      {booking.start || "Slot"} · {booking.reference}
                    </strong>
                    <span className="pill">{booking.status}</span>
                  </div>
                  <p className="muted">
                    {booking.service} · {formatCurrency(Number(booking.total))} · discount {formatCurrency(Number(booking.discount))}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
          {day.earnings.map((earning) => (
            <div key={earning.id} className="booking-item">
              <div className="booking-item-top">
                <strong>
                  {earning.kind} · {formatCurrency(Number(earning.amount))}
                </strong>
                <span className="pill">{earning.voidedAt ? "voided" : earning.paidAt ? "paid" : "unpaid"}</span>
              </div>
              <p className="muted">
                {earning.bookingReference || "Day fee"}
                {earning.redeemedCode ? ` · voucher ${earning.redeemedCode}` : ""}
                {earning.paidBy ? ` · ${earning.paidBy}` : ""}
              </p>
              {!earning.voidedAt && !earning.paidAt ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy !== null}
                  onClick={() => void run(earning.id, () => markEarningPaid(earning.id), "Marked paid. Nothing was sent.")}
                >
                  {busy === earning.id ? "Saving…" : "Mark paid"}
                </button>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}
      {day ? (
        <section className="card stack-form">
          <h2>Ledger</h2>
          <p className="muted">One row per date: bookings, completed, revenue, and commission. No customer name, email, phone, or plate.</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void downloadValetLedger(day.date.slice(0, 7), day.venueId).catch((err) => setNotice({ type: "error", message: loadError(err, "Could not download the ledger.") }))}
          >
            Download {day.date.slice(0, 7)} CSV
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() =>
              void redeemFreeWash(day.venueId)
                .then((code) => setNotice({ type: "ok", message: `Free wash voucher ${code}` }))
                .catch((err) => setNotice({ type: "error", message: loadError(err, "Could not redeem a free wash.") }))
            }
          >
            Redeem one free wash
          </button>
        </section>
      ) : null}
      {day && day.status !== "cancelled" && day.status !== "completed" ? (
        <section className="card stack-form">
          <h2>Cancel</h2>
          <p className="muted">Cancels the day, releases the block, and refunds every booking in full.</p>
          <label className="field">
            <span>Reason</span>
            <input value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} />
          </label>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy !== null || !cancelReason.trim()}
            onClick={() => void run("cancel", () => cancelValetDay(day.id, cancelReason.trim()), "Valet day cancelled.")}
          >
            {busy === "cancel" ? "Cancelling…" : "Cancel valet day"}
          </button>
        </section>
      ) : null}
    </AppShell>
  );
}
