import {
  ACTIONS_CORS_HEADERS,
  createPostResponse,
  type ActionGetResponse,
  type ActionPostRequest,
  type ActionPostResponse,
} from "@solana/actions";
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { getPaymentById } from "../../../../src/lib/payments/store";
import { getSolanaConfig } from "../../../../src/lib/config";

const MEMO_PROGRAM_ID = new PublicKey(
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
);
const NATIVE_SOL_MINT = "So11111111111111111111111111111111111111112";

function jsonError(message: string, status = 400) {
  return Response.json(
    { error: { message } },
    { status, headers: ACTIONS_CORS_HEADERS },
  );
}

function shortenAddress(addr: string): string {
  return addr.length > 8 ? `${addr.slice(0, 4)}...${addr.slice(-4)}` : addr;
}

function sanitizeMemo(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, 140);
  return cleaned.length > 0 ? cleaned : undefined;
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: ACTIONS_CORS_HEADERS,
  });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const paymentId = url.searchParams.get("id")?.trim() ?? "";
  const payment = await getPaymentById(paymentId);

  if (!payment) {
    return jsonError("Payment not found", 404);
  }

  const isExpired = Date.now() > payment.expiresAt;
  if (payment.status !== "pending" || isExpired) {
    const label =
      isExpired && payment.status === "pending"
        ? "Expired"
        : payment.status.toUpperCase();
    const expiredPayload: ActionGetResponse = {
      type: "action",
      icon: new URL("/globe.svg", url.origin).toString(),
      title: `Paytx — Payment ${label}`,
      description: `This payment link (${payment.id}) is ${label.toLowerCase()}. Data by Coingecko API.`,
      label,
      disabled: true,
    };
    return Response.json(expiredPayload, { headers: ACTIONS_CORS_HEADERS });
  }

  const solDisplay = (Number(payment.amountBaseUnits) / LAMPORTS_PER_SOL)
    .toFixed(6)
    .replace(/\.?0+$/, "");
  const memoText = sanitizeMemo(payment.memo);

  const payload: ActionGetResponse = {
    type: "action",
    icon: new URL("/globe.svg", url.origin).toString(),
    title: `Pay $${payment.usdValue} (${solDisplay} ${payment.tokenSymbol})`,
    description: [
      `Recipient: ${shortenAddress(payment.recipientWallet)}`,
      `Rate: 1 ${payment.tokenSymbol} = $${payment.priceUsed}`,
      memoText ? `Memo (public): ${memoText}` : undefined,
      "Non-custodial Solana payout • Data by Coingecko API",
    ]
      .filter(Boolean)
      .join(" • "),
    label: `Pay $${payment.usdValue}`,
    links: {
      actions: [
        {
          type: "transaction",
          label: `Pay ${solDisplay} ${payment.tokenSymbol}`,
          href: `/api/actions/pay?id=${encodeURIComponent(payment.id)}`,
        },
      ],
    },
  };

  return Response.json(payload, { headers: ACTIONS_CORS_HEADERS });
}

export async function POST(req: Request) {
  const url = new URL(req.url);
  const paymentId = url.searchParams.get("id")?.trim() ?? "";

  let body: ActionPostRequest;
  try {
    body = (await req.json()) as ActionPostRequest;
  } catch {
    return jsonError("Invalid JSON request body", 400);
  }

  if (!body?.account || typeof body.account !== "string") {
    return jsonError("Missing payer account public key", 400);
  }

  let payerPubkey: PublicKey;
  try {
    payerPubkey = new PublicKey(body.account);
  } catch {
    return jsonError("Invalid payer account public key", 400);
  }

  const payment = await getPaymentById(paymentId);
  if (!payment) {
    return jsonError("Payment not found", 404);
  }

  if (payment.status !== "pending") {
    return jsonError(`Payment is ${payment.status} and cannot be paid`, 409);
  }

  if (Date.now() > payment.expiresAt) {
    return jsonError("Payment quote has expired", 410);
  }

  if (payment.payerWallet) {
    try {
      const boundPayer = new PublicKey(payment.payerWallet);
      if (!boundPayer.equals(payerPubkey)) {
        return jsonError(
          "This payment link is restricted to a different payer wallet",
          403,
        );
      }
    } catch {
      return jsonError("Invalid bound payer wallet on payment record", 500);
    }
  }

  if (payment.tokenMint !== NATIVE_SOL_MINT) {
    return jsonError(
      "Day 2 endpoint currently supports native SOL payouts only",
      400,
    );
  }

  let recipientPubkey: PublicKey;
  let referencePubkey: PublicKey;
  try {
    recipientPubkey = new PublicKey(payment.recipientWallet);
    referencePubkey = new PublicKey(payment.referencePubkey);
  } catch {
    return jsonError("Payment record contains invalid Solana public keys", 500);
  }

  const lamports = BigInt(payment.amountBaseUnits);
  if (lamports <= BigInt(0) || lamports > BigInt(Number.MAX_SAFE_INTEGER)) {
    return jsonError("Invalid lamport amount on payment record", 500);
  }

  const { SOLANA_RPC_URL } = getSolanaConfig();
  const connection = new Connection(SOLANA_RPC_URL, "confirmed");

  const transferIx = SystemProgram.transfer({
    fromPubkey: payerPubkey,
    toPubkey: recipientPubkey,
    lamports: Number(lamports),
  });

  // Attach unique reference key as a non-signer, non-writable account so
  // we can look up and verify the transaction signature onchain later.
  transferIx.keys.push({
    pubkey: referencePubkey,
    isSigner: false,
    isWritable: false,
  });

  const tx = new Transaction();
  tx.add(transferIx);

  const safeMemo = sanitizeMemo(payment.memo);
  if (safeMemo) {
    tx.add(
      new TransactionInstruction({
        programId: MEMO_PROGRAM_ID,
        keys: [{ pubkey: payerPubkey, isSigner: true, isWritable: false }],
        data: Buffer.from(safeMemo, "utf8"),
      }),
    );
  }

  const latestBlockhash = await connection.getLatestBlockhash("confirmed");
  tx.feePayer = payerPubkey;
  tx.recentBlockhash = latestBlockhash.blockhash;
  tx.lastValidBlockHeight = latestBlockhash.lastValidBlockHeight;

  const postResponse: ActionPostResponse = await createPostResponse({
    fields: {
      type: "transaction",
      transaction: tx,
      message: `Confirm $${payment.usdValue} (${payment.tokenSymbol}) payout to ${shortenAddress(payment.recipientWallet)}`,
    },
  });

  return Response.json(postResponse, { headers: ACTIONS_CORS_HEADERS });
}
