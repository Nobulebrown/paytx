import { Bot, InlineKeyboard, type Context } from "grammy";
import { PublicKey } from "@solana/web3.js";
import { getTelegramConfig } from "../lib/config";
import { registerPayHandlers } from "./commands/pay";
import {
  clearPendingWallet,
  consumeAwaitingWallet,
  getPendingWallet,
  getUser,
  saveWallet,
  setAwaitingWallet,
  setPendingWallet,
  trackHandle,
} from "../lib/users/store";

/**
 * Payetx Telegram bot.
 * Created lazily so importing this file never throws when env vars are missing.
 */

let bot: Bot | null = null;

export function getBot(): Bot {
  if (bot) return bot;

  const { TELEGRAM_BOT_TOKEN } = getTelegramConfig();
  const b = new Bot(TELEGRAM_BOT_TOKEN);
  registerHandlers(b);

  bot = b;
  return b;
}

// ---------------------------------------------------------------- helpers

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

type ParsedWallet =
  | { ok: true; address: string }
  | { ok: false; reason: string };

/** Accept only a valid, on-curve Solana address (a normal wallet). */
function parseWallet(input: string): ParsedWallet {
  const text = input.trim();

  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(text)) {
    return { ok: false, reason: "That doesn't look like a Solana address." };
  }

  try {
    const key = new PublicKey(text);
    if (!PublicKey.isOnCurve(key.toBytes())) {
      return {
        ok: false,
        reason:
          "That address isn't a regular wallet address (it may be a token account or program). Please send your wallet address from Phantom.",
      };
    }
    return { ok: true, address: key.toBase58() };
  } catch {
    return { ok: false, reason: "That doesn't look like a valid Solana address." };
  }
}

const START_TEXT = [
  "<b>Payetx</b>: pay your team on Solana without leaving Telegram.",
  "",
  "<b>Teammates:</b> DM me /register to save your wallet address once.",
  "<b>Team leads:</b> in your group, type something like:",
  "<code>/pay @dev $50 SOL for bugfix</code>",
  "",
  "Prices come from CoinGecko, and you always approve the payment in your own wallet. Payetx never holds your funds.",
  "",
  "Need the full list? Send /help.",
  "",
  "<i>Data by Coingecko API</i>",
].join("\n");

const HELP_TEXT = [
  "<b>Payetx commands</b>",
  "",
  "/register: save your wallet (DM only)",
  "/wallet: see which wallet you've saved (DM only)",
  "/pay @user $50 SOL: create a payment (groups)",
  "/history: recent payouts",
  "/report: payout totals in USD",
  "/help: show this message",
].join("\n");

// ---------------------------------------------------------------- handlers

function registerHandlers(b: Bot) {
  // Keep the @handle -> user ID index fresh. Never block the bot if it fails.
  b.use(async (ctx, next) => {
    try {
      if (ctx.from && !ctx.from.is_bot) {
        await trackHandle(ctx.from.id, ctx.from.username);
      }
    } catch (err) {
      console.error(
        "trackHandle failed:",
        err instanceof Error ? err.message : "unknown error",
      );
    }
    await next();
  });

  b.command("start", (ctx) => ctx.reply(START_TEXT, { parse_mode: "HTML" }));
  b.command("help", (ctx) => ctx.reply(HELP_TEXT, { parse_mode: "HTML" }));

  b.command("register", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;

    // Wallets are only registered in a private chat, never in a group.
    if (ctx.chat.type !== "private") {
      const { TELEGRAM_BOT_USERNAME } = getTelegramConfig();
      await ctx.reply(
        `To keep your wallet details private, register in a DM with me: https://t.me/${TELEGRAM_BOT_USERNAME}`,
      );
      return;
    }

    const arg = ctx.match.trim();
    if (arg) {
      await handleAddress(ctx, arg);
      return;
    }

    await setAwaitingWallet(userId);
    await ctx.reply(
      "Send me your Solana wallet address (the one you receive payments on, for example from Phantom).",
    );
  });

  b.command("wallet", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId || ctx.chat.type !== "private") return;

    const user = await getUser(userId);
    if (!user?.wallet) {
      await ctx.reply("You haven't saved a wallet yet. Send /register to add one.");
      return;
    }
    await ctx.reply(`Your saved wallet: <code>${user.wallet}</code>`, {
      parse_mode: "HTML",
    });
  });
  registerPayHandlers(b);

  // Plain text in a DM: treat it as an address if we asked for one.
  b.on("message:text", async (ctx) => {
    if (ctx.chat.type !== "private") return;
    const text = ctx.message.text;
    if (text.startsWith("/")) {
        await ctx.reply("That command is not available")
        return;
    }

    const userId = ctx.from.id;
    if (await consumeAwaitingWallet(userId)) {
      await handleAddress(ctx, text);
      return;
    }

    await ctx.reply("I'm not sure what you mean. Send /help to see what I can do.");
  });

  // Confirm / cancel buttons
  b.callbackQuery("wallet:confirm", async (ctx) => {
    const userId = ctx.from.id;
    const pending = await getPendingWallet(userId);

    if (!pending) {
      await ctx.answerCallbackQuery({
        text: "This request expired. Please run /register again.",
        show_alert: true,
      });
      return;
    }

    const { previousWallet } = await saveWallet(
      userId,
      ctx.from.username,
      pending,
    );
    await clearPendingWallet(userId);
    await ctx.answerCallbackQuery({ text: "Wallet saved ✓" });

    let message = `✅ Wallet saved: <code>${short(pending)}</code>\n\nTeam leads can now pay you with @${
      ctx.from.username ?? "your-username"
    }.`;
    if (previousWallet && previousWallet !== pending) {
      message += `\n\n⚠️ This replaced your previous wallet (<code>${short(
        previousWallet,
      )}</code>). If you didn't do this, contact your team lead.`;
    }
    if (!ctx.from.username) {
      message +=
        "\n\nYou don't have a Telegram username yet. Set one in Telegram settings so teammates can pay you by @handle.";
    }

    await ctx.editMessageText(message, { parse_mode: "HTML" });
  });

  b.callbackQuery("wallet:cancel", async (ctx) => {
    await clearPendingWallet(ctx.from.id);
    await ctx.answerCallbackQuery({ text: "Cancelled" });
    await ctx.editMessageText("Cancelled. Send /register whenever you're ready.");
  });

  b.catch((err) => {
    console.error(
      "Bot error:",
      err.error instanceof Error ? err.error.message : "unknown error",
    );
  });
}

async function handleAddress(ctx: Context, input: string) {
  const userId = ctx.from?.id;
  if (!userId) return;

  const parsed = parseWallet(input);
  if (!parsed.ok) {
    // Let them just paste a corrected address without re-running /register.
    await setAwaitingWallet(userId);
    await ctx.reply(`${parsed.reason}\n\nPlease paste a valid Solana wallet address.`);
    return;
  }

  await setPendingWallet(userId, parsed.address);

  const keyboard = new InlineKeyboard()
    .text("✅ Confirm", "wallet:confirm")
    .text("✖ Cancel", "wallet:cancel");

  await ctx.reply(
    [
      "Please check this is your wallet address:",
      "",
      `<code>${parsed.address}</code>`,
      "",
      `(${short(parsed.address)})`,
      "",
      "Payments to you will be sent here. Confirm?",
    ].join("\n"),
    { parse_mode: "HTML", reply_markup: keyboard },
  );
}