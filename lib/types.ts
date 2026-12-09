/** Shapes returned by the Laravel API (`/api/v1`). */

export type Category = {
  id: number;
  name: string;
  slug: string;
  /** Sanitised rich text (HTML). */
  description: string | null;
  /** Plain-text version of the description, for meta tags and previews. */
  description_text?: string | null;
  icon: string;
  image_url: string | null;
  available_count?: number;
};

export type PublicProfile = {
  id: number;
  slug: string;
  name: string;
  avatar_url: string | null;
  bio: string | null;
  location: string | null;
  member_since: string | null;
  is_demo: boolean;
  trust: {
    email_verified: boolean;
    phone_verified: boolean;
    items_shared?: number;
    active_listings?: number;
  };
};

export type ListingCondition = "brand_new" | "like_new" | "good" | "fair" | "needs_repair";
export type HandoverMethod = "hub_dropoff" | "dispatch_pickup";
export type FulfillmentStage = "awaiting_handover" | "at_hub" | "ready_for_pickup" | "out_for_delivery" | "delivered";
export type ListingStatus = "available" | "reserved" | "given_away" | "paused" | "removed";
export type RequestStatus = "pending" | "accepted" | "declined" | "cancelled" | "completed";

export type Listing = {
  id: number;
  slug: string;
  title: string;
  /** Sanitised rich text (HTML) from the listing editor. */
  description: string;
  /** Plain-text version of the description, for previews and meta tags. */
  description_text: string;
  details: {
    brand: string | null;
    model: string | null;
    quantity: number;
    colour: string | null;
    dimensions: string | null;
    package_size?: PackageSize | null;
    package_size_label?: string | null;
    item_age: string | null;
    included_items: string | null;
    known_defects: string | null;
  };
  state: { id: number; name?: string | null } | null;
  /** The giver's Local Government Area (area level only — never an address). */
  lga: { id: number; name?: string | null } | null;
  /** Approximate km between area centres, present when the visitor shared an area ("near me"). */
  distance_km?: number;
  handover_method: HandoverMethod | null;
  /** Private: only the giver and Gratis Castle staff receive this. */
  handover?: {
    method: HandoverMethod | null;
    method_label: string | null;
    pickup_address: string | null;
    pickup_phone: string | null;
    pickup_times: string | null;
    courier_city_code?: string | null;
    courier_town_id?: number | null;
    courier_town_name?: string | null;
  };
  /** Owner only: true once claimed — the item can no longer be withdrawn. */
  is_locked?: boolean;
  /** Always true — Gratis Castle items are never sold. */
  is_free: true;
  condition: ListingCondition;
  condition_label: string;
  location: string;
  city: string | null;
  status: ListingStatus;
  status_label: string;
  moderation_status?: "pending" | "approved" | "rejected";
  is_demo: boolean;
  is_requestable: boolean;
  request_count: number;
  pending_request_count?: number;
  is_saved: boolean;
  is_owner: boolean;
  pickup: { available: boolean; area: string | null; times: string | null; instructions: string | null };
  delivery: { available: boolean; notes: string | null };
  fulfillment_notes: string | null;
  category?: Category | null;
  images?: { id: number; url: string }[];
  giver?: PublicProfile;
  viewer_request?: { id: number; status: RequestStatus; conversation_id: number | null; created_at: string };
  created_at: string;
  given_away_at: string | null;
};

export type PickupLocation = {
  id: number;
  state_id: number;
  name: string;
  area: string;
  address: string;
  landmark: string | null;
  opening_hours: string | null;
  phone: string | null;
  notes: string | null;
  latitude: number | null;
  longitude: number | null;
  is_active: boolean;
  sort_order: number;
  /** The courier (Redspeed) area this hub ships from. */
  redspeed_city_code?: string | null;
  redspeed_town_id?: number | null;
  redspeed_town_name?: string | null;
  requests_count?: number;
  state?: StateSummary;
};

export type StateSummary = { id: number; name: string; slug: string };

/** A Nigerian state with its pickup hubs. Pickup is offered only when `pickup_available`. */
export type NgState = StateSummary & {
  code: string;
  pickup_enabled: boolean;
  pickup_available: boolean;
  pickup_locations: PickupLocation[];
};

/** How big an item is once packed — the courier prices delivery by weight. */
export type PackageSize = "small" | "medium" | "large" | "xlarge";

/** A courier delivery area (a Redspeed town) inside a state. */
export type DeliveryArea = { id: number; name: string; city_code: string; city_name: string };

export type DeliveryQuote = {
  fee: number;
  vat: number;
  total: number;
  currency: "NGN";
  area: string;
  package_size: PackageSize;
  package_size_label: string;
  ships_from: string;
  courier: string;
};

export type DeliveryPaymentStatus = "unpaid" | "claimed" | "paid";

/** Ways to pay a delivery fee: ALATPay (Wema Bank, confirmed automatically) or a bank transfer staff confirm. */
export type PaymentGatewayKey = "alatpay" | "bank_transfer";

/** What the ALATPay popup needs for one payment attempt (from POST requests/{id}/delivery-payment/alatpay). */
export type AlatpayCheckout = {
  reference: string;
  amount: number;
  currency: "NGN";
  business_id: string;
  public_key: string;
  script_url: string;
  customer: { email: string; phone: string; first_name: string; last_name: string };
  metadata: Record<string, string>;
};

export type ShipmentEvent = { label: string; location: string | null; at: string | null };

/** Courier delivery details of an order — receiver and staff only. */
export type OrderDelivery = {
  courier: string;
  area: string | null;
  ships_from: "hub" | "giver" | null;
  package_size: PackageSize | null;
  package_size_label: string | null;
  quote: { fee: number; vat: number; total: number; quoted_at: string | null } | null;
  payment: {
    status: DeliveryPaymentStatus;
    label: string;
    reference: string;
    payer: string | null;
    claimed_at: string | null;
    confirmed_at: string | null;
    note: string | null;
    /** Which way the fee was paid, once paid. */
    gateway: PaymentGatewayKey | null;
    gateway_label: string | null;
    /** How the receiver can pay right now, the default first. Empty when nothing is due. */
    methods?: Array<{ key: PaymentGatewayKey; label: string }>;
    bank: { bank_name: string; account_name: string; account_number: string; instructions: string; ready: boolean } | null;
  };
  shipment: { waybill: string | null; booked_at: string | null; status: string | null; events: ShipmentEvent[]; synced_at: string | null; delivered_at: string | null } | null;
  can_mark_paid: boolean;
  can_pay_online?: boolean;
  can_refresh_tracking: boolean;
};

export type TimelineStep = { key: string; label: string; done: boolean; current: boolean };

/**
 * What an order costs the receiver. The item and hub pickup are always ₦0. Delivery is
 * paid by the receiver: `delivery` is null until Gratis Castle quotes it on the order.
 * Givers only ever see `item` and `currency`.
 */
export type OrderCharges = {
  item: 0;
  currency: "NGN";
  delivery?: number | null;
  total?: number | null;
  delivery_paid_by?: "receiver" | null;
  delivery_fee_status?: "free" | "pending_quote" | "quoted";
  delivery_fee_quoted_at?: string | null;
  delivery_fee_note?: string | null;
};

/** An order (claim). The item is always ₦0; hub pickup is free; delivery is paid by the receiver. */
export type ItemRequest = {
  id: number;
  order_number: string;
  status: RequestStatus;
  fulfillment_method: "pickup" | "delivery";
  fulfillment_stage: FulfillmentStage | null;
  fulfillment_stage_label: string | null;
  stage_updated_at: string | null;
  stage_note: string | null;
  timeline: TimelineStep[];
  introduction: string | null;
  preferred_arrangement: string | null;
  totals: OrderCharges;
  /** Courier quote, payment and tracking — receiver and staff only, delivery orders only. */
  delivery?: OrderDelivery;
  state?: StateSummary | null;
  pickup_location?: PickupLocation | null;
  /** Only present for the receiver and Gratis Castle staff — never the giver. */
  recipient?: {
    name: string | null;
    email: string | null;
    phone: string | null;
    alt_phone: string | null;
    delivery_address: string | null;
    delivery_city: string | null;
    delivery_area?: string | null;
    delivery_landmark: string | null;
    delivery_notes: string | null;
  };
  listing?: Listing;
  requester?: PublicProfile;
  conversation_id?: number | null;
  created_at: string;
  claimed_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  received_at?: string | null;
  can_cancel?: boolean;
  can_confirm_receipt?: boolean;
  can_review?: boolean;
  review?: Review | null;
};

/** A receiver's feedback on a completed handoff, shown on the homepage. */
export type Review = {
  id: number;
  rating: number;
  comment: string | null;
  reviewer: PublicProfile;
  item_title: string | null;
  created_at: string | null;
};

export type Account = {
  id: number;
  slug: string;
  name: string;
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  email: string;
  email_verified: boolean;
  phone: string | null;
  phone_verified: boolean;
  avatar_url: string | null;
  bio: string | null;
  location: string | null;
  state: StateSummary | null;
  lga: { id: number; name: string | null } | null;
  role: "member" | "moderator" | "admin";
  is_moderator: boolean;
  is_admin: boolean;
  is_suspended: boolean;
  contact_preference: "in_app" | "email" | "phone";
  notification_preferences: Record<string, boolean>;
  member_since: string | null;
  safety_acknowledged: boolean;
  claims: { this_month: number; monthly_limit: number };
};

export type Session = {
  user: Account;
  unreadNotifications: number;
  unreadConversations: number;
};

export type Paginated<T> = {
  data: T[];
  meta: { current_page: number; last_page: number; per_page: number; total: number };
  links: { next: string | null; prev: string | null };
};

export type CommunityStats = {
  items_shared: number;
  items_rehomed: number;
  members: number;
  communities: number;
};

export type LocationOption = { label: string; value: string; count: number };

export type Announcement = { id: number; title: string; body: string; body_text?: string; published_at: string | null };

/** Public site information managed in Admin › Settings. */
export type SiteInfo = {
  contact_email: string;
  contact_phone: string;
  whatsapp_number: string;
  office_address: string;
  support_hours: string;
  footer_about: string;
  social_facebook: string;
  social_instagram: string;
  social_x: string;
  social_linkedin: string;
  social_tiktok: string;
  social_youtube: string;
};
