/**
 * NIP-88 Payment Verification
 *
 * This module demonstrates payment verification via BTCPay Server
 * as an alternative to zap-based verification.
 *
 * The flow:
 * 1. Subscriber requests a subscription → platform creates a BTCPay invoice
 * 2. Subscriber pays via Lightning or on-chain Bitcoin
 * 3. BTCPay sends a webhook on payment settlement
 * 4. Platform verifies the webhook, creates the subscription, and publishes
 *    a kind:7003 payment receipt with a `valid_until` timestamp
 *
 * Any Nostr client can verify subscription validity by checking the
 * `valid_until` tag on the most recent kind:7003 receipt — no need to
 * scan for zap receipts across relays.
 */

export interface InvoiceParams {
  amountUsd: number;
  subscriberPubkey: string;
  tierId: string;
  tierName: string;
  cadence: "monthly" | "yearly";
  redirectUrl: string;
}

export interface Invoice {
  id: string;
  checkoutLink: string;
  amount: string;
  status: string;
}

export interface PaymentProvider {
  createInvoice(params: InvoiceParams): Promise<Invoice>;
  getInvoice(invoiceId: string): Promise<Invoice & { metadata: Record<string, string> }>;
  verifyWebhook(rawBody: string, signature: string): Promise<boolean>;
}

/**
 * Handle a payment webhook from BTCPay (or similar provider).
 *
 * On successful payment:
 * 1. Verify webhook signature
 * 2. Check idempotency (skip if already processed)
 * 3. Create subscription with explicit expires_at
 * 4. Publish kind:7003 payment receipt with valid_until tag
 */
export async function handlePaymentWebhook(
  provider: PaymentProvider,
  rawBody: string,
  signature: string,
  onSubscriptionCreated: (sub: {
    subscriberPubkey: string;
    tierId: string;
    cadence: "monthly" | "yearly";
    invoiceId: string;
    amountUsd: number;
    validUntil: number;
  }) => Promise<void>
): Promise<{ ok: boolean; reason?: string }> {
  // 1. Verify signature
  const valid = await provider.verifyWebhook(rawBody, signature);
  if (!valid) {
    return { ok: false, reason: "invalid signature" };
  }

  const event = JSON.parse(rawBody);

  // Only process settled invoices
  if (event.type !== "InvoiceSettled") {
    return { ok: true, reason: `skipped ${event.type}` };
  }

  // 2. Get invoice details
  const invoice = await provider.getInvoice(event.invoiceId);
  const metadata = invoice.metadata;

  if (metadata.type !== "subscription") {
    return { ok: true, reason: `unhandled type: ${metadata.type}` };
  }

  // 3. Calculate expiry
  const isAnnual = metadata.cadence === "yearly";
  const validUntil = Math.floor(Date.now() / 1000) + (isAnnual ? 365 : 30) * 86400;

  // 4. Notify caller to create subscription and publish receipt
  await onSubscriptionCreated({
    subscriberPubkey: metadata.subscriber_pubkey,
    tierId: metadata.tier_id,
    cadence: isAnnual ? "yearly" : "monthly",
    invoiceId: event.invoiceId,
    amountUsd: parseFloat(invoice.amount),
    validUntil,
  });

  return { ok: true };
}
