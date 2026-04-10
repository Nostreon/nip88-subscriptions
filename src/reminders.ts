/**
 * NIP-88 Subscription Renewal Reminders
 *
 * Sends Nostr DM reminders to subscribers before their subscription expires.
 * Run via cron job (e.g., daily).
 *
 * Reminder schedule:
 * - 7 days before expiry
 * - 1 day before expiry
 */

import { type Subscription, type SubscriptionStore, isExpiringWithin } from "./subscription.js";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS = 1 * 24 * 60 * 60 * 1000;
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

export interface ReminderSender {
  sendDM(recipientPubkey: string, message: string): Promise<boolean>;
}

export interface ReminderContext {
  tierName: string;
  creatorName: string;
  renewUrl: string;
}

export function buildReminderMessage(
  daysLeft: number,
  ctx: ReminderContext
): string {
  if (daysLeft <= 1) {
    return (
      `Your subscription to ${ctx.creatorName} expires tomorrow. ` +
      `Renew now to keep access:\n\n${ctx.renewUrl}`
    );
  }
  return (
    `Your subscription to ${ctx.creatorName} expires in ${daysLeft} days. ` +
    `Renew to keep access:\n\n${ctx.renewUrl}`
  );
}

/**
 * Find subscriptions expiring soon and send reminders.
 * Returns counts of sent and failed reminders.
 */
export async function sendExpiryReminders(
  store: SubscriptionStore,
  sender: ReminderSender,
  getContext: (sub: Subscription) => Promise<ReminderContext | null>
): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;

  // Find subscriptions expiring in ~7 days (6.5–7.5 day window)
  const expiring7d = await store.findExpiring(SEVEN_DAYS_MS + TWELVE_HOURS_MS);
  const expiring1d = await store.findExpiring(ONE_DAY_MS + TWELVE_HOURS_MS);

  const toRemind = [
    ...expiring7d
      .filter((s) => isExpiringWithin(s, SEVEN_DAYS_MS + TWELVE_HOURS_MS) && !isExpiringWithin(s, SEVEN_DAYS_MS - TWELVE_HOURS_MS))
      .map((s) => ({ sub: s, daysLeft: 7 })),
    ...expiring1d
      .filter((s) => isExpiringWithin(s, ONE_DAY_MS + TWELVE_HOURS_MS) && !isExpiringWithin(s, ONE_DAY_MS - TWELVE_HOURS_MS))
      .map((s) => ({ sub: s, daysLeft: 1 })),
  ];

  for (const { sub, daysLeft } of toRemind) {
    const ctx = await getContext(sub);
    if (!ctx) continue;

    const message = buildReminderMessage(daysLeft, ctx);
    const ok = await sender.sendDM(sub.subscriber_pubkey, message);

    if (ok) sent++;
    else failed++;
  }

  return { sent, failed };
}
