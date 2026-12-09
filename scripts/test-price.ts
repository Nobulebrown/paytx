import {
  getUsdPriceByMint,
  getUsdPriceForSymbol,
} from "../src/lib/coingecko/prices";

// Run with:
//   npx tsx --env-file=.env.local scripts/test-price.ts

async function main() {
  console.log("SOL  (simple): ", await getUsdPriceForSymbol("SOL"));
  console.log("USDC (simple): ", await getUsdPriceForSymbol("USDC"));
  console.log(
    "SOL  (onchain):",
    await getUsdPriceByMint("So11111111111111111111111111111111111111112"),
  );
}

main().catch((err) => {
  console.error("Failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
