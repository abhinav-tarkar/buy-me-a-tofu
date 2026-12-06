export type UserRole = "supporter" | "creator" | "admin";
export type ContributionStatus = "pending" | "successful" | "failed" | "refunded";
export type PaymentMode = "razorpay" | "upi_direct";
export type Accent = "amber" | "green" | "rose" | "blue" | "violet";

export interface ProfileLink {
  label: string;
  url: string;
}

export interface Profile {
  id: string;
  username: string | null;
  display_name: string;
  bio: string;
  description: string;
  avatar_url: string | null;
  cover_url: string | null;
  links: ProfileLink[];
  suggested_amount_paise: number;
  preset_amounts_paise: number[];
  thank_you_message: string;
  accent: Accent;
  role: UserRole;
  is_suspended: boolean;
  suspended_reason?: string | null;
  payment_mode: PaymentMode | null;
  total_received_paise: number;
  supporter_count: number;
  created_at: string;
}

export interface Contribution {
  id: string;
  reference: string;
  creator_id: string;
  supporter_user_id: string | null;
  supporter_name: string;
  message: string;
  is_anonymous: boolean;
  amount_paise: number;
  currency: string;
  status: ContributionStatus;
  mode: PaymentMode;
  verification: "gateway" | "creator_confirmed" | null;
  provider_order_id: string | null;
  provider_payment_id: string | null;
  upi_utr: string | null;
  supporter_claimed_at: string | null;
  failure_reason: string | null;
  created_at: string;
  paid_at: string | null;
  refunded_at: string | null;
}

export const PUBLIC_PROFILE_COLUMNS =
  "id, username, display_name, bio, description, avatar_url, cover_url, links, suggested_amount_paise, preset_amounts_paise, thank_you_message, accent, role, is_suspended, payment_mode, total_received_paise, supporter_count, created_at";
