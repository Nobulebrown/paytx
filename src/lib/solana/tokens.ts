/**
 * Allowlist of tokens that can be requested by symbol.
 * Symbols resolve ONLY to these hardcoded mints, so nobody can spoof a
 * "USDC" with a look-alike token. Any other token must be requested by
 * its full mint address and goes through the safety check.
 *
 * These are mainnet-beta mints. Double-check each one on an explorer
 * (e.g. Solscan) before you ship.
 */

export const ALLOWED_TOKENS = {
  SOL: {
    symbol: "SOL",
    // Wrapped SOL mint, used for price lookups. Native SOL transfers use SystemProgram.
    mint: "So11111111111111111111111111111111111111112",
    decimals: 9,
    coingeckoId: "solana",
    isNative: true,
  },
  USDC: {
    symbol: "USDC",
    mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    decimals: 6,
    coingeckoId: "usd-coin",
    isNative: false,
  },
  USDT: {
    symbol: "USDT",
    mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    decimals: 6,
    coingeckoId: "tether",
    isNative: false,
  },
} as const;

export type AllowedSymbol = keyof typeof ALLOWED_TOKENS;
export type AllowedToken = (typeof ALLOWED_TOKENS)[AllowedSymbol];

/** Returns the allowlisted symbol (uppercased) or null if it isn't one. */
export function resolveSymbol(input: string): AllowedSymbol | null {
  const upper = input.trim().toUpperCase();
  return Object.prototype.hasOwnProperty.call(ALLOWED_TOKENS, upper)
    ? (upper as AllowedSymbol)
    : null;
}

export function getToken(symbol: AllowedSymbol): AllowedToken {
  return ALLOWED_TOKENS[symbol];
}
