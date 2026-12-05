"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatEther } from "viem";
import type { ListingDto } from "@trove/shared";
import { EthMark, Network } from "@/components/brand/marks";
import { Artwork } from "@/components/marketplace/cards";
import { useTestnetWallet, WalletPicker } from "./wallet-session";
import { PurchaseReview, PurchaseStatus, usePurchase } from "./purchase";
import { shortAddress, type NFT } from "@/lib/data/market";

type CatalogStatus = { publisher: string | null; owner: string | null; listing: ListingDto | null; error?: string };

export function CatalogCheckout({ nft }: { nft: NFT }) {
  const state = useTestnetWallet();
  const { connected, selectedWallet, config, busy, walletOpen, setWalletOpen, epoch, notice, error } = state;
  const purchase = usePurchase(nft.id, state);
  const [status, setStatus] = useState<CatalogStatus | null>(null);
  const [refresh, setRefresh] = useState(0);
  const refreshListing = () => setRefresh((previous) => previous + 1);
  const indexed = purchase.progress?.indexed;

  useEffect(() => {
    const abort = new AbortController();
    void fetch("/api/catalog/" + encodeURIComponent(nft.id), { signal: abort.signal, cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error);
        if (!abort.signal.aborted) setStatus(payload);
      })
      .catch((cause) => {
        if (!abort.signal.aborted) setStatus({ publisher: null, owner: null, listing: null, error: cause.message });
      });
    return () => abort.abort();
  }, [nft.id, epoch, refresh, indexed]);

  const listing = status?.listing;
  const isSeller = !!connected && listing?.sellerAddress.toLowerCase() === connected.walletAddress.toLowerCase();
  const canPublish = !!connected && status?.publisher?.toLowerCase() === connected.walletAddress.toLowerCase();
  const wrongNetwork = !!connected && connected.chainId !== 11155111;
  const purchased = !!purchase.progress && !!purchase.pending && (!listing || purchase.pending.id === listing.id);
  const pending = !!purchase.pending && !purchase.progress;
  const owner = purchased && (!indexed || listing) ? purchase.pending?.intent.buyer : status?.owner;
  const openWallet = () => { state.setError(""); setWalletOpen(true); };
  const unavailable = !!listing && (!listing.executable || config?.chainId !== listing.chainId);
  const insufficient = error.startsWith("Insufficient ETH") ||
    (!!listing && state.balanceWei !== null && state.balanceWei < BigInt(listing.priceWei));
  const buyLabel = pending ? "Purchase Pending" : !connected ? "Connect Wallet" :
    wrongNetwork ? "Switch to Sepolia" : isSeller ? "Switch to a Buyer Wallet" :
    unavailable ? "No Longer Available" : insufficient ? "Insufficient ETH" : busy ? "Checking purchase…" : "Buy Now";

  return <section className="listing-panel" aria-label="Sepolia listing">
    <Network label="Ethereum Sepolia"/>
    {connected && <p className="muted">{selectedWallet?.name} · {shortAddress(connected.walletAddress)}</p>}
    {state.balanceWei !== null && <p className="muted">{formatEther(state.balanceWei)} Sepolia ETH available</p>}
    {owner && <p className="muted">Sepolia owner · <span title={owner}>{shortAddress(owner)}</span></p>}
    {!status && <p className="muted" role="status">Checking Sepolia listings…</p>}
    {status?.error && <><p className="negative" role="alert">{status.error}</p>
      <button type="button" className="button ghost" onClick={refreshListing}>Retry listing</button></>}
    {status && !status.error && !listing && !purchased && <p className="muted">{!status.publisher
      ? "Sepolia catalog checkout is unavailable on this preview." : owner ? "No Longer Available" : "This catalog artwork is awaiting an on-chain listing."}</p>}
    {listing && !purchased && <><div className="listing-price"><span className="price"><EthMark/>{formatEther(BigInt(listing.priceWei))} ETH</span></div>
      <p className="muted">Seller · {shortAddress(listing.sellerAddress)}</p></>}
    <div className="actions">
      {listing && !purchased && <button type="button" className="button primary"
        disabled={busy || !purchase.ready || pending || (!!connected && !wrongNetwork && !isSeller && unavailable)}
        onClick={() => {
          if (!connected || isSeller && !wrongNetwork) openWallet();
          else if (wrongNetwork) state.switchChain();
          else purchase.openReview(listing, refreshListing);
        }}>{buyLabel}</button>}
      {status?.publisher && !isSeller && (!listing || connected) && <button type="button" className="button ghost" disabled={busy}
        onClick={openWallet}>{connected ? "Switch wallet" : "Connect Wallet"}</button>}
      {canPublish && !listing && !purchased && <Link className="button primary" href={"/testnet?publish=" + encodeURIComponent(nft.id)}>Publish on Sepolia</Link>}
      {status?.publisher && !canPublish && !listing && <Link className="text-link" href="/testnet">Browse active listings</Link>}
    </div>
    {isSeller && !purchased && <p className="muted">Select an authorized buyer account in {selectedWallet?.name}. If it stays on the seller, reconnect and grant access to the buyer account.</p>}
    {error && !walletOpen && !purchase.review && <p className="negative" role="alert">{error}</p>}
    {notice && <p role="status" className="muted" style={{ overflowWrap: "anywhere" }}>{notice}</p>}
    <PurchaseStatus state={purchase}/>
    {!walletOpen && <PurchaseReview state={purchase} wallet={state} name={nft.name}
      artwork={<div className="artwork"><Artwork nft={nft}/></div>} refresh={refreshListing}/>}
    <WalletPicker state={state} buyer={isSeller}/>
  </section>;
}
