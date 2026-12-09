import { PublicKey } from "@solana/web3.js";
import { redis } from "../../lib/redis";
import { cgFetch, CoinGeckoError } from "./client";
import { getToken, resolveSymbol, type AllowedSymbol } from "../solana/tokens";

/**
 * USD price lookups.
 * - Allowlisted symbols (SOL, USDC, USDT): CoinGecko simple price by coin id.
 * - Any other Solana token: CoinGecko onchain token price by mint address.
 *
 * Prices are returned as decimal STRINGS so money math in payment/amount
 * helpers can avoid floating-point errors.
 * If CoinGecko cannot return a valid price, these functions throw. Callers
 * must fail closed and never guess a price.
 */

export type PriceQuote = {
  mint: string;
  usdPrice: string; // decimal string, e.g. "142.37"
  source: "simple" | "onchain";
  fetchedAt: number; // ms since epoch
};

const CACHE_TTL_SECONDS = 15;

function isValidQuote(value: unknown): value is PriceQuote {
  if (!value || typeof value !== "object") return false;
  const q = value as Partial<PriceQuote>;
  return (
    typeof q.mint === "string" &&
    q.mint.length > 0 &&
    typeof q.usdPrice === "string" &&
    /^\d+(\.\d+)?$/.test(q.usdPrice) &&
    Number(q.usdPrice) > 0 &&
    (q.source === "simple" || q.source === "onchain") &&
    typeof q.fetchedAt === "number" &&
    Number.isFinite(q.fetchedAt)
  );
}

async function getCachedQuote(key: string): Promise<PriceQuote | null> {
  try {
    const hit = await redis.get<unknown>(key);
    return isValidQuote(hit) ? hit : null;
  } catch {
    // If Redis is temporarily unreachable on read, fall through to live fetch.
    return null;
  }
}

async function setCachedQuote(key: string, quote: PriceQuote): Promise<void> {
  try {
    await redis.set(key, quote, { ex: CACHE_TTL_SECONDS });
  } catch {
    // Ignore cache write errors so a valid live quote still succeeds.
  }
}

/** Validate a price from CoinGecko and return it as a plain decimal string. */
function toPriceString(value: unknown): string {
  let n: number;
  if (typeof value === "string") n = Number(value);
  else if (typeof value === "number") n = value;
  else n = Number.NaN;

  if (!Number.isFinite(n) || n <= 0) {
    throw new CoinGeckoError("CoinGecko returned an invalid price");
  }

  // Already a plain decimal string (no exponent)? Keep it as given.
  if (typeof value === "string" && /^\d+(\.\d+)?$/.test(value)) return value;

  // Otherwise format without exponent notation and trim trailing zeros.
  const formatted = n.toFixed(12).replace(/\.?0+$/, "");
  if (formatted === "0" || formatted === "") {
    throw new CoinGeckoError("CoinGecko returned an invalid price");
  }
  return formatted;
}

/** Validate a mint address and return it in canonical base58 form. */
function normalizeMint(mint: string): string {
  try {
    return new PublicKey(mint).toBase58();
  } catch {
    throw new CoinGeckoError("Invalid token mint address");
  }
}

function extractOnchainTokenPrice(
  tokenPrices: Record<string, string | undefined> | undefined,
  canonicalMint: string,
): string | undefined {
  if (!tokenPrices) return undefined;
  if (Object.prototype.hasOwnProperty.call(tokenPrices, canonicalMint)) {
    return tokenPrices[canonicalMint];
  }
  const target = canonicalMint.toLowerCase();
  const matchedKey = Object.keys(tokenPrices).find(
    (k) => k.toLowerCase() === target,
  );
  return matchedKey ? tokenPrices[matchedKey] : undefined;
}

type SimplePriceResponse = Record<string, { usd?: number } | undefined>;

type OnchainPriceResponse = {
  data?: {
    attributes?: {
      token_prices?: Record<string, string | undefined>;
    };
  };
};

/** USD price for an allowlisted token (SOL, USDC, USDT). */
export async function getUsdPriceForSymbol(
  symbol: AllowedSymbol,
): Promise<PriceQuote> {
  const token = getToken(symbol);
  const cacheKey = `price:simple:${token.coingeckoId}`;

  const cached = await getCachedQuote(cacheKey);
  if (cached) return cached;

  const data = await cgFetch<SimplePriceResponse>("/simple/price", {
    ids: token.coingeckoId,
    vs_currencies: "usd",
  });

  const price = toPriceString(data?.[token.coingeckoId]?.usd);
  const quote: PriceQuote = {
    mint: token.mint,
    usdPrice: price,
    source: "simple",
    fetchedAt: Date.now(),
  };

  await setCachedQuote(cacheKey, quote);
  return quote;
}

/** USD price for any Solana token by mint address (onchain pool data). */
export async function getUsdPriceByMint(mint: string): Promise<PriceQuote> {
  const address = normalizeMint(mint);
  const cacheKey = `price:onchain:${address}`;

  const cached = await getCachedQuote(cacheKey);
  if (cached) return cached;

  const data = await cgFetch<OnchainPriceResponse>(
    `/onchain/simple/networks/solana/token_price/${address}`,
  );

  const raw = extractOnchainTokenPrice(
    data?.data?.attributes?.token_prices,
    address,
  );
  const price = toPriceString(raw);

  const quote: PriceQuote = {
    mint: address,
    usdPrice: price,
    source: "onchain",
    fetchedAt: Date.now(),
  };

  await setCachedQuote(cacheKey, quote);
  return quote;
}

/**
 * Pass either an allowlisted symbol ("sol", "USDC") or a mint address.
 * Symbols that are not on the allowlist are treated as mint addresses and
 * rejected if they are not valid base58 public keys.
 */
export async function getUsdPrice(tokenRef: string): Promise<PriceQuote> {
  const symbol = resolveSymbol(tokenRef);
  return symbol ? getUsdPriceForSymbol(symbol) : getUsdPriceByMint(tokenRef);
}