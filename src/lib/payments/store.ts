import { redis } from "../../lib/redis";

export type PaymentStatus = "pending" | "paid" | "expired" | "cancelled";

export type PaymentRecord = {
  id: string;
  recipientWallet: string;
  payerWallet?: string;
  tokenMint: string;
  tokenSymbol: string;
  tokenDecimals: number;
  amountBaseUnits: string; // integer string in lamports or raw token base units
  usdValue: string;
  priceUsed: string;
  memo?: string;
  referencePubkey: string;
  status: PaymentStatus;
  expiresAt: number; // ms since epoch
  signature?: string;
  createdAt: number;
};

export function paymentRedisKey(id: string): string {
  return `payment:${id}`;
}

export async function getPaymentById(id: string): Promise<PaymentRecord | null> {
  if (!id || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
    return null;
  }
  const record = await redis.get<PaymentRecord>(paymentRedisKey(id));
  if (!record || typeof record !== "object" || typeof record.id !== "string") {
    return null;
  }
  return record;
}

export async function savePayment(record: PaymentRecord): Promise<void> {
  await redis.set(paymentRedisKey(record.id), record);
}