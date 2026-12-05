"use client";

import { useEffect, useState, type ReactNode } from "react";
import { formatEther, getAddress, type Hex } from "viem";
import { z } from "zod";
import type { ListingDto } from "@trove/shared";
import { Network } from "@/components/brand/marks";
import { Dialog } from "@/components/ui/dialog";
import { api, ListingChangedError, preparePurchase, purchaseFinality, PurchaseVerificationError, submitPurchase, verifyPurchase, type PreparedPurchase } from "@/lib/live/client";
import { type useTestnetWallet } from "./wallet-session";

const address = z.string().regex(/^0x[0-9a-f]{40}$/i).transform((value) => getAddress(value));
const uint = z.string().regex(/^\d{1,78}$/).transform((value) => BigInt(value));
const pendingSchema = z.object({
  chainId: z.number(),
  id: z.string(),
  hash: z.custom<Hex>((value) => typeof value === "string" && /^0x[0-9a-f]{64}$/i.test(value)),
  intent: z.object({
    buyer: address, marketplace: address, collection: address, seller: address,
    tokenId: uint, listingId: uint, amount: uint,
  }),
});
type Pending = z.output<typeof pendingSchema>;
type Verified = Awaited<ReturnType<typeof verifyPurchase>>;
type Progress = { receipt: Verified; finalized: boolean; indexed: boolean };

function save(key: string, pending: Pending | null) {
  try {
    if (pending) sessionStorage.setItem(key, JSON.stringify(pending, (_, value) => typeof value === "bigint" ? String(value) : value));
    else sessionStorage.removeItem(key);
  } catch {}
}

export function usePurchase(scope: string, wallet: ReturnType<typeof useTestnetWallet>) {
  const { config, connected, selectedWallet, run, setError, refreshData } = wallet;
  const key = "trove-purchase:" + scope;
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [status, setStatus] = useState("");
  const [preview, setPreview] = useState<{ listing: ListingDto; purchase: PreparedPurchase;
    provider: typeof selectedWallet; account: typeof connected } | null>(null);
  const review = preview && preview.provider === selectedWallet && preview.purchase.config === config &&
    preview.account === connected && preview.purchase.buyer === connected?.walletAddress &&
    connected.chainId === config?.chainId ? preview : null;

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const stored = pendingSchema.safeParse(JSON.parse(sessionStorage.getItem(key) ?? "null"));
        if (stored.success) setPending(stored.data);
      } catch {}
      setReady(true);
    });
    return () => { active = false; };
  }, [key]);

  useEffect(() => {
    if (!pending || !config || pending.chainId !== config.chainId ||
        pending.intent.marketplace.toLowerCase() !== config.marketplace?.toLowerCase()) return;
    if (progress?.indexed && progress.finalized) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      try {
        if (!progress) {
          let latestHash = pending.hash;
          const receipt = await verifyPurchase(config, pending.intent, pending.hash, (hash) => {
            if (!active) return;
            latestHash = hash;
            save(key, { ...pending, hash });
            setStatus("Replacement transaction submitted.");
          }).catch((cause: unknown) => {
            if (active && latestHash !== pending.hash && !(cause instanceof PurchaseVerificationError)) {
              setPending({ ...pending, hash: latestHash });
            }
            throw cause;
          });
          if (!active) return;
          const mined = { ...pending, hash: receipt.hash };
          save(key, mined);
          setPending(mined);
          setProgress({ receipt, finalized: false, indexed: false });
          setStatus("");
          refreshData();
          return;
        }

        const [finality, indexed] = await Promise.all([
          progress.finalized ? "finalized" : purchaseFinality(config, progress.receipt),
          progress.indexed ? true : api.blockchain.transaction(pending.hash).then((result) => result.status === "indexed").catch(() => false),
        ]);
        if (!active) return;
        if (finality === "orphaned") {
          setProgress(null);
          setStatus("The purchase block was reorganized. Checking the transaction again.");
          refreshData();
          return;
        }
        if (indexed !== progress.indexed || (finality === "finalized") !== progress.finalized) {
          setProgress({ ...progress, indexed, finalized: finality === "finalized" });
          if (indexed !== progress.indexed) refreshData();
          return;
        }
      } catch (cause) {
        if (!active) return;
        if (cause instanceof PurchaseVerificationError) {
          save(key, null);
          setPending(null);
          setProgress(null);
          setError(cause.message);
          return;
        }
        setStatus("Transaction status is temporarily unavailable. TROVE will check again.");
      }
      timer = setTimeout(check, progress ? 8_000 : 12_000);
    };
    queueMicrotask(() => { if (active) void check(); });
    return () => { active = false; clearTimeout(timer); };
  }, [config, key, pending, progress, setError, refreshData]);

  const openReview = (listing: ListingDto, refresh: () => void) => run(async () => {
    if (!ready || pending && !progress || !config || !connected || !selectedWallet) return;
    try {
      const purchase = await preparePurchase(config, selectedWallet, connected, listing);
      setPreview({ listing, purchase, provider: selectedWallet, account: connected });
    } catch (cause) {
      if (cause instanceof ListingChangedError) refresh();
      throw cause;
    }
  });

  const confirm = (refresh: () => void) => run(async () => {
    if (!review || !selectedWallet || !connected || !config || pending && !progress) return;
    try {
      // Re-simulate and validate the price, balance and account immediately before sending.
      const purchase = await preparePurchase(config, selectedWallet, connected, review.listing);
      if (purchase.fee > review.purchase.fee) {
        setPreview({ ...review, purchase });
        throw new Error("The estimated network fee increased. Review the new total.");
      }
      wallet.setNotice("Confirm in Wallet");
      const hash = await submitPurchase(purchase, selectedWallet);
      const { buyer, marketplace, collection, tokenId, listingId, seller, amount } = purchase;
      const record = { id: review.listing.id, chainId: config.chainId, hash,
        intent: { buyer, marketplace, collection, tokenId, listingId, seller, amount } };
      save(key, record);
      setProgress(null);
      setStatus("");
      setPending(record);
      setPreview(null);
      wallet.setNotice("");
    } catch (cause) {
      wallet.setNotice("");
      if (cause instanceof ListingChangedError) {
        setPreview(null);
        refresh();
      }
      throw cause;
    }
  });

  const close = () => { setPreview(null); setError(""); };
  return { ready, pending, progress, status, review, openReview, confirm, close, error: wallet.error };
}

export function PurchaseReview({ state, wallet, name, artwork, refresh }: {
  state: ReturnType<typeof usePurchase>; wallet: ReturnType<typeof useTestnetWallet>;
  name: string; artwork: ReactNode; refresh: () => void;
}) {
  if (!state.review) return null;
  const { amount, fee, buyer, config } = state.review.purchase;
  return <Dialog title={"Buy " + name} onClose={() => { if (!wallet.busy) state.close(); }}>
    <Network label={config.chainId === 11155111 ? "Ethereum Sepolia" : "Anvil local testnet"}/>
    <div className="modal-art">{artwork}</div>
    <dl className="metadata">
      <dt>Listing price</dt><dd>{formatEther(amount)} ETH</dd>
      <dt>Estimated network fee</dt><dd>{formatEther(fee)} ETH</dd>
      <dt>Estimated total</dt><dd>{formatEther(amount + fee)} ETH</dd>
      <dt>Buyer</dt><dd className="mono" style={{ overflowWrap: "anywhere" }}>{buyer}</dd>
    </dl>
    <button type="button" className="button primary" disabled={wallet.busy} onClick={() => state.confirm(refresh)}>
      {wallet.busy ? "Confirm in Wallet" : "Confirm purchase"}
    </button>
    {state.error && <p className="negative" role="alert">{state.error}</p>}
  </Dialog>;
}

export function PurchaseStatus({ state }: { state: ReturnType<typeof usePurchase> }) {
  const { pending, progress, status } = state;
  if (!pending) return null;
  return <div role="status" className="muted" style={{ overflowWrap: "anywhere" }}>
    <p>{progress ? progress.finalized && progress.indexed ? "Purchase finalized and indexed" :
      progress.indexed ? "Purchase Successful · awaiting finality" : "Purchase Successful · indexing" : "Purchase Pending"}</p>
    {pending.chainId === 11155111
      ? <a className="text-link" href={"https://sepolia.etherscan.io/tx/" + pending.hash} target="_blank" rel="noreferrer">{pending.hash}</a>
      : <span>{pending.hash}</span>}
    {status && <p>{status}</p>}
  </div>;
}

