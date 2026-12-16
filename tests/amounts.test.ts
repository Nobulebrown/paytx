import { describe, expect, it } from "vitest";
import {
  AmountError,
  baseUnitsToTokenString,
  baseUnitsToUsd,
  formatCents,
  tokenToBaseUnits,
  usdToBaseUnits,
  usdToCents,
} from "../src/lib/payments/amounts";

describe("usdToBaseUnits", () => {
  it("converts exact amounts", () => {
    // $200 at $100/SOL = 2 SOL = 2,000,000,000 lamports
    expect(usdToBaseUnits("200", "100", 9)).toBe(BigInt(2000000000));
    // $50 of a $1 stablecoin with 6 decimals
    expect(usdToBaseUnits("50", "1", 6)).toBe(BigInt(50000000));
  });

  it("handles prices below $1", () => {
    // $100 at $0.9998 per USDC = 100.020004 USDC
    expect(usdToBaseUnits("100", "0.9998", 6)).toBe(BigInt(100020004));
  });

  it("handles decimal USD amounts", () => {
    // $12.50 at $2.50 per token = 5 tokens
    expect(usdToBaseUnits("12.50", "2.50", 6)).toBe(BigInt(5000000));
  });

  it("rounds half up", () => {
    // 0.5 -> 1, 0.667 -> 1 (0 decimals)
    expect(usdToBaseUnits("1", "2", 0)).toBe(BigInt(1));
    expect(usdToBaseUnits("2", "3", 0)).toBe(BigInt(1));
  });

  it("round-trips back to the same USD value", () => {
    const base = usdToBaseUnits("200", "142.37", 9);
    expect(baseUnitsToUsd(base, 9, "142.37")).toBe("200.00");
  });

  it("rejects zero, tiny and invalid inputs", () => {
    expect(() => usdToBaseUnits("0", "100", 9)).toThrow(AmountError);
    expect(() => usdToBaseUnits("10", "0", 9)).toThrow(AmountError);
    expect(() => usdToBaseUnits("0.01", "100000", 0)).toThrow(AmountError);
    expect(() => usdToBaseUnits("abc", "100", 9)).toThrow(AmountError);
    expect(() => usdToBaseUnits("1e5", "100", 9)).toThrow(AmountError);
    expect(() => usdToBaseUnits("-5", "100", 9)).toThrow(AmountError);
    expect(() => usdToBaseUnits("10", "", 9)).toThrow(AmountError);
  });
});

describe("tokenToBaseUnits", () => {
  it("converts exact token amounts", () => {
    expect(tokenToBaseUnits("100", 6)).toBe(BigInt(100000000));
    expect(tokenToBaseUnits("0.5", 9)).toBe(BigInt(500000000));
    expect(tokenToBaseUnits("1.123456", 6)).toBe(BigInt(1123456));
  });

  it("rejects too many decimal places", () => {
    expect(() => tokenToBaseUnits("1.1234567", 6)).toThrow(AmountError);
  });

  it("rejects zero and invalid input", () => {
    expect(() => tokenToBaseUnits("0", 6)).toThrow(AmountError);
    expect(() => tokenToBaseUnits("0.000000", 6)).toThrow(AmountError);
    expect(() => tokenToBaseUnits("", 6)).toThrow(AmountError);
    expect(() => tokenToBaseUnits("1,5", 6)).toThrow(AmountError);
  });
});

describe("display helpers", () => {
  it("formats base units as a token string", () => {
    expect(baseUnitsToTokenString(BigInt(1404790335), 9)).toBe("1.404790335");
    expect(baseUnitsToTokenString(BigInt(2000000000), 9)).toBe("2");
    expect(baseUnitsToTokenString(BigInt(50), 9)).toBe("0.00000005");
    expect(baseUnitsToTokenString(BigInt(7), 0)).toBe("7");
  });

  it("computes USD values rounded to the cent", () => {
    expect(baseUnitsToUsd(BigInt(2000000000), 9, "100")).toBe("200.00");
    expect(baseUnitsToUsd(BigInt(100000000), 6, "0.9998")).toBe("99.98");
  });

  it("parses and formats cents", () => {
    expect(usdToCents("12.5")).toBe(BigInt(1250));
    expect(usdToCents("200")).toBe(BigInt(20000));
    expect(() => usdToCents("1.234")).toThrow(AmountError);
    expect(formatCents(BigInt(20000))).toBe("200.00");
    expect(formatCents(BigInt(5))).toBe("0.05");
  });
});