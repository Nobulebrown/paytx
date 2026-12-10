# Payetx

**Pay your team on Solana without leaving Telegram.**

```
/pay @dev $200 SOL for bugfix
```

Payetx turns that one message into a preview, a one-tap payment link, and a verified receipt. Amounts are set in USD and converted to the token using live **CoinGecko API** prices. Payetx is non-custodial: it never holds keys or funds.

Built for the **Long Tail** Solana hackathon (Superteam × CoinGecko API), December 2026.

> Data by Coingecko API

- **Live bot:** [TODO: https://t.me/YourBotUsername]
- **Live site:** [TODO: https://your-deployment.vercel.app]
- **Demo video (under 3 min):** [TODO: link]
- **Track:** Consumer

![Payetx demo](public/demo.gif)

---

## The problem

Small web3 teams and hackathon collaborators struggle with quick payouts. When a dev finishes a $200 task, the team lead has to open a wallet, paste an address (hoping it's right), pick a token amount, approve the transaction, and then record it somewhere. Existing crypto-payroll tools are built for bigger teams and are heavy for micro-payments.

## What Payetx does

- **One-line payouts.** A manager types `/pay @dev $200 SOL for bugfix` in a Telegram group.
- **USD in, any allowed token out.** Payetx fetches the live CoinGecko price and calculates the exact token amount.
- **Preview before money moves.** A card shows the recipient (shortened address), USD value, token amount, rate, memo and a 10-minute quote timer, with Confirm and Cancel buttons.
- **One-tap payment.** Payetx posts a Solana Action link and QR code. Tapping it opens the wallet with everything filled in.
- **Verified receipts.** Payetx marks a payout as paid only after it confirms the onchain transaction matches what was requested, then edits the original message and DMs the recipient.
- **Token safety check.** For long-tail tokens, CoinGecko onchain data (liquidity, pool age, activity) is checked and a warning is shown before payment.
- **Reports.** `/history` and `/report` summarize payouts in USD.

## Commands

| Command | Where | What it does |
|---|---|---|
| `/start`, `/help` | Anywhere | Short explainer with examples |
| `/register` | DM with the bot | Saves your wallet address (with a confirmation step) |
| `/pay @user 100 USDC for bugfix` | Group | Creates a payment in tokens |
| `/pay @user $50 SOL` | Group | Creates a payment in USD, converted at the live rate |
| `/history` | Group | Recent payouts |
| `/report` | Group | USD totals from stored payouts |
| `/cancel` | Group | Cancels your pending payment |

---

## How it works

```
Dev ── /register (DM) ──► wallet saved against Telegram ID

Manager ── /pay @dev $200 SOL ──► parse + validate
                                   │
                                   ├─► CoinGecko price → token amount
                                   ├─► safety check (non-allowlisted tokens)
                                   └─► preview card [Confirm] [Cancel]
                                              │
                                  Confirm ─► payment stored (quote locked 10 min)
                                              │
                                  pay link + QR posted in chat
                                              │
Payer opens link ─► Action GET (metadata) ─► Action POST (payer pubkey)
                                              │
                      server builds tx from the stored record only
                                              │
                                  payer signs in wallet
                                              │
              server finds tx by reference key ─► verifies destination, mint,
              amount, memo ─► marks paid ─► message edited + recipient DM
```

The full flow diagram is in [`docs/flow.md`](docs/flow.md), and the file layout is in [`structure.md`](structure.md).

---

## How Coingecko API is used

CoinGecko data is central to Payetx: without it the bot can't turn "$200" into a correct token amount or warn about risky tokens. All calls are made **server-side** with the key in the `x-cg-pro-api-key` header against the Pro base URL (`https://pro-api.coingecko.com/api/v3`).

| Use | Endpoint type | Why |
|---|---|---|
| USD → token amount for SOL, USDC, USDT | Simple price | Live rate for every payout; stored with the payment as an audit trail |
| USD → token amount for long-tail Solana tokens | Onchain token price by mint address | Lets teams pay in any Solana token, not just majors |
| Token safety check | Onchain token and pool data | Liquidity, pool age and activity drive a warning or block before money moves |
| Reports | Prices stored at payment time | `/report` shows the USD value actually paid, not today's value |

Design choices:

- **Quote locking.** The price used is saved with the payment and expires after 10 minutes. The transaction is built from the stored amount, so the rate can't change between preview and payment.
- **Fail closed.** If CoinGecko is unavailable, the bot says so and creates no payment. It never guesses a price.
- **Short server-side cache** per token to stay within rate limits.
- **Key safety.** The key is never sent to the browser or logged.
- **Attribution.** "Data by Coingecko API" appears on preview cards, receipts, reports and the landing page.

## How Solana is used

- **Solana Actions / Blinks.** `/actions.json` and `/api/actions/pay` follow the Actions spec (GET returns metadata, POST returns a transaction for the wallet to sign, with CORS on Action routes).
- **SOL and SPL token transfers.** Payetx builds the transfer, and adds a create-token-account instruction when the recipient doesn't have one yet.
- **Memo program.** Each payout carries a short, sanitized memo (e.g. "bugfix"). The preview warns that memos are public onchain.
- **Reference keys.** Each payment gets a unique reference public key added to the transaction. Payetx uses it to locate the transaction onchain.
- **Onchain verification.** Before marking a payment paid, the server fetches the confirmed transaction and checks the destination, mint, amount and memo.
- **Non-custodial.** The payer signs in their own wallet (e.g. Phantom). Payetx never sees a private key.

---

## Getting started

### Prerequisites

- Node.js 20 or newer
- A Telegram bot token from [@BotFather](https://t.me/BotFather)
- A CoinGecko API key (claim one via the hackathon access form on Superteam Earn)
- A Solana RPC URL (Helius, QuickNode or similar)
- An [Upstash Redis](https://upstash.com) database (free tier is enough)
- A Solana wallet with a small balance for testing (e.g. Phantom)

### Install

```bash
git clone [TODO: repo URL]
cd Payetx
npm install
cp .env.example .env.local
```

### Configure

Fill in `.env.local`. **Never commit real keys.** Only `.env.example` (placeholders) is in the repo.

| Variable | Description |
|---|---|
| `COINGECKO_API_KEY` | CoinGecko API key (server-side only) |
| `COINGECKO_BASE_URL` | Defaults to `https://pro-api.coingecko.com/api/v3` |
| `TELEGRAM_BOT_TOKEN` | Token from BotFather |
| `TELEGRAM_WEBHOOK_SECRET` | Any long random string; Telegram sends it back on every webhook call |
| `TELEGRAM_BOT_USERNAME` | Your bot's username |
| `SOLANA_RPC_URL` | RPC endpoint |
| `SOLANA_CLUSTER` | `mainnet-beta` (default) or `devnet` |
| `UPSTASH_REDIS_REST_URL` | Upstash REST URL |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash REST token |
| `APP_URL` | Public URL of the deployment (used for Action links) |
| `QUOTE_TTL_SECONDS` | Quote lifetime, default 600 |
| `MAX_PAYMENT_USD` | Per-payment cap, default 100 |
| `DAILY_CAP_USD` | Per-chat daily cap, default 500 |
| `MIN_PAYMENT_USD` | Minimum payment, default 1 |

Check your setup:

```bash
npm run check-env
```

### Run locally

Telegram needs a public HTTPS URL to reach your webhook, so use a tunnel (for example ngrok or Cloudflare Tunnel) and set `APP_URL` to the tunnel URL.

```bash
npm run dev
npm run set-webhook   # registers the webhook with your secret token
```

### Deploy (Vercel)

1. Import the repo into Vercel.
2. Add every variable from the table above in the project's environment settings.
3. Deploy, then run `npm run set-webhook` with `APP_URL` set to the production URL.

### Run the tests

```bash
npm test
```

Tests cover command parsing, USD-to-token math, onchain verification, tampered Action requests, expiry, caps, admin checks and unknown-token handling.

---

## Try it (for judges)

You can test Payetx with the live bot, or run your own copy using the steps above.

**With the live bot** (use small amounts; payments are real onchain transactions on mainnet):

1. Open [TODO: bot link] in Telegram.
2. **Recipient:** In a DM with the bot, send `/register` and paste a Solana address. Tap **Confirm**.
3. **Manager:** Join the test group [TODO: invite link] (or add the bot to your own group and make it an admin).
4. In the group, send `/pay @recipient $1 SOL for test`.
5. Check the preview card: USD value, token amount, rate, shortened recipient address and the "Data by Coingecko API" line. Tap **Confirm**.
6. Open the pay link on your phone (or scan the QR) and approve in your wallet.
7. Watch the message change to **Paid ✓** with an explorer link, and the recipient receives a DM.
8. Try `/report` to see the USD summary.

**Things worth trying:**

- Wait for the quote to expire and use **Refresh quote**.
- Try a non-allowlisted token to see the safety warning.
- Try `/pay` as a non-admin to see it refused.

---

## Security

- **Non-custodial.** No private keys or funds are ever held by Payetx.
- **Webhook protection.** The Telegram webhook is registered with a secret token and requests without it are rejected.
- **Server-trusted values only.** The Action POST accepts a payment ID and payer public key. Amount, recipient and token come from the stored record.
- **Quote expiry and single use.** Expired, cancelled or already-paid payments are rejected.
- **Identity bound to Telegram IDs.** Wallets are tied to numeric user IDs, not @handles, so a reassigned username can't redirect funds. Registration happens in DM, and wallet changes trigger a notice.
- **Authorization.** Only group admins or an allowlist can create payments, and only the creator can confirm a preview.
- **Token allowlist.** Symbols resolve only to hardcoded mints (SOL, USDC, USDT). Anything else requires a full mint address and passes the safety check with an explicit warning.
- **Limits.** Per-payment cap, per-day cap, minimum amount and rate limiting.
- **Verified before "paid".** Status flips only after the confirmed transaction's destination, mint, amount and memo match.
- **Input hygiene.** Strict validation on every command and route; memos are length-limited and stripped of control characters.
- **Secrets.** Keys live only in environment variables, never in the repo, the client bundle or logs. CI runs a secret scan.

Found an issue? Please open a GitHub issue or contact [TODO: contact].

## Known limitations

- Telegram only for now. Slack support is not included in this build.
- Payments are direct wallet-to-wallet transfers. There is no escrow program yet.
- Prices are quotes: the amount is fixed at confirmation time and is not re-priced during the 10-minute window.
- Memos are public onchain.

## Roadmap

- Onchain escrow (`/escrow @dev $200 SOL`) with release and refund
- Slack bot
- CSV export for bookkeeping
- Batch payouts to multiple recipients

---

## Tech stack

Next.js (App Router) · TypeScript · grammY · @solana/web3.js · @solana/spl-token · @solana/actions · Upstash Redis · zod · Vercel

## Credits

- Market data: **Data by Coingecko API**
- Built for the Long Tail hackathon by Superteam and CoinGecko API

## License

[TODO: choose a license, e.g. MIT]
