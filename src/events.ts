/**
 * NIP-88 Recurring Subscriptions — Event Builders
 *
 * Reference implementation for kind 37001 (tier), kind 7001 (subscribe),
 * kind 7002 (unsubscribe), and kind 7003 (payment receipt).
 *
 * Matches the production implementation running at nostreon.com.
 * See: https://github.com/nostr-protocol/nips/pull/866
 */

// ── Kind 37001: Subscription Tier (addressable via d tag) ──

export interface TierParams {
  /** Stable unique id for the tier (e.g., database UUID) used as the `d` tag */
  id: string;
  name: string;
  description?: string;
  image?: string;
  perks: string[];
  /** One or more amounts with currency and cadence */
  amounts: { amount: number; currency: string; cadence: string }[];
  /** Optional relay URL where exclusive content is hosted */
  relayUrl?: string;
  /** Optional payment verifier pubkey (hex) */
  paymentVerifierPubkey?: string;
}

export function buildTierEvent(params: TierParams) {
  const tags: string[][] = [
    ["d", params.id],
    ["title", params.name],
  ];

  if (params.image) {
    tags.push(["image", params.image]);
  }

  for (const perk of params.perks) {
    tags.push(["perk", perk]);
  }

  for (const a of params.amounts) {
    tags.push(["amount", String(a.amount), a.currency, a.cadence]);
  }

  if (params.relayUrl) {
    tags.push(["r", params.relayUrl]);
  }

  if (params.paymentVerifierPubkey) {
    tags.push(["p", params.paymentVerifierPubkey]);
  }

  return {
    kind: 37001,
    content: params.description || "",
    tags,
  };
}

// ── Kind 7001: Subscribe ──

export interface SubscribeParams {
  recipientPubkey: string;
  /** Reference to the tier event via NIP-33 addressable form: "37001:<creator>:<tier_id>" */
  tierAddress?: string;
  amount: number;
  currency: string;
  cadence: string;
  message?: string;
}

export function buildSubscribeEvent(params: SubscribeParams) {
  const tags: string[][] = [
    ["p", params.recipientPubkey],
    ["amount", String(params.amount), params.currency, params.cadence],
  ];

  if (params.tierAddress) {
    tags.push(["a", params.tierAddress]);
  }

  return {
    kind: 7001,
    content: params.message || "",
    tags,
  };
}

// ── Kind 7002: Unsubscribe ──

export interface UnsubscribeParams {
  /** The id of the original kind 7001 subscribe event */
  subscribeEventId: string;
  /** The creator pubkey (hex) who owns the tier */
  tierCreatorPubkey: string;
}

export function buildUnsubscribeEvent(params: UnsubscribeParams) {
  return {
    kind: 7002,
    content: "",
    tags: [
      ["e", params.subscribeEventId],
      ["p", params.tierCreatorPubkey],
      ["k", "7001"],
    ],
  };
}

// ── Kind 7003: Payment Receipt ──
//
// Published by the payment verifier after confirming payment.
// Includes `valid_until` (proposed in the PR #866 feedback) so any client
// can check subscription validity without scanning zap history.

export interface PaymentReceiptParams {
  subscriberPubkey: string;
  /** Creator pubkey (hex) who owns the tier */
  tierCreatorPubkey: string;
  /** Stable tier id (same as the `d` tag on the kind 37001 event) */
  tierId: string;
  amountCents: number;
  currency?: string;
  cadence: "monthly" | "yearly";
  /** Unix timestamp when this subscription expires */
  validUntil: number;
  invoiceId?: string;
}

export function buildPaymentReceiptEvent(params: PaymentReceiptParams) {
  const currency = params.currency || "USD";
  const tags: string[][] = [
    ["p", params.subscriberPubkey],
    ["P", params.tierCreatorPubkey],
    ["a", `37001:${params.tierCreatorPubkey}:${params.tierId}`],
    ["amount", String(params.amountCents), currency, params.cadence],
    ["valid_until", String(params.validUntil)],
  ];

  if (params.invoiceId) {
    tags.push(["invoice_id", params.invoiceId]);
  }

  return {
    kind: 7003,
    content: "",
    tags,
  };
}
