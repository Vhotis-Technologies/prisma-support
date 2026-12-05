import { SUPPORT_API } from "../../lib/routes";
import type { VenueDetail, VenueListPayload, VenueSummary, VenueTerms, VenueWriteBody } from "../../types/venue";
import { deleteData, getData, patchData, postData } from "./client";

function mapTerms(row: Record<string, unknown> | null | undefined): VenueTerms | null {
  if (!row) return null;
  return {
    id: String(row.id),
    effectiveFrom: (row.effectiveFrom as string | null) ?? null,
    supersededAt: (row.supersededAt as string | null) ?? null,
    isActive: Boolean(row.isActive),
    discountPercent: String(row.discountPercent ?? "0.00"),
    allowedServiceTypes: Array.isArray(row.allowedServiceTypes)
      ? row.allowedServiceTypes.map(String)
      : [],
    commissionType: (row.commissionType as VenueTerms["commissionType"]) ?? "none",
    commissionPercent: row.commissionPercent == null ? null : String(row.commissionPercent),
    freeWashEveryN: row.freeWashEveryN == null ? null : Number(row.freeWashEveryN),
    concessionFeeAmount: String(row.concessionFeeAmount ?? "0.00"),
    concessionFeePeriod: (row.concessionFeePeriod as VenueTerms["concessionFeePeriod"]) ?? "none",
    combinedCostCapPercent: String(row.combinedCostCapPercent ?? "20.00"),
    capOverrideBy: (row.capOverrideBy as string | null) ?? null,
    capOverrideReason: (row.capOverrideReason as string | null) ?? null,
    createdAt: (row.createdAt as string | null) ?? null,
  };
}

function mapVenue(row: Record<string, unknown>): VenueSummary {
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    venueType: row.venueType as VenueSummary["venueType"],
    address: String(row.address ?? ""),
    latitude: String(row.latitude ?? ""),
    longitude: String(row.longitude ?? ""),
    bayInstructions: String(row.bayInstructions ?? ""),
    code: String(row.code ?? ""),
    slug: String(row.slug ?? ""),
    status: (row.status as VenueSummary["status"]) ?? "active",
    internalContactName: String(row.internalContactName ?? ""),
    internalContactPhone: String(row.internalContactPhone ?? ""),
    internalContactEmail: String(row.internalContactEmail ?? ""),
    internalNotes: String(row.internalNotes ?? ""),
    activeTerms: mapTerms(row.activeTerms as Record<string, unknown> | null),
    createdAt: String(row.createdAt ?? ""),
    updatedAt: String(row.updatedAt ?? ""),
  };
}

export async function getVenuesList(): Promise<VenueListPayload> {
  const response = await getData<{ data?: Record<string, unknown> }>(SUPPORT_API.venuesList);
  const data = response.data ?? {};
  const venues = Array.isArray(data.venues) ? data.venues.map((row) => mapVenue(row as Record<string, unknown>)) : [];
  const serviceChoices = Array.isArray(data.serviceChoices) ? data.serviceChoices.map(String) : [];
  const venueTypes = Array.isArray(data.venueTypes)
    ? data.venueTypes.map((row) => {
        const item = row as Record<string, unknown>;
        return { value: String(item.value) as VenueListPayload["venueTypes"][number]["value"], label: String(item.label) };
      })
    : [];
  return { venues, serviceChoices, venueTypes };
}

export async function getVenueDetail(venueId: string): Promise<VenueDetail> {
  const response = await getData<{ data?: { venue?: Record<string, unknown> } }>(SUPPORT_API.venueDetail, {
    params: { venue_id: venueId },
  });
  const venue = response.data?.venue;
  if (!venue) throw new Error("Missing venue in response");
  const history = Array.isArray(venue.termsHistory)
    ? venue.termsHistory
        .map((row) => mapTerms(row as Record<string, unknown>))
        .filter((row): row is VenueTerms => row !== null)
    : [];
  return {
    ...mapVenue(venue),
    termsHistory: history,
    serviceChoices: Array.isArray(venue.serviceChoices) ? venue.serviceChoices.map(String) : [],
  };
}

function writePayload(body: VenueWriteBody, venueId?: string): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    ...body,
    code: body.code.trim().toUpperCase(),
    allowed_service_types: body.allowed_service_types,
  };
  if (venueId) payload.venue_id = venueId;
  if (!body.commission_percent) delete payload.commission_percent;
  if (!body.free_wash_every_n) delete payload.free_wash_every_n;
  if (!body.concession_fee_amount) delete payload.concession_fee_amount;
  return payload;
}

export async function createVenue(body: VenueWriteBody): Promise<VenueSummary> {
  const response = await postData<{ data?: { venue?: Record<string, unknown> } }>(
    SUPPORT_API.createVenue,
    writePayload(body),
  );
  const venue = response.data?.venue;
  if (!venue) throw new Error("Missing venue in response");
  return mapVenue(venue);
}

export async function updateVenue(venueId: string, body: VenueWriteBody): Promise<VenueSummary> {
  const response = await patchData<{ data?: { venue?: Record<string, unknown> } }>(
    SUPPORT_API.updateVenue,
    writePayload(body, venueId),
  );
  const venue = response.data?.venue;
  if (!venue) throw new Error("Missing venue in response");
  return mapVenue(venue);
}

export async function replaceVenueTerms(venueId: string, body: VenueWriteBody): Promise<VenueDetail> {
  const response = await patchData<{ data?: { venue?: Record<string, unknown> } }>(
    SUPPORT_API.replaceVenueTerms,
    writePayload(body, venueId),
  );
  const venue = response.data?.venue;
  if (!venue) throw new Error("Missing venue in response");
  const history = Array.isArray(venue.termsHistory)
    ? venue.termsHistory
        .map((row) => mapTerms(row as Record<string, unknown>))
        .filter((row): row is VenueTerms => row !== null)
    : [];
  return {
    ...mapVenue(venue),
    termsHistory: history,
    serviceChoices: [],
  };
}

export async function deleteVenue(venueId: string): Promise<void> {
  await deleteData(SUPPORT_API.deleteVenue, { params: { venue_id: venueId } });
}
