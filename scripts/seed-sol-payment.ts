import { Keypair, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { getUsdPrice } from "../src/lib/coingecko/prices";
import { savePayment, type PaymentRecord } from "../src/lib/payments/store";

async function main() {
  const recipientWallet = process.env.TEST_RECIPIENT_WALLET?.trim();
  if (!recipientWallet) {
    throw new Error("Missing TEST_RECIPIENT_WALLET in .env.local");
  }

  const usdAmount = "1";
  const quote = await getUsdPrice("SOL");
  const solAmount = Number(usdAmount) / Number(quote.usdPrice);
  const lamports = Math.max(1, Math.round(solAmount * LAMPORTS_PER_SOL));
  const referencePubkey = Keypair.generate().publicKey.toBase58();

  const record: PaymentRecord = {
    id: "test-sol-1",
    recipientWallet,
    tokenMint: "So11111111111111111111111111111111111111112",
    tokenSymbol: "SOL",
    tokenDecimals: 9,
    amountBaseUnits: String(lamports),
    usdValue: usdAmount,
    priceUsed: quote.usdPrice,
    memo: "paytx day2 sol test",
    referencePubkey,
    status: "pending",
    expiresAt: Date.now() + 10 * 60 * 1000,
    createdAt: Date.now(),
  };

  await savePayment(record);
  console.log("Seeded payment:", record);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});