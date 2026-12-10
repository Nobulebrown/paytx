import { Redis } from "@upstash/redis";
import { getRedisConfig } from "../config";

/**
 * User store (Upstash Redis).
 *
 * Wallets are bound to the Telegram NUMERIC user ID, never to the @handle,
 * so a reassigned username can't redirect funds. The handle index is only a
 * lookup helper, and every handle lookup re-checks the stored user record.
 *
 * Keys:
 *   user:{telegramId}            -> UserRecord
 *   handle:{lowercaseHandle}     -> telegramId
 *   pendingwallet:{telegramId}   -> address awaiting Confirm (10 min TTL)
 *   awaitingwallet:{telegramId}  -> "1" while the bot waits for an address (10 min TTL)
 *
 * This file creates its own Redis client so it works standalone. If your
 * src/lib/redis.ts already exports a client, you can import that instead.
 */

export type UserRecord = {
  telegramId: number;
  handle?: string;
  wallet?: string;
  walletUpdatedAt?: number;
};

const PENDING_TTL_SECONDS = 600;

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

const userKey = (id: number) => `user:${id}`;
const handleKey = (handle: string) => `handle:${handle.toLowerCase()}`;
const pendingKey = (id: number) => `pendingwallet:${id}`;
const awaitingKey = (id: number) => `awaitingwallet:${id}`;

export async function getUser(telegramId: number): Promise<UserRecord | null> {
  return (await redis().get<UserRecord>(userKey(telegramId))) ?? null;
}

/** Find a registered user by @handle. Returns null if the handle is stale. */
export async function getUserByHandle(
  handle: string,
): Promise<UserRecord | null> {
  const clean = handle.replace(/^@/, "").toLowerCase();
  const id = await redis().get<number>(handleKey(clean));
  if (id == null) return null;

  const user = await getUser(Number(id));
  if (!user || user.handle?.toLowerCase() !== clean) return null;
  return user;
}

/** Keep the handle index fresh whenever we see a user. */
export async function trackHandle(
  telegramId: number,
  handle?: string,
): Promise<void> {
  if (!handle) return;

  await redis().set(handleKey(handle), telegramId);

  const user = await getUser(telegramId);
  if (user && user.handle?.toLowerCase() !== handle.toLowerCase()) {
    await redis().set(userKey(telegramId), { ...user, handle });
  }
}

/** Save a confirmed wallet. Returns the previous wallet, if there was one. */
export async function saveWallet(
  telegramId: number,
  handle: string | undefined,
  wallet: string,
): Promise<{ previousWallet?: string }> {
  const existing = await getUser(telegramId);

  const record: UserRecord = {
    telegramId,
    handle: handle ?? existing?.handle,
    wallet,
    walletUpdatedAt: Date.now(),
  };

  await redis().set(userKey(telegramId), record);
  if (handle) await redis().set(handleKey(handle), telegramId);

  return { previousWallet: existing?.wallet };
}

// --- pending confirmation (server-side, so nothing is trusted from the client)

export async function setPendingWallet(telegramId: number, address: string) {
  await redis().set(pendingKey(telegramId), address, {
    ex: PENDING_TTL_SECONDS,
  });
}

export async function getPendingWallet(
  telegramId: number,
): Promise<string | null> {
  return (await redis().get<string>(pendingKey(telegramId))) ?? null;
}

export async function clearPendingWallet(telegramId: number) {
  await redis().del(pendingKey(telegramId));
}

// --- "send me your address" state for the /register flow

export async function setAwaitingWallet(telegramId: number) {
  await redis().set(awaitingKey(telegramId), "1", {
    ex: PENDING_TTL_SECONDS,
  });
}

/** Returns true (and clears the flag) if the bot was waiting for an address. */
export async function consumeAwaitingWallet(
  telegramId: number,
): Promise<boolean> {
  const flag = await redis().get(awaitingKey(telegramId));
  if (flag == null) return false;
  await redis().del(awaitingKey(telegramId));
  return true;
}