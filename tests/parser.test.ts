import { describe, expect, it } from "vitest";
import { ParseError, parsePayArgs } from "../src/bot/parser";

describe("parsePayArgs: valid input", () => {
  it("parses a USD amount with a note", () => {
    expect(parsePayArgs("@alice_dev $200 SOL for bugfix")).toEqual({
      recipientHandle: "alice_dev",
      amountMode: "usd",
      amount: "200",
      token: "SOL",
      memo: "bugfix",
    });
  });

  it("parses an exact token amount without a note", () => {
    expect(parsePayArgs("@alice_dev 100 USDC")).toEqual({
      recipientHandle: "alice_dev",
      amountMode: "token",
      amount: "100",
      token: "USDC",
    });
  });

  it("accepts the optional word 'in'", () => {
    const parsed = parsePayArgs("@alice_dev $12.50 in usdc");
    expect(parsed.amountMode).toBe("usd");
    expect(parsed.amount).toBe("12.50");
    expect(parsed.token).toBe("usdc");
  });

  it("accepts a mint address as the token", () => {
    const mint = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
    expect(parsePayArgs(`@alice_dev 5 ${mint}`).token).toBe(mint);
  });

  it("only splits the note at the first 'for'", () => {
    expect(
      parsePayArgs("@alice_dev $5 sol for fixing the bug for client").memo,
    ).toBe("fixing the bug for client");
  });

  it("cleans control characters and extra spaces in the note", () => {
    expect(parsePayArgs("@alice_dev $5 SOL for fix\u0007   it\n now").memo).toBe(
      "fix it now",
    );
  });

  it("tolerates extra whitespace", () => {
    expect(parsePayArgs("  @alice_dev    $5   SOL  ").amount).toBe("5");
  });
});

describe("parsePayArgs: invalid input", () => {
  const bad: Array<[string, string]> = [
    ["empty input", ""],
    ["missing token", "@alice_dev $50"],
    ["missing @", "alice_dev $50 SOL"],
    ["bad amount", "@alice_dev $abc SOL"],
    ["zero amount", "@alice_dev $0 SOL"],
    ["zero token amount", "@alice_dev 0.00 USDC"],
    ["negative amount", "@alice_dev -5 SOL"],
    ["scientific notation", "@alice_dev 1e5 SOL"],
    ["extra words before the note", "@alice_dev $50 SOL please now"],
    ["trailing 'for' with no note", "@alice_dev $50 SOL for"],
    ["empty note", "@alice_dev $50 SOL for    "],
    ["invalid token text", "@alice_dev $50 $$$"],
    ["note too long", `@alice_dev $5 SOL for ${"x".repeat(81)}`],
  ];

  it.each(bad)("rejects: %s", (_label, input) => {
    expect(() => parsePayArgs(input)).toThrow(ParseError);
  });
});
