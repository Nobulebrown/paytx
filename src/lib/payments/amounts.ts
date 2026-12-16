/**
 * Money math for Payetx.
 *
 * Rules:
 *  - No floating point anywhere. Prices and amounts are decimal STRINGS and
 *    all math is done with BigInt.
 *  - Token amounts are in base units (lamports for SOL, 1e-6 for USDC, ...).
 *  - Rounding happens in ONE place: divRoundHalfUp.
 *
 * BigInt() is used instead of literals (10n) so this compiles on any TS target.
 */

const ZERO = BigInt(0);
const TWO = BigInt(2);
const TEN = BigInt(10);
const HUNDRED = BigInt(100);

export class AmountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AmountError";
  }
}

type Decimal = { digits: bigint; scale: number };

const pow10 = (n: number): bigint => TEN ** BigInt(n);

/** round(n / d), halves round up. Both must be positive. */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  return (n * TWO + d) / (d * TWO);
}

/** "142.37" -> { digits: 14237n, scale: 2 }. Rejects anything that isn't a plain decimal. */
function parseDecimal(input: string, label: string, maxLength = 24): Decimal {
  const text = input.trim();
  if (
    text.length === 0 ||
    text.length > maxLength ||
    !/^\d+(\.\d+)?$/.test(text)
  ) {
    throw new AmountError(`${label} is not a valid number.`);
  }
  const [whole, frac = ""] = text.split(".");
  return { digits: BigInt(whole + frac), scale: frac.length };
}

/**
 * How many base units of a token equal `usd` dollars at `usdPrice` dollars per token.
 *   usdToBaseUnits("200", "100", 9) -> 2000000000n  (2 SOL)
 */
export function usdToBaseUnits(
  usd: string,
  usdPrice: string,
  decimals: number,
): bigint {
  const u = parseDecimal(usd, "The USD amount");
  const p = parseDecimal(usdPrice, "The price", 40);

  if (u.digits === ZERO) throw new AmountError("Amount must be greater than zero.");
  if (p.digits === ZERO) throw new AmountError("The price must be greater than zero.");

  // (U / 10^su) / (P / 10^sp) * 10^decimals
  const numerator = u.digits * pow10(p.scale + decimals);
  const denominator = p.digits * pow10(u.scale);
  const result = divRoundHalfUp(numerator, denominator);

  if (result <= ZERO) throw new AmountError("That amount is too small to send.");
  return result;
}

/**
 * Exact conversion of a token amount ("0.5", "100") to base units.
 * Rejects amounts with more decimal places than the token supports.
 */
export function tokenToBaseUnits(amount: string, decimals: number): bigint {
  const d = parseDecimal(amount, "The amount");

  if (d.scale > decimals) {
    throw new AmountError(
      `That token supports at most ${decimals} decimal places.`,
    );
  }

  const base = d.digits * pow10(decimals - d.scale);
  if (base <= ZERO) throw new AmountError("Amount must be greater than zero.");
  return base;
}

/** 1404790335n, 9 -> "1.404790335" (trailing zeros trimmed). */
export function baseUnitsToTokenString(base: bigint, decimals: number): string {
  const padded = base.toString().padStart(decimals + 1, "0");
  const whole = padded.slice(0, padded.length - decimals);
  const frac = padded.slice(padded.length - decimals).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole;
}

/** USD value of a token amount as a "200.00" string (rounded to the cent). */
export function baseUnitsToUsd(
  base: bigint,
  decimals: number,
  usdPrice: string,
): string {
  const p = parseDecimal(usdPrice, "The price", 40);
  const cents = divRoundHalfUp(
    base * p.digits * HUNDRED,
    pow10(p.scale + decimals),
  );
  return formatCents(cents);
}

/** "12.5" -> 1250n. USD inputs may have at most 2 decimal places. */
export function usdToCents(input: string): bigint {
  const d = parseDecimal(input, "The USD amount");
  if (d.scale > 2) {
    throw new AmountError("USD amounts can have at most 2 decimal places.");
  }
  return d.digits * pow10(2 - d.scale);
}

/** 20000n -> "200.00" */
export function formatCents(cents: bigint): string {
  const whole = cents / HUNDRED;
  const rest = (cents % HUNDRED).toString().padStart(2, "0");
  return `${whole.toString()}.${rest}`;
}
