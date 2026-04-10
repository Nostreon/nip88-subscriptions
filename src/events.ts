/**
 * NIP-88 Recurring Subscriptions — Event Builders
 *
 * Reference implementation for kind 37001 (tier), kind 7001 (subscribe),
 * kind 7002 (unsubscribe), and kind 7003 (payment receipt).
 */

// ── Kind 37001: Subscription Tier ──

export interface TierParams {
  name: string;
  description: string;
  image?: string;
  perks: string[];
  amounts: { amount: number; currency: string; cadence: string }[];
  relayUrl?: string;
  paymentVerifierPubkey?: string;
}

export function buildTierEvent(params: TierParams) {
  const tags: string[][] = [
    ["d", params.name.toLowerCase().replace(/\s+/g, "-")],
    ["title", params.name],
  ];

  if (params.image) {
    tags.push(["image", params.image]);
  }

  for (const perk of params.perks) {
    tags.push(["perk", perk]);
  }

  // Multiple amount tags support different cadences (e.g., monthly + yearly with discount)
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
    content: params.description,
    tags,
  };
}

// ── Kind 7001: Subscribe ──

export interface SubscribeParams {
  recipientPubkey: string;
  tierEventId?: string;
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

  if (params.tierEventId) {
    tags.push(["e", params.tierEventId]);
  }

  return {
    kind: 7001,
    content: params.message || "",
    tags,
  };
}

// ── Kind 7002: Unsubscribe ──

export function buildUnsubscribeEvent(subscribeEventId: string) {
  return {
    kind: 7002,
    content: "",
    tags: [["e", subscribeEventId]],
  };
}

// ── Kind 7003: Payment Receipt ──
//
// Published by the payment verifier after confirming payment.
// Includes `valid_until` so any client can check subscription validity
// without scanning zap history.

export interface PaymentReceiptParams {
  subscriberPubkey: string;
  subscribeEventId: string;
  amountPaid: number;
  currency: string;
  validUntil: number; // unix timestamp
  invoiceId?: string;
}

export function buildPaymentReceiptEvent(params: PaymentReceiptParams) {
  const tags: string[][] = [
    ["p", params.subscriberPubkey],
    ["e", params.subscribeEventId],
    ["amount", String(params.amountPaid), params.currency],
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
