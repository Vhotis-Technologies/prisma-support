import { SUPPORT_API } from "../../lib/routes";
import type { ValetDay, ValetDayWrite } from "../../types/valetDay";
import { getData, patchData, postData } from "./client";

function mapDay(row: Record<string, unknown>): ValetDay {
  return {
    id: String(row.id),
    venueId: String(row.venueId ?? ""),
    venueName: String(row.venueName ?? ""),
    venueStatus: String(row.venueStatus ?? ""),
    date: String(row.date ?? ""),
    startTime: String(row.startTime ?? ""),
    endTime: String(row.endTime ?? ""),
    serviceTypes: Array.isArray(row.serviceTypes) ? row.serviceTypes.map(String) : [],
    detailerId: String(row.detailerId ?? ""),
    status: (row.status as ValetDay["status"]) ?? "draft",
    bookingCutoffHours: Number(row.bookingCutoffHours ?? 48),
    minBookings: Number(row.minBookings ?? 4),
    forceRun: Boolean(row.forceRun),
    concessionFeeOverride: row.concessionFeeOverride == null ? null : String(row.concessionFeeOverride),
    cancelReason: String(row.cancelReason ?? ""),
    internalNotes: String(row.internalNotes ?? ""),
    createdBy: String(row.createdBy ?? ""),
    slotMinutes: Number(row.slotMinutes ?? 60),
    driveMinutes: Number(row.driveMinutes ?? 30),
    capacity: Number(row.capacity ?? 0),
    slotsRemaining: Number(row.slotsRemaining ?? 0),
    bookingCount: Number(row.bookingCount ?? 0),
    slots: Array.isArray(row.slots) ? row.slots.map(String) : [],
    conflict: Boolean(row.conflict),
    metrics: mapMetrics(row.metrics),
    bookings: Array.isArray(row.bookings) ? row.bookings.map(mapBooking) : [],
    earnings: Array.isArray(row.earnings) ? row.earnings.map(mapEarning) : [],
  };
}

function mapMetrics(raw: unknown): ValetDay["metrics"] {
  const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const counts = row.statusCounts && typeof row.statusCounts === "object" ? (row.statusCounts as Record<string, unknown>) : {};
  return {
    statusCounts: Object.fromEntries(Object.entries(counts).map(([key, value]) => [key, Number(value ?? 0)])),
    revenue: String(row.revenue ?? "0.00"),
    revenueExVat: String(row.revenueExVat ?? "0.00"),
    discounts: String(row.discounts ?? "0.00"),
    commission: String(row.commission ?? "0.00"),
    concession: String(row.concession ?? "0.00"),
    freeWash: String(row.freeWash ?? "0.00"),
    contribution: String(row.contribution ?? "0.00"),
  };
}

function mapBooking(raw: Record<string, unknown>): ValetDay["bookings"][number] {
  return {
    reference: String(raw.reference ?? ""),
    status: String(raw.status ?? ""),
    start: String(raw.start ?? ""),
    service: String(raw.service ?? ""),
    total: String(raw.total ?? "0.00"),
    discount: String(raw.discount ?? "0.00"),
  };
}

function mapEarning(raw: Record<string, unknown>): ValetDay["earnings"][number] {
  return {
    id: String(raw.id ?? ""),
    kind: String(raw.kind ?? ""),
    amount: String(raw.amount ?? "0.00"),
    bookingReference: String(raw.bookingReference ?? ""),
    voidedAt: String(raw.voidedAt ?? ""),
    paidAt: String(raw.paidAt ?? ""),
    paidBy: String(raw.paidBy ?? ""),
    redeemedCode: String(raw.redeemedCode ?? ""),
  };
}

function payload(body: ValetDayWrite, valetDayId?: string): Record<string, unknown> {
  const data: Record<string, unknown> = { ...body };
  if (!body.concession_fee_override) delete data.concession_fee_override;
  if (valetDayId) data.valet_day_id = valetDayId;
  return data;
}

export async function getValetDays(): Promise<ValetDay[]> {
  const response = await getData<{ data?: { valetDays?: Record<string, unknown>[] } }>(SUPPORT_API.valetDaysList);
  return (response.data?.valetDays ?? []).map(mapDay);
}

export async function getValetDay(id: string): Promise<ValetDay> {
  const response = await getData<{ data?: { valetDay?: Record<string, unknown> } }>(SUPPORT_API.valetDayDetail, {
    params: { valet_day_id: id },
  });
  if (!response.data?.valetDay) throw new Error("Missing valet day in response");
  return mapDay(response.data.valetDay);
}

export async function createValetDay(body: ValetDayWrite): Promise<ValetDay> {
  const response = await postData<{ data?: { valetDay?: Record<string, unknown> } }>(
    SUPPORT_API.createValetDay,
    payload(body),
  );
  if (!response.data?.valetDay) throw new Error("Missing valet day in response");
  return mapDay(response.data.valetDay);
}

export async function updateValetDay(id: string, body: ValetDayWrite): Promise<ValetDay> {
  const response = await patchData<{ data?: { valetDay?: Record<string, unknown> } }>(
    SUPPORT_API.updateValetDay,
    payload(body, id),
  );
  if (!response.data?.valetDay) throw new Error("Missing valet day in response");
  return mapDay(response.data.valetDay);
}

export async function openValetDay(id: string): Promise<ValetDay> {
  const response = await patchData<{ data?: { valetDay?: Record<string, unknown> } }>(SUPPORT_API.openValetDay, {
    valet_day_id: id,
  });
  if (!response.data?.valetDay) throw new Error("Missing valet day in response");
  return mapDay(response.data.valetDay);
}

export async function cancelValetDay(id: string, cancelReason: string): Promise<ValetDay> {
  const response = await patchData<{ data?: { valetDay?: Record<string, unknown> } }>(SUPPORT_API.cancelValetDay, {
    valet_day_id: id,
    cancel_reason: cancelReason,
  });
  if (!response.data?.valetDay) throw new Error("Missing valet day in response");
  return mapDay(response.data.valetDay);
}

export async function reassignValetDay(id: string, detailerId: string): Promise<ValetDay> {
  const response = await patchData<{ data?: { valetDay?: Record<string, unknown> } }>(SUPPORT_API.reassignValetDay, {
    valet_day_id: id,
    detailer_id: detailerId,
  });
  if (!response.data?.valetDay) throw new Error("Missing valet day in response");
  return mapDay(response.data.valetDay);
}

type LedgerRow = {
  date: string;
  bookings: number;
  completed: number;
  revenue: string;
  commission: string;
};

export async function downloadValetLedger(month: string, venueId: string) {
  const response = await getData<{ data?: { rows?: LedgerRow[] } }>(SUPPORT_API.valetEarnings, {
    params: { month, venue_id: venueId },
  });
  const rows = response.data?.rows ?? [];
  const header = ["date", "bookings", "completed", "revenue", "commission"] as const;
  const lines = [header.join(",")].concat(
    rows.map((row) => header.map((key) => `"${String(row[key] ?? "").replaceAll('"', '""')}"`).join(",")),
  );
  const blob = new Blob([lines.join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `venue-ledger-${month}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export async function redeemFreeWash(venueId: string): Promise<string> {
  const response = await postData<{ data?: { code?: string } }>(SUPPORT_API.redeemFreeWash, { venue_id: venueId });
  if (!response.data?.code) throw new Error("No voucher code was issued.");
  return response.data.code;
}

export async function markEarningPaid(earningId: string): Promise<ValetDay> {
  const response = await patchData<{ data?: { valetDay?: Record<string, unknown> } }>(SUPPORT_API.markEarningPaid, {
    earning_id: earningId,
  });
  if (!response.data?.valetDay) throw new Error("Missing valet day in response");
  return mapDay(response.data.valetDay);
}
