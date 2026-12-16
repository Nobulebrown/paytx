import { randomBytes } from "node:crypto";
import { Redis } from "@upstash/redis";
import { getRedisConfig } from "../config";

/**
 * Payment records (Upstash Redis).
 *
 * Keys:
 *   payment:{id}              -> PaymentRecord (kept 30 days)
 *   daily:{chatId}:{YYYY-MM-DD} -> total committed today, in cents
 *   lock:payment:{id}         -> short lock so a double-tapped Confirm only runs once
 *
 * If your older src/lib/payments/store.ts already writes "payment:{id}" keys
 * with a different shape, rename the prefix below so they don't collide.
 */

export type PaymentStatus =
  | "draft" // preview shown, waiting for the creator to confirm
  | "pending" // confirmed, waiting for the payer to pay
  | "paid"
  | "expired"
  | "cancelled";

export type PaymentRecord = {
  id: string;
  status: PaymentStatus;
  creatorId: number;
  chatId: number;
  messageId?: number;
  recipientId: number;
  recipientHandle: string;
  recipientWallet: string;
  tokenSymbol: string;
  tokenMint: string;
  tokenDecimals: number;
  isNative: boolean;
  tokenAmount: string; // base units as a string (BigInt-safe)
  usdValue: string; // "200.00"
  usdPrice: string; // price per token used for this quote
  priceSource: "simple" | "onchain";
  memo?: string;
  createdAt: number;
  expiresAt: number;
};

const PAYMENT_TTL_SECONDS = 60 * 60 * 24 * 30;

let client: Redis | null = null;

function redis(): Redis {
  if (!client) {
    const cfg = getRedisConfig();
    client = new Redis({
      url: cfg.UPSTASH_REDIS_REST_URL,
      token: cfg.UPSTASH_REDIS_REST_TOKEN,
    });
  }
  return client;
}

const paymentKey = (id: string) => `payment:${id}`;
const lockKey = (id: string) => `lock:payment:${id}`;
const dailyKey = (chatId: number) =>
  `daily:${chatId}:${new Date().toISOString().slice(0, 10)}`;

/** 16 URL-safe characters, unguessable (the pay link will contain it). */
export function newPaymentId(): string {
  return randomBytes(12).toString("base64url");
}

export async function createPayment(record: PaymentRecord): Promise<void> {
  await redis().set(paymentKey(record.id), record, {
    ex: PAYMENT_TTL_SECONDS,
  });
}

export async function getPayment(id: string): Promise<PaymentRecord | null> {
  return (await redis().get<PaymentRecord>(paymentKey(id))) ?? null;
}

export async function updatePayment(
  id: string,
  patch: Partial<PaymentRecord>,
): Promise<PaymentRecord | null> {
  const existing = await getPayment(id);
  if (!existing) return null;

  // Never allow the id to be changed through a patch.
  const updated: PaymentRecord = { ...existing, ...patch, id: existing.id };
  await redis().set(paymentKey(id), updated, { ex: PAYMENT_TTL_SECONDS });
  return updated;
}

/** Returns true only for the first caller within 30 seconds. */
export async function tryLockPayment(id: string): Promise<boolean> {
  const result = await redis().set(lockKey(id), "1", { nx: true, ex: 30 });
  return result === "OK";
}

export async function getDailyTotalCents(chatId: number): Promise<bigint> {
  const total = await redis().get<number>(dailyKey(chatId));
  return BigInt(total ?? 0);
}

export async function addDailyCents(
  chatId: number,
  cents: bigint,
): Promise<void> {
  const key = dailyKey(chatId);
  await redis().incrby(key, Number(cents));
  await redis().expire(key, 60 * 60 * 48);
}
