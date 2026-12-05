export type ValetDay = {
  id: string;
  venueId: string;
  venueName: string;
  venueStatus: string;
  date: string;
  startTime: string;
  endTime: string;
  serviceTypes: string[];
  detailerId: string;
  status: "draft" | "open" | "confirmed" | "cancelled" | "completed";
  bookingCutoffHours: number;
  minBookings: number;
  forceRun: boolean;
  concessionFeeOverride: string | null;
  cancelReason: string;
  internalNotes: string;
  createdBy: string;
  slotMinutes: number;
  driveMinutes: number;
  capacity: number;
  slotsRemaining: number;
  bookingCount: number;
  slots: string[];
  conflict: boolean;
  metrics: ValetDayMetrics;
  bookings: ValetDayBookingRow[];
  earnings: ValetDayEarning[];
};

export type ValetDayMetrics = {
  statusCounts: Record<string, number>;
  revenue: string;
  revenueExVat: string;
  discounts: string;
  commission: string;
  concession: string;
  freeWash: string;
  contribution: string;
};

export type ValetDayBookingRow = {
  reference: string;
  status: string;
  start: string;
  service: string;
  total: string;
  discount: string;
};

export type ValetDayEarning = {
  id: string;
  kind: string;
  amount: string;
  bookingReference: string;
  voidedAt: string;
  paidAt: string;
  paidBy: string;
  redeemedCode: string;
};

export type ValetDayWrite = {
  venue_id: string;
  date: string;
  start_time: string;
  end_time: string;
  service_types: string[];
  detailer_id: string;
  booking_cutoff_hours: number;
  min_bookings: number;
  force_run: boolean;
  concession_fee_override: string;
  internal_notes: string;
};
