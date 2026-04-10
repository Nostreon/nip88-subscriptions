/**
 * NIP-88 Subscription Lifecycle Management
 *
 * Handles the full subscription lifecycle:
 * - Creating subscriptions after payment confirmation
 * - Checking subscription validity via expires_at
 * - Cancellation (access continues until expiry)
 * - Expiry detection and cleanup
 */

export interface Subscription {
  id: string;
  subscriber_pubkey: string;
  tier_id: string;
  status: "active" | "cancelled" | "expired";
  started_at: string;
  expires_at: string;
  invoice_id?: string;
}

export interface SubscriptionStore {
  create(sub: Omit<Subscription, "id">): Promise<Subscription>;
  findBySubscriber(pubkey: string): Promise<Subscription[]>;
  findActive(pubkey: string, tierId: string): Promise<Subscription | null>;
  updateStatus(id: string, status: Subscription["status"]): Promise<void>;
  findExpiring(withinMs: number): Promise<Subscription[]>;
  findExpired(): Promise<Subscription[]>;
}

/**
 * Create a subscription after payment is confirmed.
 * Duration is derived from the cadence (30 days for monthly, 365 for yearly).
 */
export function createSubscription(
  subscriberPubkey: string,
  tierId: string,
  cadence: "monthly" | "yearly",
  invoiceId?: string
): Omit<Subscription, "id"> {
  const now = new Date();
  const expiresAt = new Date(now);

  if (cadence === "yearly") {
    expiresAt.setDate(expiresAt.getDate() + 365);
  } else {
    expiresAt.setDate(expiresAt.getDate() + 30);
  }

  return {
    subscriber_pubkey: subscriberPubkey,
    tier_id: tierId,
    status: "active",
    started_at: now.toISOString(),
    expires_at: expiresAt.toISOString(),
    invoice_id: invoiceId,
  };
}

/**
 * Check if a subscription is currently valid.
 * A cancelled subscription remains valid until its expiry date.
 */
export function isSubscriptionValid(sub: Subscription): boolean {
  if (sub.status === "expired") return false;
  return new Date(sub.expires_at) > new Date();
}

/**
 * Cancel a subscription. Access continues until expires_at.
 * This is a soft cancel — no refund, no immediate access revocation.
 */
export function cancelSubscription(sub: Subscription): Subscription {
  return { ...sub, status: "cancelled" };
}

/**
 * Find subscriptions expiring within a time window.
 * Used for sending renewal reminders (e.g., 7 days and 1 day before expiry).
 */
export function isExpiringWithin(sub: Subscription, withinMs: number): boolean {
  if (sub.status === "expired") return false;
  const expiresAt = new Date(sub.expires_at).getTime();
  const now = Date.now();
  return expiresAt > now && expiresAt - now <= withinMs;
}

/**
 * Mark expired subscriptions.
 * Run periodically (e.g., via cron) to clean up.
 */
export function isExpired(sub: Subscription): boolean {
  return new Date(sub.expires_at) <= new Date();
}
