import { InlineKeyboard, type Bot, type Context } from "grammy";
import { getAppConfig, getTelegramConfig } from "../../lib/config";
import { CoinGeckoError } from "../../lib/coingecko/client";
import { getUsdPriceForSymbol } from "../../lib/coingecko/prices";
import {
  AmountError,
  baseUnitsToTokenString,
  baseUnitsToUsd,
  formatCents,
  tokenToBaseUnits,
  usdToBaseUnits,
  usdToCents,
} from "../../lib/payments/amounts";
import {
  addDailyCents,
  createPayment,
  getDailyTotalCents,
  getPayment,
  newPaymentId,
  tryLockPayment,
  updatePayment,
  type PaymentRecord,
} from "../../lib/payments/records";
import { checkLimits } from "../../lib/security/limits";
import { ALLOWED_TOKENS, resolveSymbol } from "../../lib/solana/tokens";
import { getUser, getUserByHandle } from "../../lib/users/store";
import { ParseError, parsePayArgs } from "../parser";

/**
 * /pay @user $50 SOL for bugfix
 *
 * Flow: admin check -> parse -> find recipient -> live quote -> limits ->
 * preview card -> creator taps Confirm (or Cancel).
 *
 * The payment link and QR code are added in the next step; for now Confirm
 * saves the payment as "pending".
 */

const ANONYMOUS_ADMIN_ID = 1087968824; // Telegram's "anonymous admin" sender

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

const esc = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function isChatAdmin(
  ctx: Context,
  chatId: number,
  userId: number,
): Promise<boolean> {
  try {
    const member = await ctx.api.getChatMember(chatId, userId);
    return member.status === "creator" || member.status === "administrator";
  } catch (err) {
    console.error(
      "getChatMember (admin) failed:",
      err instanceof Error ? err.message : "unknown error",
    );
    return false;
  }
}

async function isChatMember(
  ctx: Context,
  chatId: number,
  userId: number,
): Promise<boolean> {
  try {
    const member = await ctx.api.getChatMember(chatId, userId);
    if (member.status === "restricted") return member.is_member;
    return (
      member.status === "creator" ||
      member.status === "administrator" ||
      member.status === "member"
    );
  } catch (err) {
    console.error(
      "getChatMember (member) failed:",
      err instanceof Error ? err.message : "unknown error",
    );
    return false;
  }
}

function previewText(p: PaymentRecord, ttlMinutes: number): string {
  const amount = baseUnitsToTokenString(BigInt(p.tokenAmount), p.tokenDecimals);

  const lines = [
    "💸 <b>Payment preview</b>",
    "",
    `To: @${p.recipientHandle} (<code>${short(p.recipientWallet)}</code>)`,
    `Amount: <b>${amount} ${p.tokenSymbol}</b>`,
    `Value: $${p.usdValue}`,
    `Rate: 1 ${p.tokenSymbol} = $${p.usdPrice}`,
  ];
  if (p.memo) lines.push(`Note: ${esc(p.memo)} (notes are public onchain)`);
  lines.push(
    "",
    `Quote valid for ${ttlMinutes} minutes. Only the person who created this payment can confirm it.`,
    "",
    "<i>Data by Coingecko API</i>",
  );
  return lines.join("\n");
}

export function registerPayHandlers(b: Bot) {
  b.command("pay", async (ctx) => {
    const chat = ctx.chat;
    const from = ctx.from;
    if (!from) return;

    if (chat.type !== "group" && chat.type !== "supergroup") {
      await ctx.reply(
        "Payments are created in a group chat. Add me to your team's group and send /pay there.",
      );
      return;
    }

    if (from.id === ANONYMOUS_ADMIN_ID) {
      await ctx.reply(
        "I can't tell who you are while you're posting as an anonymous admin. Turn that off in the group's admin settings, then try again.",
      );
      return;
    }

    if (!(await isChatAdmin(ctx, chat.id, from.id))) {
      await ctx.reply("Only group admins can create payments.");
      return;
    }

    // 1. Parse
    let parsed;
    try {
      parsed = parsePayArgs(ctx.match);
    } catch (err) {
      if (err instanceof ParseError) {
        await ctx.reply(err.message);
        return;
      }
      throw err;
    }

    // 2. Recipient
    const recipient = await getUserByHandle(parsed.recipientHandle);
    if (!recipient?.wallet) {
      const { TELEGRAM_BOT_USERNAME } = getTelegramConfig();
      await ctx.reply(
        `@${parsed.recipientHandle} hasn't registered a wallet yet. Ask them to send /register in a DM with me: https://t.me/${TELEGRAM_BOT_USERNAME}`,
      );
      return;
    }

    // Set ALLOW_SELF_PAY=true while testing alone; leave it off in real use.
    if (
      recipient.telegramId === from.id &&
      process.env.ALLOW_SELF_PAY !== "true"
    ) {
      await ctx.reply("You can't pay yourself.");
      return;
    }

    if (!(await isChatMember(ctx, chat.id, recipient.telegramId))) {
      await ctx.reply(
        `I couldn't confirm that @${parsed.recipientHandle} is a member of this group, so I won't create this payment.`,
      );
      return;
    }

    // 3. Token (allowlist only until the safety check is built)
    const symbol = resolveSymbol(parsed.token);
    if (!symbol) {
      await ctx.reply(
        "For now I can pay in SOL, USDC or USDT. Other tokens are coming soon.",
      );
      return;
    }
    const token = ALLOWED_TOKENS[symbol];

    // 4. Live quote from CoinGecko
    let quote;
    try {
      quote = await getUsdPriceForSymbol(symbol);
    } catch (err) {
      console.error(
        "Price lookup failed:",
        err instanceof CoinGeckoError ? err.message : "unknown error",
      );
      await ctx.reply(
        "I can't get a live price right now, so I haven't created a payment. Please try again in a moment.",
      );
      return;
    }

    // 5. Amounts
    let baseUnits = BigInt(0);
    let usdValue = "";
    try {
      if (parsed.amountMode === "usd") {
        usdValue = formatCents(usdToCents(parsed.amount));
        baseUnits = usdToBaseUnits(usdValue, quote.usdPrice, token.decimals);
      } else {
        baseUnits = tokenToBaseUnits(parsed.amount, token.decimals);
        usdValue = baseUnitsToUsd(baseUnits, token.decimals, quote.usdPrice);
      }
    } catch (err) {
      if (err instanceof AmountError) {
        await ctx.reply(err.message);
        return;
      }
      throw err;
    }

    // 6. Limits
    const dailyTotal = await getDailyTotalCents(chat.id);
    const limits = checkLimits(usdToCents(usdValue), dailyTotal);
    if (!limits.ok) {
      await ctx.reply(limits.reason);
      return;
    }

    // 7. Save the draft and show the preview
    const { QUOTE_TTL_SECONDS } = getAppConfig();
    const now = Date.now();
    const record: PaymentRecord = {
      id: newPaymentId(),
      status: "draft",
      creatorId: from.id,
      chatId: chat.id,
      recipientId: recipient.telegramId,
      recipientHandle: recipient.handle ?? parsed.recipientHandle,
      recipientWallet: recipient.wallet,
      tokenSymbol: token.symbol,
      tokenMint: token.mint,
      tokenDecimals: token.decimals,
      isNative: token.isNative,
      tokenAmount: baseUnits.toString(),
      usdValue,
      usdPrice: quote.usdPrice,
      priceSource: quote.source,
      ...(parsed.memo ? { memo: parsed.memo } : {}),
      createdAt: now,
      expiresAt: now + QUOTE_TTL_SECONDS * 1000,
    };
    await createPayment(record);

    const keyboard = new InlineKeyboard()
      .text("✅ Confirm", `pay:confirm:${record.id}`)
      .text("✖ Cancel", `pay:cancel:${record.id}`);

    const sent = await ctx.reply(
      previewText(record, Math.round(QUOTE_TTL_SECONDS / 60)),
      { parse_mode: "HTML", reply_markup: keyboard },
    );
    await updatePayment(record.id, { messageId: sent.message_id });
  });

  // Confirm / Cancel buttons on the preview card
  b.callbackQuery(/^pay:(confirm|cancel):([A-Za-z0-9_-]{8,32})$/, async (ctx) => {
    const match = ctx.match;
    if (typeof match === "string") return;
    const action = match[1];
    const id = match[2];

    const payment = await getPayment(id);
    if (!payment) {
      await ctx.answerCallbackQuery({
        text: "This payment wasn't found. It may have expired.",
        show_alert: true,
      });
      return;
    }

    if (ctx.chat?.id !== payment.chatId) {
      await ctx.answerCallbackQuery({ text: "Wrong chat.", show_alert: true });
      return;
    }

    if (ctx.from.id !== payment.creatorId) {
      await ctx.answerCallbackQuery({
        text: "Only the person who created this payment can do that.",
        show_alert: true,
      });
      return;
    }

    if (payment.status !== "draft") {
      await ctx.answerCallbackQuery({
        text: `This payment is already ${payment.status}.`,
        show_alert: true,
      });
      return;
    }

    if (action === "cancel") {
      await updatePayment(id, { status: "cancelled" });
      await ctx.answerCallbackQuery({ text: "Cancelled" });
      await ctx.editMessageText("✖ Payment cancelled.");
      return;
    }

    // Confirm. The lock stops a double-tap from running this twice.
    if (!(await tryLockPayment(id))) {
      await ctx.answerCallbackQuery({ text: "Working on it…" });
      return;
    }

    if (Date.now() > payment.expiresAt) {
      await updatePayment(id, { status: "expired" });
      await ctx.answerCallbackQuery({ text: "This quote expired." });
      await ctx.editMessageText(
        "⏱ This quote expired. Send /pay again to get a fresh price.",
      );
      return;
    }

    // The recipient's wallet must be exactly what the preview showed.
    const recipient = await getUser(payment.recipientId);
    if (!recipient?.wallet || recipient.wallet !== payment.recipientWallet) {
      await updatePayment(id, { status: "cancelled" });
      await ctx.answerCallbackQuery({
        text: "The recipient's wallet changed.",
        show_alert: true,
      });
      await ctx.editMessageText(
        "⚠️ The recipient's wallet changed after this preview, so I cancelled it for safety. Send /pay again.",
      );
      return;
    }

    if (!(await isChatAdmin(ctx, payment.chatId, ctx.from.id))) {
      await ctx.answerCallbackQuery({
        text: "Only group admins can confirm payments.",
        show_alert: true,
      });
      return;
    }

    const cents = usdToCents(payment.usdValue);
    const limits = checkLimits(cents, await getDailyTotalCents(payment.chatId));
    if (!limits.ok) {
      await ctx.answerCallbackQuery({ text: limits.reason, show_alert: true });
      return;
    }

    await addDailyCents(payment.chatId, cents);
    await updatePayment(id, { status: "pending" });
    await ctx.answerCallbackQuery({ text: "Confirmed ✓" });

    const amount = baseUnitsToTokenString(
      BigInt(payment.tokenAmount),
      payment.tokenDecimals,
    );
    await ctx.editMessageText(
      [
        "✅ <b>Payment confirmed</b>",
        "",
        `To: @${payment.recipientHandle}`,
        `Amount: <b>${amount} ${payment.tokenSymbol}</b> (≈ $${payment.usdValue})`,
        "",
        "The pay link appears here in the next build step.",
        "",
        "<i>Data by Coingecko API</i>",
      ].join("\n"),
      { parse_mode: "HTML" },
    );
  });
}
