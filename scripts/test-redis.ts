import { getUsdPrice } from "../src/lib/coingecko/prices";

async function main() {
  const firstSol = await getUsdPrice("SOL");
  const secondSol = await getUsdPrice("sol");
  const usdc = await getUsdPrice("USDC");

  console.log("SOL quote #1:", firstSol);
  console.log("SOL quote #2:", secondSol);
  console.log("Cache hit check (same fetchedAt):", firstSol.fetchedAt === secondSol.fetchedAt);
  console.log("USDC quote:", usdc);

  // Optional: test an onchain SPL mint (e.g., JUP or BONK on Solana)
  // const onchain = await getUsdPrice("JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN");
  // console.log("Onchain token quote:", onchain);

  // Verify invalid token input fails closed
  try {
    await getUsdPrice("NOT_A_VALID_TOKEN");
    throw new Error("Expected invalid token to throw");
  } catch (err) {
    console.log("Invalid token rejected as expected:", (err as Error).message);
  }
}

main().catch((err) => {
  console.error("Price test failed:", err);
  process.exit(1);
});