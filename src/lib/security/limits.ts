import { getAppConfig } from "../config";
import { formatCents } from "../payments/amounts";

/**
 * Payment limits, checked in whole cents (BigInt) so there is no rounding.
 * Configure with MIN_PAYMENT_USD, MAX_PAYMENT_USD and DAILY_CAP_USD.
 */

export type LimitResult = { ok: true } | { ok: false; reason: string };

const toCents = (usd: number): bigint => BigInt(Math.round(usd * 100));

export function checkLimits(
  usdCents: bigint,
  dailyTotalCents: bigint,
): LimitResult {
  const cfg = getAppConfig();
  const min = toCents(cfg.MIN_PAYMENT_USD);
  const max = toCents(cfg.MAX_PAYMENT_USD);
  const dailyCap = toCents(cfg.DAILY_CAP_USD);

  if (usdCents < min) {
    return { ok: false, reason: `The minimum payment is $${formatCents(min)}.` };
  }
  if (usdCents > max) {
    return {
      ok: false,
      reason: `The maximum for a single payment is $${formatCents(max)}.`,
    };
  }
  if (dailyTotalCents + usdCents > dailyCap) {
    return {
      ok: false,
      reason: `This would pass the group's daily limit of $${formatCents(
        dailyCap,
      )} (already used today: $${formatCents(dailyTotalCents)}).`,
    };
  }
  return { ok: true };
}
