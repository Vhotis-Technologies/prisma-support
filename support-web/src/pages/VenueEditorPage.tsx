import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import LoadingLine from "../components/LoadingLine";
import StatusBanner from "../components/StatusBanner";
import { loadError, type LoadState, type Notice } from "../lib/load";
import { createVenue, deleteVenue, getVenueDetail, replaceVenueTerms, updateVenue } from "../store/api/venueApi";
import {
  VALET_V1_SERVICES,
  type ConcessionPeriod,
  type CommissionType,
  type VenueDetail,
  type VenueType,
  type VenueWriteBody,
} from "../types/venue";

const VENUE_TYPES: { value: VenueType; label: string }[] = [
  { value: "gym", label: "Gym" },
  { value: "office", label: "Office" },
  { value: "hotel", label: "Hotel" },
  { value: "mall", label: "Mall" },
  { value: "park", label: "Park" },
  { value: "residential", label: "Residential" },
  { value: "other", label: "Other" },
];

function emptyBody(): VenueWriteBody {
  return {
    name: "",
    venue_type: "gym",
    address: "",
    latitude: "",
    longitude: "",
    bay_instructions: "",
    code: "",
    slug: "",
    status: "active",
    internal_contact_name: "",
    internal_contact_phone: "",
    internal_contact_email: "",
    internal_notes: "",
    discount_percent: "15",
    allowed_service_types: ["Prisma Exterior Shine"],
    commission_type: "none",
    commission_percent: "",
    free_wash_every_n: "",
    concession_fee_amount: "",
    concession_fee_period: "none",
    combined_cost_cap_percent: "20",
    cap_override_reason: "",
  };
}

function bodyFromVenue(venue: VenueDetail): VenueWriteBody {
  const terms = venue.activeTerms;
  return {
    name: venue.name,
    venue_type: venue.venueType,
    address: venue.address,
    latitude: venue.latitude,
    longitude: venue.longitude,
    bay_instructions: venue.bayInstructions,
    code: venue.code,
    slug: venue.slug,
    status: venue.status,
    internal_contact_name: venue.internalContactName,
    internal_contact_phone: venue.internalContactPhone,
    internal_contact_email: venue.internalContactEmail,
    internal_notes: venue.internalNotes,
    discount_percent: terms?.discountPercent ?? "15.00",
    allowed_service_types: terms?.allowedServiceTypes?.length
      ? terms.allowedServiceTypes
      : ["Prisma Exterior Shine"],
    commission_type: terms?.commissionType ?? "none",
    commission_percent: terms?.commissionPercent ?? "",
    free_wash_every_n: terms?.freeWashEveryN == null ? "" : String(terms.freeWashEveryN),
    concession_fee_amount: terms?.concessionFeePeriod === "none" ? "" : (terms?.concessionFeeAmount ?? ""),
    concession_fee_period: terms?.concessionFeePeriod ?? "none",
    combined_cost_cap_percent: terms?.combinedCostCapPercent ?? "20.00",
    cap_override_reason: "",
  };
}

function slugFromName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

type Cache = { id: string; state: LoadState<VenueDetail | null> };

export default function VenueEditorPage() {
  const { venueId = "new" } = useParams();
  const isNew = venueId === "new";
  const navigate = useNavigate();
  const [cache, setCache] = useState<Cache>({ id: venueId, state: { status: "loading" } });
  const [form, setForm] = useState<VenueWriteBody>(emptyBody);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [saving, setSaving] = useState<"profile" | "terms" | "create" | "delete" | null>(null);

  useEffect(() => {
    if (isNew) {
      setCache({ id: venueId, state: { status: "ok", data: null } });
      setForm(emptyBody());
      return;
    }
    let cancelled = false;
    void getVenueDetail(venueId)
      .then((venue) => {
        if (cancelled) return;
        setCache({ id: venueId, state: { status: "ok", data: venue } });
        setForm(bodyFromVenue(venue));
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setCache({
            id: venueId,
            state: { status: "error", message: loadError(err, "Could not load this venue.") },
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isNew, venueId]);

  const ready = cache.id === venueId ? cache.state : { status: "loading" as const };
  const venue = ready.status === "ok" ? ready.data : null;
  const services = venue?.serviceChoices?.length ? venue.serviceChoices : [...VALET_V1_SERVICES];

  function setField<K extends keyof VenueWriteBody>(key: K, value: VenueWriteBody[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function toggleService(name: string) {
    setForm((current) => {
      const has = current.allowed_service_types.includes(name);
      const next = has
        ? current.allowed_service_types.filter((item) => item !== name)
        : [...current.allowed_service_types, name];
      return { ...current, allowed_service_types: next };
    });
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    setSaving("create");
    try {
      const created = await createVenue(form);
      navigate(`/venues/${created.id}`, { replace: true });
    } catch (err: unknown) {
      setNotice({ type: "error", message: loadError(err, "Could not create the venue.") });
    } finally {
      setSaving(null);
    }
  }

  async function onSaveProfile(event: FormEvent) {
    event.preventDefault();
    if (isNew) return;
    setNotice(null);
    setSaving("profile");
    try {
      await updateVenue(venueId, form);
      const fresh = await getVenueDetail(venueId);
      setCache({ id: venueId, state: { status: "ok", data: fresh } });
      setForm(bodyFromVenue(fresh));
      setNotice({ type: "ok", message: "Venue saved. Terms were left unchanged." });
    } catch (err: unknown) {
      setNotice({ type: "error", message: loadError(err, "Could not save the venue.") });
    } finally {
      setSaving(null);
    }
  }

  async function onReplaceTerms(event: FormEvent) {
    event.preventDefault();
    if (isNew) return;
    setNotice(null);
    setSaving("terms");
    try {
      await replaceVenueTerms(venueId, form);
      const fresh = await getVenueDetail(venueId);
      setCache({ id: venueId, state: { status: "ok", data: fresh } });
      setForm(bodyFromVenue(fresh));
      setNotice({ type: "ok", message: "New terms saved. Earlier bookings keep their previous snapshot." });
    } catch (err: unknown) {
      setNotice({ type: "error", message: loadError(err, "Could not save terms.") });
    } finally {
      setSaving(null);
    }
  }

  async function onDelete() {
    if (isNew) return;
    if (!window.confirm("Delete this venue and its terms history?")) return;
    setSaving("delete");
    setNotice(null);
    try {
      await deleteVenue(venueId);
      navigate("/venues", { replace: true });
    } catch (err: unknown) {
      setNotice({ type: "error", message: loadError(err, "Could not delete the venue.") });
      setSaving(null);
    }
  }

  const profileFields = (
    <>
      <div className="field-grid">
        <label className="field">
          <span>Name</span>
          <input
            value={form.name}
            onChange={(event) => setField("name", event.target.value)}
            onBlur={() => {
              if (!form.slug.trim()) setField("slug", slugFromName(form.name));
            }}
            required
          />
        </label>
        <label className="field">
          <span>Type</span>
          <select
            value={form.venue_type}
            onChange={(event) => setField("venue_type", event.target.value as VenueType)}
          >
            {VENUE_TYPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span>Address</span>
        <input
          value={form.address}
          onChange={(event) => setField("address", event.target.value)}
          required
        />
        <span className="field-hint">Coordinates come from Google Places and are required.</span>
      </label>
      <div className="field-grid">
        <label className="field">
          <span>Latitude</span>
          <input
            inputMode="decimal"
            value={form.latitude}
            onChange={(event) => setField("latitude", event.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>Longitude</span>
          <input
            inputMode="decimal"
            value={form.longitude}
            onChange={(event) => setField("longitude", event.target.value)}
            required
          />
        </label>
      </div>
      <label className="field">
        <span>Bay instructions</span>
        <textarea
          rows={3}
          value={form.bay_instructions}
          onChange={(event) => setField("bay_instructions", event.target.value)}
        />
        <span className="field-hint">Shown to the customer on the confirmation.</span>
      </label>
      <div className="field-grid">
        <label className="field">
          <span>Code</span>
          <input
            value={form.code}
            onChange={(event) => setField("code", event.target.value.toUpperCase())}
            required
          />
        </label>
        <label className="field">
          <span>Link slug</span>
          <input
            value={form.slug}
            onChange={(event) => setField("slug", event.target.value)}
            required
          />
          <span className="field-hint">prismavalet.com/v/{form.slug || "slug"}</span>
        </label>
      </div>
      <label className="field">
        <span>Status</span>
        <select
          value={form.status}
          onChange={(event) => setField("status", event.target.value as VenueWriteBody["status"])}
        >
          <option value="active">Active</option>
          <option value="paused">Paused</option>
        </select>
        <span className="field-hint">Paused codes cannot be used for new bookings. Existing days keep running.</span>
      </label>
      <div className="field-grid">
        <label className="field">
          <span>Internal contact</span>
          <input
            value={form.internal_contact_name}
            onChange={(event) => setField("internal_contact_name", event.target.value)}
          />
        </label>
        <label className="field">
          <span>Contact phone</span>
          <input
            value={form.internal_contact_phone}
            onChange={(event) => setField("internal_contact_phone", event.target.value)}
          />
        </label>
      </div>
      <label className="field">
        <span>Contact email</span>
        <input
          type="email"
          value={form.internal_contact_email}
          onChange={(event) => setField("internal_contact_email", event.target.value)}
        />
      </label>
      <label className="field">
        <span>Internal notes</span>
        <textarea
          rows={4}
          value={form.internal_notes}
          onChange={(event) => setField("internal_notes", event.target.value)}
        />
      </label>
    </>
  );

  const termsFields = (
    <>
      <p className="field-hint">
        Concession fee and the cost cap are internal. Customers only see the discount and the allowed services.
      </p>
      <div className="field-grid">
        <label className="field">
          <span>Discount percent</span>
          <input
            inputMode="decimal"
            value={form.discount_percent}
            onChange={(event) => setField("discount_percent", event.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>Combined cost cap percent</span>
          <input
            inputMode="decimal"
            value={form.combined_cost_cap_percent}
            onChange={(event) => setField("combined_cost_cap_percent", event.target.value)}
            required
          />
        </label>
      </div>
      <fieldset>
        <legend className="field-label">Allowed services</legend>
        {services.map((name) => (
          <label key={name} className="pref-row">
            <input
              type="checkbox"
              checked={form.allowed_service_types.includes(name)}
              onChange={() => toggleService(name)}
            />
            <span>{name}</span>
          </label>
        ))}
      </fieldset>
      <label className="field">
        <span>Commission</span>
        <select
          value={form.commission_type}
          onChange={(event) => setField("commission_type", event.target.value as CommissionType)}
        >
          <option value="none">None</option>
          <option value="percent">Percent of the amount paid</option>
          <option value="free_wash_every_n">Free wash every N completed bookings</option>
        </select>
      </label>
      {form.commission_type === "percent" ? (
        <label className="field">
          <span>Commission percent</span>
          <input
            inputMode="decimal"
            value={form.commission_percent}
            onChange={(event) => setField("commission_percent", event.target.value)}
          />
          <span className="field-hint">Added to the discount when checking the cap.</span>
        </label>
      ) : null}
      {form.commission_type === "free_wash_every_n" ? (
        <label className="field">
          <span>Free wash every</span>
          <input
            inputMode="numeric"
            value={form.free_wash_every_n}
            onChange={(event) => setField("free_wash_every_n", event.target.value)}
          />
        </label>
      ) : null}
      <div className="field-grid">
        <label className="field">
          <span>Concession fee period</span>
          <select
            value={form.concession_fee_period}
            onChange={(event) => setField("concession_fee_period", event.target.value as ConcessionPeriod)}
          >
            <option value="none">None</option>
            <option value="per_day">Per valet day</option>
            <option value="per_month">Per month</option>
          </select>
        </label>
        {form.concession_fee_period !== "none" ? (
          <label className="field">
            <span>Concession fee amount</span>
            <input
              inputMode="decimal"
              value={form.concession_fee_amount}
              onChange={(event) => setField("concession_fee_amount", event.target.value)}
            />
          </label>
        ) : null}
      </div>
      <label className="field">
        <span>Cap override reason</span>
        <textarea
          rows={2}
          value={form.cap_override_reason}
          onChange={(event) => setField("cap_override_reason", event.target.value)}
        />
        <span className="field-hint">
          Required only when discount plus percent commission is above the cap. Your Support login is stored with the reason.
        </span>
      </label>
    </>
  );

  return (
    <AppShell>
      <section className="welcome">
        <p className="kicker">
          <Link to="/venues">Venues</Link>
        </p>
        <h1 className="page-title">{isNew ? "New venue" : venue?.name || "Venue"}</h1>
      </section>
      <StatusBanner notice={notice} onDismiss={() => setNotice(null)} />
      {ready.status === "loading" ? <LoadingLine>Loading venue…</LoadingLine> : null}
      {ready.status === "error" ? <StatusBanner notice={{ type: "error", message: ready.message }} /> : null}
      {ready.status === "ok" && isNew ? (
        <form className="card stack-form" onSubmit={onCreate}>
          {profileFields}
          <h2>Terms</h2>
          {termsFields}
          <button type="submit" className="btn btn-primary" disabled={saving !== null}>
            {saving === "create" ? "Creating…" : "Create venue"}
          </button>
        </form>
      ) : null}
      {ready.status === "ok" && !isNew && venue ? (
        <>
          <form className="card stack-form" onSubmit={onSaveProfile}>
            <h2>Venue</h2>
            {profileFields}
            <div className="chip-row">
              <button type="submit" className="btn btn-primary" disabled={saving !== null}>
                {saving === "profile" ? "Saving…" : "Save venue"}
              </button>
              <button type="button" className="btn btn-ghost" disabled={saving !== null} onClick={onDelete}>
                {saving === "delete" ? "Deleting…" : "Delete"}
              </button>
            </div>
          </form>
          <form className="card stack-form" onSubmit={onReplaceTerms}>
            <h2>Terms</h2>
            <p className="muted">
              Saving terms adds a new row. The current row stays on file for bookings already priced.
            </p>
            {venue.activeTerms?.capOverrideBy ? (
              <p className="muted">
                Current cap override by {venue.activeTerms.capOverrideBy}
                {venue.activeTerms.capOverrideReason ? `: ${venue.activeTerms.capOverrideReason}` : ""}
              </p>
            ) : null}
            {termsFields}
            <button type="submit" className="btn btn-primary" disabled={saving !== null}>
              {saving === "terms" ? "Saving…" : "Save new terms"}
            </button>
          </form>
          <section className="card">
            <h2>Terms history</h2>
            {venue.termsHistory.length === 0 ? (
              <p className="muted">No terms yet.</p>
            ) : (
              <ul className="booking-list">
                {venue.termsHistory.map((row) => (
                  <li key={row.id} className="booking-item">
                    <div className="booking-item-top">
                      <strong>{row.isActive ? "Active" : "Superseded"}</strong>
                      <span className="muted">{row.discountPercent}% off</span>
                    </div>
                    <p className="muted">
                      {row.allowedServiceTypes.join(", ") || "No services"} · commission {row.commissionType}
                      {row.effectiveFrom ? ` · from ${new Date(row.effectiveFrom).toLocaleString()}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </AppShell>
  );
}
