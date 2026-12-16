/**
 * Memo cleanup. Memos are written to the Solana Memo program, which makes
 * them PUBLIC and permanent, so keep them short and plain.
 */

export const MAX_MEMO_CHARS = 80;

export type MemoResult =
  | { ok: true; memo: string }
  | { ok: false; reason: string };

export function cleanMemo(input: string): MemoResult {
  // Replace control characters with spaces, then collapse whitespace.
  const withoutControls = Array.from(input)
    .map((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return code < 32 || code === 127 ? " " : ch;
    })
    .join("");

  const memo = withoutControls.replace(/\s+/g, " ").trim();

  if (memo.length === 0) {
    return { ok: false, reason: "The note after \"for\" is empty." };
  }
  if (Array.from(memo).length > MAX_MEMO_CHARS) {
    return {
      ok: false,
      reason: `Keep the note under ${MAX_MEMO_CHARS} characters.`,
    };
  }
  return { ok: true, memo };
}
