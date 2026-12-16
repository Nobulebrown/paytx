import { cleanMemo } from "../lib/security/sanitize";

/**
 * Parses the text after /pay.
 *
 *   @alice $200 SOL for bugfix      -> USD amount, paid in SOL
 *   @alice $12.50 in USDC           -> optional "in"
 *   @alice 100 USDC for design      -> exact token amount
 *   @alice 5 <mint address>         -> token by mint address
 *
 * Anything it can't read throws a ParseError with a message that is safe to
 * show to the user. Whether the token is allowed is checked later.
 */

export class ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ParseError";
  }
}

export const PAY_USAGE = [
  "Examples:",
  "/pay @alice $50 SOL for bugfix",
  "/pay @alice 100 USDC for design work",
].join("\n");

export type ParsedPay = {
  recipientHandle: string; // without the @
  amountMode: "usd" | "token";
  amount: string; // plain decimal string, e.g. "12.50"
  token: string; // symbol as typed, or a mint address
  memo?: string;
};

// Telegram usernames start with a letter and use letters, digits and underscores.
const HANDLE_RE = /^@([A-Za-z][A-Za-z0-9_]{2,31})$/;
const AMOUNT_RE = /^(\$?)(\d+(?:\.\d+)?)$/;
const SYMBOL_RE = /^[A-Za-z][A-Za-z0-9]{1,9}$/;
const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function parsePayArgs(input: string): ParsedPay {
  const text = input.trim();
  if (!text) {
    throw new ParseError(`Tell me who to pay and how much.\n\n${PAY_USAGE}`);
  }

  // Split off the optional note: everything after the first " for ".
  let head = text;
  let rawMemo: string | undefined;
  const forMatch = /\sfor\s/i.exec(text);
  if (forMatch) {
    head = text.slice(0, forMatch.index);
    rawMemo = text.slice(forMatch.index + forMatch[0].length);
  }

  const parts = head.trim().split(/\s+/);
  if (parts.length === 4 && parts[2].toLowerCase() === "in") {
    parts.splice(2, 1);
  }
  if (parts.length !== 3) {
    throw new ParseError(`I couldn't read that.\n\n${PAY_USAGE}`);
  }

  const [handleRaw, amountRaw, tokenRaw] = parts;

  const handleMatch = HANDLE_RE.exec(handleRaw);
  if (!handleMatch) {
    throw new ParseError(
      `Start with the person's @username.\n\n${PAY_USAGE}`,
    );
  }

  const amountMatch = AMOUNT_RE.exec(amountRaw);
  if (!amountMatch || amountRaw.length > 24) {
    throw new ParseError(
      `I couldn't read the amount. Use a number like 50, 12.50 or $50.\n\n${PAY_USAGE}`,
    );
  }
  if (!/[1-9]/.test(amountMatch[2])) {
    throw new ParseError("The amount must be greater than zero.");
  }

  if (!MINT_RE.test(tokenRaw) && !SYMBOL_RE.test(tokenRaw)) {
    throw new ParseError(
      `Which token? Add one after the amount, for example SOL or USDC.\n\n${PAY_USAGE}`,
    );
  }

  let memo: string | undefined;
  if (rawMemo !== undefined) {
    const cleaned = cleanMemo(rawMemo);
    if (!cleaned.ok) throw new ParseError(cleaned.reason);
    memo = cleaned.memo;
  }

  return {
    recipientHandle: handleMatch[1],
    amountMode: amountMatch[1] === "$" ? "usd" : "token",
    amount: amountMatch[2],
    token: tokenRaw,
    ...(memo ? { memo } : {}),
  };
}
