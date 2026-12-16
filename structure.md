1. ## Product summary
Paytx lets a team lead pay a teammate on Solana without leaving Telegram.
/pay @dev $100 USDC for bugfix → preview card → Confirm → one-tap payment in
Phantom → "Paid ✓" with receipt.
What makes it more than a tip bot (and keeps CoinGecko core to the product):
USD-denominated payouts in any token. The manager says "$200 in SOL" (or any
allowed token) and Paytx uses the live CoinGecko price to compute the exact token
amount.
Token safety check before paying. For long-tail tokens, CoinGecko onchain data
(liquidity, pool age, activity) is used to warn before money moves.
Price-transparent receipts. Every payout records the USD value, token amount and
rate at the time of payment, which powers /report .
Non-custodial by design: Paytx never holds keys or funds. The payer always signs in their
own wallet.

2. ## Architecture and stack
Stack
Next.js (App Router) + TypeScript, deployed on Vercel: one repo for the bot
webhook, Actions API and landing page
grammY for the Telegram bot
@solana/web3.js, @solana/spl-token, @solana/actions
Upstash Redis for storage (plus @upstash/ratelimit)
zod for input validation
Solana RPC (Helius or QuickNode free tier), key kept server-side
CoinGecko API (Pro base URL, x-cg-pro-api-key header), called server-side only

Route layout
Requirement How Paytx meets it
Works end to end; a judge can run it from the
README
Public repo, step-by-step README,
.env.example , a hosted live bot + landing
page, and a seeded test group guide
README has "How Coingecko API is used"
and "How Solana is used"
Dedicated sections (outline in section 9)
.env.example with no real keys Committed; real keys only in Vercel env vars
Attribution wherever data shows "Data by Coingecko API" on every preview
card, receipt, report and the landing page
Demo video under 3 minutes, viewable by
anyone with the link
Unlisted YouTube/Loom link, tested in a
logged-out window
Post on X tagging @coingecko_api and
@superteam
Draft in section 9
No leaked API keys (disqualifying) Server-side only, secret scanning, key
rotation plan (section 5)
Submit on Superteam Earn by the deadline Submit by 14 Dec, leave 15 Dec as buffer only
2 / 10
Data model (Redis)
user:{telegramId} → handle, wallet address, wallet updated-at
handle:{lowercaseHandle} → telegramId (refreshed whenever the bot sees the
user)
payment:{id} → creatorId, chatId, recipientId, recipient wallet, payer wallet
(optional), token mint, token decimals, token amount (base units), USD value, price
used, memo, reference pubkey, status ( pending / paid / expired / cancelled ),
expiresAt, signature
ref:{referencePubkey} → payment id
chat:{chatId}:settings → admins allowed, per-payment and daily caps
4. Control flow
1. Onboard (DM). A dev opens a DM with the bot, sends /register , pastes their wallet
address, sees the shortened address (first and last 4 characters) and taps Confirm.
The record is stored against their Telegram numeric ID.
2. Create (group). The manager sends /pay @dev $200 SOL for bugfix . The bot
parses it with a strict zod schema and checks the sender is allowed to create
payments in this chat.
3. Resolve. The bot maps @dev to a user ID and wallet. If the dev isn't registered, the bot
replies with a one-tap "Ask @dev to register" message.
4. Quote. The bot fetches the CoinGecko price, converts USD to token amount using the
token's decimals, and rounds safely.
Route Purpose
POST /api/telegram Bot webhook (verifies Telegram secret header)
GET/OPTIONS /actions.json Maps URLs to Action endpoints (Actions spec
requirement)
GET/POST /api/actions/pay?id=… Action metadata (GET) and transaction builder
(POST)
GET /api/health Uptime check
/ Landing page: what it is, how to add the bot, demo,
attribution