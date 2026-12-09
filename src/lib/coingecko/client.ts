import { getCoingeckoConfig } from "../config";

/**
 * Thin wrapper around the CoinGecko API.
 * - Server-side only (the API key must never reach the browser).
 * - Key goes in the x-cg-pro-api-key header, never in the URL.
 * - Errors never include the key or request headers.
 */

export class CoinGeckoError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "CoinGeckoError";
    this.status = status;
  }
}

type Params = Record<string, string | number | boolean>;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function cgFetch<T>(
  path: string,
  params: Params = {},
  timeoutMs = 8000,
): Promise<T> {
  const { COINGECKO_API_KEY, COINGECKO_BASE_URL } = getCoingeckoConfig();

  const url = new URL(COINGECKO_BASE_URL.replace(/\/$/, "") + path);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }

  let lastError: CoinGeckoError | undefined;

  // At most two attempts: retry once on network errors and 5xx responses.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          accept: "application/json",
          "x-cg-pro-api-key": COINGECKO_API_KEY,
        },
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });

      if (res.ok) {
        return (await res.json()) as T;
      }

      lastError = new CoinGeckoError(
        `CoinGecko request failed (${res.status})`,
        res.status,
      );

      // Don't retry client errors (bad key, rate limit, not found).
      if (res.status < 500) throw lastError;
    } catch (err) {
      if (err instanceof CoinGeckoError && (err.status ?? 0) < 500) throw err;
      lastError =
        err instanceof CoinGeckoError
          ? err
          : new CoinGeckoError("CoinGecko request failed (network or timeout)");
    }

    if (attempt === 0) await sleep(300);
  }

  throw lastError ?? new CoinGeckoError("CoinGecko request failed");
}
