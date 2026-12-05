export const VALET_V1_SERVICES = ["Prisma Exterior Shine", "Prisma Quick Sparkle"] as const;

export type VenueStatus = "active" | "paused";
export type VenueType = "gym" | "office" | "hotel" | "mall" | "park" | "residential" | "other";
export type CommissionType = "none" | "percent" | "free_wash_every_n";
export type ConcessionPeriod = "none" | "per_day" | "per_month";

export type VenueTypeOption = { value: VenueType; label: string };

export type VenueTerms = {
  id: string;
  effectiveFrom: string | null;
  supersededAt: string | null;
  isActive: boolean;
  discountPercent: string;
  allowedServiceTypes: string[];
  commissionType: CommissionType;
  commissionPercent: string | null;
  freeWashEveryN: number | null;
  concessionFeeAmount: string;
  concessionFeePeriod: ConcessionPeriod;
  combinedCostCapPercent: string;
  capOverrideBy: string | null;
  capOverrideReason: string | null;
  createdAt: string | null;
};

export type VenueSummary = {
  id: string;
  name: string;
  venueType: VenueType;
  address: string;
  latitude: string;
  longitude: string;
  bayInstructions: string;
  code: string;
  slug: string;
  status: VenueStatus;
  internalContactName: string;
  internalContactPhone: string;
  internalContactEmail: string;
  internalNotes: string;
  activeTerms: VenueTerms | null;
  createdAt: string;
  updatedAt: string;
};

export type VenueDetail = VenueSummary & {
  termsHistory: VenueTerms[];
  serviceChoices: string[];
};

export type VenueListPayload = {
  venues: VenueSummary[];
  serviceChoices: string[];
  venueTypes: VenueTypeOption[];
};

export type VenueWriteBody = {
  name: string;
  venue_type: VenueType;
  address: string;
  latitude: string;
  longitude: string;
  bay_instructions: string;
  code: string;
  slug: string;
  status: VenueStatus;
  internal_contact_name: string;
  internal_contact_phone: string;
  internal_contact_email: string;
  internal_notes: string;
  discount_percent: string;
  allowed_service_types: string[];
  commission_type: CommissionType;
  commission_percent: string;
  free_wash_every_n: string;
  concession_fee_amount: string;
  concession_fee_period: ConcessionPeriod;
  combined_cost_cap_percent: string;
  cap_override_reason: string;
};
