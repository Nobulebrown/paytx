import { timingSafeEqual } from "node:crypto";
import { webhookCallback } from "grammy";
import { getBot } from "../../../src/bot";
import { getTelegramConfig } from "../../../src/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function POST(req: Request): Promise<Response> {
  const { TELEGRAM_WEBHOOK_SECRET } = getTelegramConfig();

  // Telegram sends the secret_token we registered in this header.
  // Anything without it is not from Telegram, so reject it before parsing.
  const received = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!safeEqual(received, TELEGRAM_WEBHOOK_SECRET)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const handle = webhookCallback(getBot(), "std/http");
  return handle(req);
}