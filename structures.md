# Paytx: Project Structure

*Long Tail Solana Hackathon (Superteam × CoinGecko API). Deadline: 15 Dec 2026, 23:59 UTC.*
*"Paytx" is the working name. Rename in `package.json`, the README, the landing page and the bot display name if it changes.*

Stack: **Next.js (App Router) + TypeScript**, **grammY**, **@solana/web3.js**, **@solana/spl-token**, **@solana/actions**, **Upstash Redis**, **zod**, deployed on **Vercel**.

---

## 1. Directory tree

```
paytx/
├── .env.example                  # placeholders only, never real keys
├── .gitignore                    # must include .env*, !.env.example
├── .github/
│   └── workflows/
│       └── ci.yml                # lint, typecheck, tests, secret scan (gitleaks)
├── README.md                     # judge-facing (see section 8)
├── package.json
├── package-lock.json             # committed, versions pinned
├── tsconfig.json
├── next.config.ts
├── vitest.config.ts
├── public/
│   ├── logo.svg
│   ├── og-image.png
│   └── demo.gif                  # short clip for README and landing page
├── scripts/
│   ├── set-webhook.ts            # registers Telegram webhook + secret_token
│   └── check-env.ts              # fails fast if an env var is missing
├── docs/
│   ├── flow.md                   # control-flow diagram for the README
│   └── demo-script.md            # <3 min video outline
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx              # landing page (includes "Data by Coingecko API")
│   │   ├── actions.json/
│   │   │   └── route.ts          # Solana Actions rules file (+ CORS)
│   │   └── api/
│   │       ├── telegram/
│   │       │   └── route.ts      # bot webhook (verifies secret header)
│   │       ├── actions/
│   │       │   └── pay/
│   │       │       └── route.ts  # GET metadata, POST build tx, OPTIONS (CORS)
│   │       └── health/
│   │           └── route.ts
│   ├── bot/
│   │   ├── index.ts              # grammY instance, middleware wiring
│   │   ├── parser.ts             # strict /pay parsing (zod)
│   │   ├── commands/
│   │   │   ├── start.ts
│   │   │   ├── help.ts
│   │   │   ├── register.ts       # DM-only wallet registration
│   │   │   ├── pay.ts            # quote → safety check → preview card
│   │   │   ├── history.ts
│   │   │   ├── report.ts
│   │   │   └── cancel.ts
│   │   ├── callbacks/
│   │   │   ├── confirmWallet.ts
│   │   │   ├── confirmPayment.ts # creator-only; creates the pay link + QR
│   │   │   ├── cancelPayment.ts
│   │   │   └── refreshQuote.ts
│   │   ├── middleware/
│   │   │   ├── trackHandle.ts    # keeps handle → telegramId index fresh
│   │   │   ├── adminOnly.ts      # only chat admins / allowlist may /pay
│   │   │   └── rateLimit.ts
│   │   └── messages/             # all user-facing text lives here
│   │       ├── previewCard.ts
│   │       ├── receipt.ts
│   │       ├── report.ts
│   │       └── errors.ts
│   ├── lib/
│   │   ├── config.ts             # zod-validated env, single source of truth
│   │   ├── logger.ts             # logs IDs/statuses only, never secrets
│   │   ├── coingecko/
│   │   │   ├── client.ts         # fetch wrapper, x-cg-pro-api-key, server-side only
│   │   │   ├── prices.ts         # USD → token price (majors + onchain long-tail)
│   │   │   ├── safety.ts         # liquidity / pool age / activity checks
│   │   │   └── types.ts
│   │   ├── solana/
│   │   │   ├── connection.ts     # RPC connection (key from env)
│   │   │   ├── tokens.ts         # hardcoded mint allowlist (SOL, USDC, USDT)
│   │   │   ├── address.ts        # validate + shorten addresses (first/last 4)
│   │   │   ├── buildPaymentTx.ts # transfer + optional ATA create + memo + reference
│   │   │   └── verifyPayment.ts  # fetch parsed tx, check dest, mint, amount, memo
│   │   ├── payments/
│   │   │   ├── service.ts        # create, lock quote, status transitions
│   │   │   ├── amounts.ts        # USD → base units (BigInt, no floats)
│   │   │   └── confirm.ts        # find signature by reference, mark paid once
│   │   ├── store/
│   │   │   ├── redis.ts          # Upstash client
│   │   │   ├── users.ts          # user:{id}, handle:{name}
│   │   │   ├── payments.ts       # payment:{id}, ref:{pubkey}
│   │   │   └── chatSettings.ts   # chat:{id}:settings (caps, admins)
│   │   └── security/
│   │       ├── validation.ts     # shared zod schemas
│   │       ├── limits.ts         # per-payment / per-day caps, min amount
│   │       ├── sanitize.ts       # memo cleanup (length, control chars)
│   │       └── cors.ts           # CORS headers for Action routes only
│   └── types/
│       └── index.ts
└── tests/
    ├── parser.test.ts
    ├── amounts.test.ts
    ├── verifyPayment.test.ts
    ├── actionsRoute.test.ts      # tampered request must be rejected
    └── security.test.ts          # caps, expiry, non-admin, unknown token
```

---

## 2. Routes

| Route | Methods | Purpose |
|---|---|---|
| `/` | GET | Landing page: what it does, "Open in Telegram", security notes, attribution |
| `/api/telegram` | POST | Bot webhook; rejects requests without the correct `X-Telegram-Bot-Api-Secret-Token` |
| `/actions.json` | GET, OPTIONS | Maps URLs to Action endpoints (Solana Actions requirement) |
| `/api/actions/pay?id=…` | GET, POST, OPTIONS | GET returns Action metadata; POST returns the base64 transaction built from the stored payment only |
| `/api/health` | GET | Uptime check |

---

## 3. Data model (Redis keys)

| Key | Value |
|---|---|
| `user:{telegramId}` | handle, wallet address, wallet updatedAt |
| `handle:{lowercaseHandle}` | telegramId |
| `payment:{id}` | creatorId, chatId, recipientId, recipient wallet, optional payer wallet, token mint, decimals, token amount (base units, string), USD value, price used, memo, reference pubkey, status (`pending` / `paid` / `expired` / `cancelled`), expiresAt, signature |
| `ref:{referencePubkey}` | payment id |
| `chat:{chatId}:settings` | allowed admins, per-payment cap, daily cap |

Store token amounts as strings in base units and convert with `BigInt`. Never use floats for money.

---

## 4. Environment variables (`.env.example`)

```
# CoinGecko (server-side only; never NEXT_PUBLIC_)
COINGECKO_API_KEY=
COINGECKO_BASE_URL=https://pro-api.coingecko.com/api/v3

# Telegram
TELEGRAM_BOT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=
TELEGRAM_BOT_USERNAME=

# Solana
SOLANA_RPC_URL=
SOLANA_CLUSTER=mainnet-beta

# Upstash Redis
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=

# App
APP_URL=https://your-deployment.vercel.app
QUOTE_TTL_SECONDS=600
MAX_PAYMENT_USD=100
DAILY_CAP_USD=500
MIN_PAYMENT_USD=1
```

All variables are validated in `src/lib/config.ts`. The app must refuse to start if one is missing.

---

## 5. Request flows mapped to files

**Register (DM)**
`bot/commands/register.ts` → `lib/solana/address.ts` (validate) → `bot/callbacks/confirmWallet.ts` → `lib/store/users.ts`

**Create a payment (group)**
`bot/commands/pay.ts` → `bot/parser.ts` → `bot/middleware/adminOnly.ts` → `lib/store/users.ts` (resolve recipient) → `lib/coingecko/prices.ts` (quote) → `lib/payments/amounts.ts` (convert) → `lib/coingecko/safety.ts` (long-tail only) → `lib/security/limits.ts` → `bot/messages/previewCard.ts`

**Confirm and share link**
`bot/callbacks/confirmPayment.ts` → `lib/payments/service.ts` (save `pending`, lock quote) → link + QR in the same message

**Pay**
`app/api/actions/pay/route.ts` GET (metadata) → POST (load stored payment, check status/expiry/payer) → `lib/solana/buildPaymentTx.ts` → wallet signs

**Confirm onchain**
`lib/payments/confirm.ts` (find signature by reference) → `lib/solana/verifyPayment.ts` (check destination, mint, amount, memo) → mark `paid` once → edit group message + DM recipient

**Report**
`bot/commands/history.ts` / `report.ts` → `lib/store/payments.ts` → `bot/messages/report.ts`

---

## 6. Security checks mapped to files

| Check | Where |
|---|---|
| Webhook secret header | `app/api/telegram/route.ts` |
| Action POST uses stored values only | `app/api/actions/pay/route.ts`, `lib/payments/service.ts` |
| Quote expiry, single-use status | `lib/payments/service.ts` |
| Optional payer-wallet binding | `app/api/actions/pay/route.ts` |
| Wallets bound to Telegram IDs, not handles | `lib/store/users.ts` |
| DM-only registration + wallet-change notice | `bot/commands/register.ts` |
| Admin/allowlist-only `/pay` | `bot/middleware/adminOnly.ts` |
| Mint allowlist, full mint required for others | `lib/solana/tokens.ts`, `bot/parser.ts` |
| Long-tail token safety check | `lib/coingecko/safety.ts` |
| Caps, minimum, rate limits | `lib/security/limits.ts`, `bot/middleware/rateLimit.ts` |
| Verify onchain before marking paid | `lib/solana/verifyPayment.ts` |
| Memo sanitization and public-memo warning | `lib/security/sanitize.ts`, `bot/messages/previewCard.ts` |
| Input validation everywhere | `lib/security/validation.ts` |
| CORS on Action routes only | `lib/security/cors.ts` |
| No secrets in logs or client bundle | `lib/logger.ts`, `lib/config.ts` |
| Secret scanning | `.github/workflows/ci.yml` |

---

## 7. Conventions

- **Server-only secrets.** CoinGecko, RPC, bot token and Redis credentials are read only in server code via `lib/config.ts`.
- **Never trust the client.** The Action POST accepts a payment ID and payer pubkey and nothing else.
- **Fail closed.** If CoinGecko or RPC fails, return a friendly error and create no payment.
- **Money math.** Base units as `BigInt`, USD as integer cents or a decimal library; round in one place (`amounts.ts`).
- **One message, many states.** Edit the original bot message as status changes instead of posting new ones.
- **Copy in one place.** All user-facing text lives in `bot/messages/` for consistent tone and easy review.
- **Attribution.** "Data by Coingecko API" appears in `previewCard.ts`, `receipt.ts`, `report.ts` and the landing page.
- **Logging.** Log payment IDs and statuses only.

---

## 8. README outline (for judges)

1. What it is (one paragraph + GIF)
2. Live demo and bot links
3. How it works (diagram from `docs/flow.md`)
4. **How Coingecko API is used**
5. **How Solana is used**
6. Setup: prerequisites, install, env vars (`.env.example`), run locally, set the webhook
7. Security notes (non-custodial, key handling)
8. How a judge can test it
9. Attribution: "Data by Coingecko API"

---

## 9. Build order → files (6-day plan)

| Day | Date | Files to focus on |
|---|---|---|
| 1 | Wed 9 Dec | `app/api/telegram/route.ts`, `bot/index.ts`, `commands/start.ts`, `commands/register.ts`, `callbacks/confirmWallet.ts`, `lib/config.ts`, `lib/store/*` |
| 2 | Thu 10 Dec | `app/actions.json/route.ts`, `app/api/actions/pay/route.ts`, `lib/solana/buildPaymentTx.ts`, `lib/security/cors.ts` |
| 3 | Fri 11 Dec | `lib/coingecko/*`, `lib/payments/amounts.ts`, `lib/solana/tokens.ts`, `bot/parser.ts`, `commands/pay.ts`, `messages/previewCard.ts`, `callbacks/confirmPayment.ts` |
| 4 | Sat 12 Dec | `lib/solana/verifyPayment.ts`, `lib/payments/confirm.ts`, `lib/coingecko/safety.ts`, `lib/security/limits.ts`, `middleware/*` |
| 5 | Sun 13 Dec | `commands/history.ts`, `commands/report.ts`, `messages/errors.ts`, `app/page.tsx`, `tests/*` |
| 6 | Mon 14 Dec | `README.md`, `.env.example`, `docs/*`, CI secret scan, final deploy, demo video, X post, submit on Earn |
| Buffer | Tue 15 Dec | Fixes only. Deadline 23:59 UTC. |

---

## 10. Out of scope (only if everything above is done)

`/escrow` with an onchain program, Slack support, CSV export, multi-recipient batch payments.
