import { getAppConfig, getTelegramConfig } from "../src/lib/config";

type TelegramResponse = {
  ok: boolean;
  description?: string;
  result?: Record<string, unknown>;
};

async function telegram(
  token: string,
  method: string,
  body?: Record<string, unknown>,
): Promise<TelegramResponse> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  return (await res.json()) as TelegramResponse;
}

async function main() {
  const { TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET } = getTelegramConfig();

  if (process.argv.includes("--info")) {
    const info = await telegram(TELEGRAM_BOT_TOKEN, "getWebhookInfo");
    const r = info.result ?? {};
    console.log("Webhook URL:     ", r.url || "(not set)");
    console.log("Pending updates: ", r.pending_update_count);
    console.log("Last error:      ", r.last_error_message ?? "none");
    return;
  }

  const { APP_URL } = getAppConfig();
  const url = `${APP_URL.replace(/\/$/, "")}/api/telegram`;

  if (!url.startsWith("https://")) {
    throw new Error("APP_URL must be a public https:// URL for Telegram webhooks");
  }

  const result = await telegram(TELEGRAM_BOT_TOKEN, "setWebhook", {
    url,
    secret_token: TELEGRAM_WEBHOOK_SECRET,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: true,
  });

  if (!result.ok) {
    throw new Error(`Telegram refused the webhook: ${result.description}`);
  }

  console.log("Webhook set:", url);
}

main().catch((err) => {
  console.error("Failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});