"use client";

import React, { useState } from "react";
import { ArrowRight, Check, Copy, ShieldCheck, Sparkles, Terminal, Wallet } from "lucide-react";
import Image from "next/image";
import { MotionConfig, motion, AnimatePresence, type Variants } from "framer-motion";

type StepKey = "register" | "pay" | "approve";

const STEPS: Record<
  StepKey,
  {
    label: string;
    command: string;
    summary: string;
    detail: string;
    badge: string;
  }
> = {
  register: {
    label: "1. Register",
    command: "/register",
    summary: "Teammates save their Solana public key once in a private DM.",
    detail: "Stored cleanly in Upstash Redis with @handle lookup—no custody of private keys.",
    badge: "DM Only • Wallet Saved",
  },
  pay: {
    label: "2. Quote & Link",
    command: "/pay @dev $50 SOL fix auth bug",
    summary: "Fetches a live USD-to-SOL quote and creates a time-bounded payment link.",
    detail: "Uses live CoinGecko pricing, BigInt lamport math, and a unique reference key.",
    badge: "Live Quote • Pending",
  },
  approve: {
    label: "3. Wallet Sign",
    command: "POST /api/actions/pay?id=...",
    summary: "Payer reviews the exact SOL transfer + memo and signs in their own wallet.",
    detail: "Non-custodial Solana Action payload ready for on-chain confirmation.",
    badge: "Non-Custodial • Action Ready",
  },
};

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const },
  },
};

export default function PayetxLandingPage() {
  const [activeStep, setActiveStep] = useState<StepKey>("pay");
  const [copied, setCopied] = useState(false);

  const current = STEPS[activeStep];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(current.command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-hidden bg-slate-950 text-slate-100 selection:bg-emerald-400/20 selection:text-emerald-200">
        {/* Subtle ambient glow (restrained, non-intrusive) */}
        <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          <motion.div
            aria-hidden="true"
            animate={{ opacity: [0.22, 0.34, 0.22], scale: [1, 1.04, 1] }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
            className="absolute -top-32 left-1/2 h-80 w-[42rem] -translate-x-1/2 rounded-full bg-emerald-500/15 blur-3xl"
          />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(148,163,184,0.08),transparent_55%)]" />
        </div>

        {/* Header */}
        <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <a href="#" className="flex items-center gap-2.5 font-semibold tracking-tight text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
              <Wallet className="h-4 w-4" />
            </span>
            <span>Payetx</span>
          </a>

          <nav className="hidden items-center gap-7 text-sm text-slate-400 md:flex">
            <a href="#preview" className="transition-colors hover:text-white">
              Preview
            </a>
            <a href="#flow" className="transition-colors hover:text-white">
              How it works
            </a>
            <a href="#commands" className="transition-colors hover:text-white">
              Commands
            </a>
            <a href="#security" className="transition-colors hover:text-white">
              Non-custodial
            </a>
          </nav>

          <a
            href="#flow"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-sm font-medium text-white transition hover:border-emerald-400/40 hover:bg-white/10 active:scale-[0.98]"
          >
            <span>See Flow</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </header>

        {/* Hero */}
        <main className="mx-auto max-w-6xl px-6 pt-10 pb-20 md:pt-16">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <motion.div
              initial="hidden"
              animate="visible"
              variants={{
                hidden: {},
                visible: { transition: { staggerChildren: 0.07 } },
              }}
              className="space-y-6 lg:col-span-6"
            >
              <motion.div
                variants={fadeUp}
                className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>Telegram Bot • Solana Actions & Blinks</span>
              </motion.div>

              <motion.h1
                variants={fadeUp}
                className="text-4xl font-semibold tracking-tight text-white sm:text-5xl"
              >
                Send Solana payouts from Telegram without holding funds.
              </motion.h1>

              <motion.p variants={fadeUp} className="max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
                Turn USD bounties and team payouts into live SOL quotes and signable Solana Action
                links in seconds. Teammates register once; payers approve directly in their wallet.
              </motion.p>

              <motion.div variants={fadeUp} className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#flow"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300 active:scale-[0.98]"
                >
                  <span>Explore /pay Flow</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href="#commands"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-5 py-3 text-sm font-medium text-slate-200 transition hover:border-slate-700 hover:bg-slate-900 active:scale-[0.98]"
                >
                  <Terminal className="h-4 w-4 text-slate-400" />
                  <span>Bot Commands</span>
                </a>
              </motion.div>

              <motion.p variants={fadeUp} className="text-xs text-slate-500">
                Live USD conversion powered by CoinGecko • Quotes expire automatically for price safety.
              </motion.p>
            </motion.div>

            {/* Interactive Preview Card */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6"
            >
              <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 shadow-2xl backdrop-blur-sm sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
                  <div className="flex gap-1.5" role="tablist" aria-label="Payetx workflow steps">
                    {(Object.keys(STEPS) as StepKey[]).map((key) => {
                      const active = key === activeStep;
                      return (
                        <button
                          key={key}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setActiveStep(key)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                            active
                              ? "bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/40"
                              : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-200"
                          }`}
                        >
                          {STEPS[key].label}
                        </button>
                      );
                    })}
                  </div>
                  <span className="rounded-md bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300">
                    {current.badge}
                  </span>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeStep}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className="space-y-4"
                  >
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/90 px-4 py-3 font-mono text-xs sm:text-sm">
                      <span className="truncate text-emerald-300">{current.command}</span>
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 transition hover:border-slate-700 hover:text-white"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="rounded-xl border border-slate-800/90 bg-slate-950/50 p-4">
                      <p className="text-sm font-medium text-white">{current.summary}</p>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                        {current.detail}
                      </p>

                      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-3 text-xs">
                        <div>
                          <span className="block text-[11px] text-slate-500">Amount</span>
                          <span className="font-medium text-slate-200">$50.00 USD</span>
                        </div>
                        <div>
                          <span className="block text-[11px] text-slate-500">Asset</span>
                          <span className="font-medium text-slate-200">Native SOL</span>
                        </div>
                        <div>
                          <span className="block text-[11px] text-slate-500">Custody</span>
                          <span className="font-medium text-emerald-300">Self-Sign</span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>
          </div>

          {/* Product Preview / Image Showcase */}
          <section id="preview" aria-label="Payetx product preview" className="mt-24 scroll-mt-12">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              variants={fadeUp}
              className="mx-auto max-w-4xl"
            >
              <div className="mb-6 text-center">
                <span className="text-xs font-medium tracking-wider text-emerald-400 uppercase">
                  In Action
                </span>
                <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  From Telegram command to wallet approval
                </h2>
                <p className="mx-auto mt-2 max-w-xl text-sm text-slate-400">
                  Preview the payout summary right in chat and sign the Solana Action in one tap.
                </p>
              </div>

              {/* Browser / App Frame */}
              <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 shadow-2xl">
                {/* Window Top Bar */}
                <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    @Payetxbot • Solana Action Preview
                  </span>
                  <span className="w-8" />
                </div>

                {/* Image Container (16:9 aspect ratio) */}
                <div className="relative aspect-[16/9] w-full bg-slate-950">
                  <Image
                    src="/payetx-logo.png"
                    alt="Payetx Telegram bot payment confirmation and Solana Blink card"
                    fill
                    priority={false}
                    className="object-cover"
                    sizes="(max-width: 896px) 100vw, 896px"
                  />
                </div>
              </div>
            </motion.div>
          </section>

          {/* How It Works */}
          <section id="flow" className="mt-24 scroll-mt-12">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.25 }}
              variants={fadeUp}
              className="max-w-2xl"
            >
              <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Built for fast chat-to-chain payouts
              </h2>
              <p className="mt-2 text-sm text-slate-400 sm:text-base">
                Keep coordination inside Telegram while transaction signing stays safely in the payer&apos;s wallet.
              </p>
            </motion.div>

            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              variants={{
                hidden: {},
                visible: { transition: { staggerChildren: 0.08 } },
              }}
              className="mt-8 grid gap-4 md:grid-cols-3"
            >
              {[
                {
                  title: "Wallet Lookup by @Handle",
                  body: "Users register once in a private DM so group payouts target verified public keys without pasting long addresses in chat.",
                },
                {
                  title: "Time-Bounded SOL Quotes",
                  body: "USD amounts convert using live CoinGecko prices into exact lamports with a short expiry window before execution.",
                },
                {
                  title: "Solana Actions & Memos",
                  body: "Generates a clean Action/Blink transaction payload with a unique reference key and optional public memo.",
                },
              ].map((item) => (
                <motion.div
                  key={item.title}
                  variants={fadeUp}
                  className="rounded-2xl border border-slate-800/90 bg-slate-900/50 p-6 transition hover:border-slate-700 hover:bg-slate-900/80"
                >
                  <h3 className="text-base font-semibold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{item.body}</p>
                </motion.div>
              ))}
            </motion.div>
          </section>

          {/* Commands & Non-Custodial Note */}
          <section id="commands" className="mt-20 grid gap-6 scroll-mt-12 lg:grid-cols-12">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.25 }}
              variants={fadeUp}
              className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 lg:col-span-7"
            >
              <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
                <Sparkles className="h-4 w-4 text-emerald-400" />
                <span>Core Bot Commands</span>
              </div>
              <dl className="divide-y divide-slate-800/80 text-sm">
                <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center">
                  <dt className="font-mono text-emerald-300">/register</dt>
                  <dd className="text-slate-400">Save or update your Solana wallet in DM</dd>
                </div>
                <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center">
                  <dt className="font-mono text-emerald-300">/wallet</dt>
                  <dd className="text-slate-400">View your currently saved payout address</dd>
                </div>
                <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center">
                  <dt className="font-mono text-emerald-300">/pay @user $50 SOL memo</dt>
                  <dd className="text-slate-400">Quote USD in SOL and generate a payment Action</dd>
                </div>
                <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center">
                  <dt className="font-mono text-emerald-300">/help</dt>
                  <dd className="text-slate-400">Show command syntax and usage tips</dd>
                </div>
              </dl>
            </motion.div>

            <motion.div
              id="security"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.25 }}
              variants={fadeUp}
              className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/60 p-6 scroll-mt-12 lg:col-span-5"
            >
              <div>
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>Non-Custodial by Design</span>
                </div>
                <p className="text-sm leading-relaxed text-slate-400">
                  Payetx never requests seed phrases or private keys. The backend prepares unsigned
                  Solana transfer instructions and tracks payment records in Redis while your wallet
                  stays in control of signing and broadcasting.
                </p>
              </div>

              <div className="mt-6 rounded-xl border border-emerald-400/20 bg-emerald-500/5 p-3.5 text-xs text-emerald-200/90">
                Tip: Always double-check recipient address, SOL amount, and quote freshness before
                approving in your wallet.
              </div>
            </motion.div>
          </section>
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-900 py-8 text-center text-xs text-slate-500">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 sm:flex-row">
            <span>Payetx • Solana Telegram Payouts &amp; Actions</span>
            <span>Price data by CoinGecko API</span>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}