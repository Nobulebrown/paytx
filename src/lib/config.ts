import { z } from "zod";

/**
 * Environment config, validated with zod.
 *
 * Each group is loaded lazily, so a script that only needs CoinGecko
 * (like scripts/test-price.ts) doesn't fail because Telegram or Redis
 * variables aren't set yet. Missing or invalid variables throw an error
 * that lists variable NAMES only, never their values.
 *
 * Server-only: never import this file from client components.
 */

const coingeckoSchema = z.object({
  COINGECKO_API_KEY: z.string().min(1),
  COINGECKO_BASE_URL: z
    .string()
    .url()
    .default("https://pro-api.coingecko.com/api/v3"),
});

const telegramSchema = z.object({
  TELEGRAM_BOT_TOKEN: z.string().min(1),
  TELEGRAM_WEBHOOK_SECRET: z.string().min(16),
  TELEGRAM_BOT_USERNAME: z.string().min(1),
});

const solanaSchema = z.object({
  SOLANA_RPC_URL: z.string().url(),
  SOLANA_CLUSTER: z.enum(["mainnet-beta", "devnet"]).default("mainnet-beta"),
});

const redisSchema = z.object({
  UPSTASH_REDIS_REST_URL: z.string().url(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
});

const appSchema = z.object({
  APP_URL: z.string().url(),
  QUOTE_TTL_SECONDS: z.coerce.number().int().positive().default(600),
  MAX_PAYMENT_USD: z.coerce.number().positive().default(100),
  DAILY_CAP_USD: z.coerce.number().positive().default(500),
  MIN_PAYMENT_USD: z.coerce.number().positive().default(1),
});

const cache = new Map<string, unknown>();

function load<S extends z.ZodTypeAny>(name: string, schema: S): z.infer<S> {
  if (cache.has(name)) return cache.get(name) as z.infer<S>;

  const result = schema.safeParse(process.env);
  if (!result.success) {
    const names = [
      ...new Set(result.error.issues.map((issue) => issue.path.join("."))),
    ];
    throw new Error(
      `Invalid or missing ${name} configuration: ${names.join(", ")}`,
    );
  }

  cache.set(name, result.data);
  return result.data;
}

export const getCoingeckoConfig = () => load("CoinGecko", coingeckoSchema);
export const getTelegramConfig = () => load("Telegram", telegramSchema);
export const getSolanaConfig = () => load("Solana", solanaSchema);
export const getRedisConfig = () => load("Redis", redisSchema);
export const getAppConfig = () => load("App", appSchema);
