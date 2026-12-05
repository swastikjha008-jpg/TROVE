"use client";

import Link from "next/link";
import { ArrowLeft, ExternalLink, Maximize, Share2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Network, Price } from "@/components/brand/marks";
import { ActivityFeed } from "@/components/marketplace/activity";
import { CatalogCheckout } from "@/components/live/catalog-checkout";
import { Artwork, Favorite, NFTGrid } from "@/components/marketplace/cards";
import { purchaseNFT, useDemo } from "@/components/state/demo";
import { Dialog } from "@/components/ui/dialog";
import { demoAddress, marketplace, shortAddress, type NFT, type TransactionState } from "@/lib/data/market";

function Transaction({ nft, kind, onClose }: { nft: NFT; kind: "buy" | "offer"; onClose: () => void }) {
  const { preferences, setWalletOpen } = useDemo();
  const [amount, setAmount] = useState("");
  const [status, setStatus] = useState<TransactionState>("idle");
  const [decline, setDecline] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (status !== "pending") return;
    const timer = window.setTimeout(() => {
      if (decline || (kind === "buy" && !purchaseNFT(nft))) {
        setStatus("rejected");
        setMessage(decline ? "You rejected the simulation." : "This listing is unavailable or your demo balance is too low.");
      } else {
        setStatus("success");
        setMessage(kind === "buy" ? "Artwork added to your demo collection." : "Your demo offer was simulated successfully.");
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [status, decline, kind, nft]);
  const confirm = (event: FormEvent) => {
    event.preventDefault();
    if (!preferences.wallet) { onClose(); setWalletOpen(true); return; }
    if (kind === "offer" && (!Number.isFinite(Number(amount)) || Number(amount) <= 0 || Number(amount) > preferences.wallet.balance)) {
      setMessage("Enter an offer within your demo balance.");
      return;
    }
    setMessage("");
    setStatus("pending");
  };
  return <Dialog title={kind === "buy" ? "Simulate purchase" : "Simulate an offer"} onClose={onClose}>
    <Network label="Ethereum Sepolia · Demo"/>
    <p>No blockchain transaction will be executed. This action uses your demo wallet and balance.</p>
    {status === "success" || status === "rejected" ? <><p role="status" className={status === "success" ? "positive" : "negative"}>{message}</p><button className="button primary" type="button" onClick={onClose}>Done</button></> :
      <form className="form-stack" onSubmit={confirm}>
        {kind === "buy" ? <Price value={nft.price}/> : <label>Offer in ETH<input required min="0.0001" step="0.0001" type="number" value={amount} onChange={(event) => setAmount(event.target.value)}/></label>}
        {preferences.wallet && <label className="check"><input type="checkbox" checked={decline} onChange={(event) => setDecline(event.target.checked)}/> Simulate rejection</label>}
        {message && <p role="alert" className="negative">{message}</p>}
        <button className="button primary" disabled={status === "pending"}>{status === "pending" ? "Simulating…" : preferences.wallet ? "Confirm simulation" : "Connect demo wallet"}</button>
      </form>}
  </Dialog>;
}

export function NFTDetail({ id, initial }: { id: string; initial?: NFT }) {
  const { preferences, notify } = useDemo();
  const initialNFT = initial ?? preferences.created.find((item) => item.id === id);
  const acquired = preferences.collected.includes(id);
  const nft = initialNFT && acquired ? { ...initialNFT, owner: demoAddress, listed: false } : initialNFT;
  const [preview, setPreview] = useState(false);
  const [transaction, setTransaction] = useState<"buy" | "offer" | null>(null);
  if (!nft) return <div className="shell page empty"><h1>Artwork unavailable</h1><p>Demo mints are stored in the browser where they were created.</p><Link className="button primary" href="/explore">Explore marketplace</Link></div>;
  const collection = marketplace.collection(nft.collection);
  const more = marketplace.items(nft.collection).filter((item) => item.id !== nft.id).slice(0, 4);
  return <div className="shell page">
    <Link className="text-link back-link" href="/explore"><ArrowLeft size={17}/> Explore</Link>
    <div className="detail-grid">
      <div><div className="artwork detail-art"><Artwork nft={nft} eager/><button type="button" className="icon-button full-preview" aria-label="Fullscreen artwork preview" onClick={() => setPreview(true)}><Maximize size={19}/></button></div>
        <details><summary>Artwork metadata</summary><dl className="metadata"><dt>Medium</dt><dd>{nft.category}</dd><dt>Artwork ID</dt><dd>{nft.id}</dd>{nft.source === "supplied-archive" ? <><dt>Source</dt><dd>Supplied artwork archive</dd></> : <><dt>Edition</dt><dd>{nft.traits.find((trait) => trait.type === "Edition")?.value ?? "1 of 1"}</dd></>}</dl></details>
        <details><summary>Contract and token</summary><dl className="metadata"><dt>Network</dt><dd>Ethereum Sepolia</dd><dt>Token standard</dt><dd>ERC-721</dd><dt>Contract</dt><dd>Demo only</dd><dt>Demo token ID</dt><dd>{nft.id}</dd></dl></details>
      </div>
      <div className="detail-copy">
        <div className="detail-top">{collection ? <Link className="text-link" href={"/collections/" + collection.slug}>{collection.name} <ExternalLink size={14}/></Link> : <span className="eyebrow">Independent</span>}<div className="actions"><Favorite nft={nft}/><button type="button" className="icon-button" aria-label="Copy artwork link" onClick={async () => { try { await navigator.clipboard.writeText(window.location.href); notify("Artwork link copied."); } catch { notify("Clipboard unavailable."); } }}><Share2 size={17}/></button></div></div>
        <h1>{nft.name}</h1>
        <dl className="stats"><div><dt>Created by</dt><dd>{nft.creator.name}</dd></div><div><dt>Demo owner</dt><dd className="mono" title={nft.owner}>{shortAddress(nft.owner)}</dd></div></dl>
        {initial && <CatalogCheckout key={id} nft={initial}/>}
        <details className="listing-panel"><summary>Demo purchase options</summary><p className="muted">Simulated listing</p>
          <div className="listing-price">{nft.listed ? <Price value={nft.price}/> : "Unlisted"}</div>
          <div className="actions"><button className="button ghost" type="button" disabled={!nft.listed || nft.owner === demoAddress} onClick={() => setTransaction("buy")}>Simulate purchase</button><button className="button ghost" type="button" disabled={nft.owner === demoAddress} onClick={() => setTransaction("offer")}>Simulate offer</button></div>
        </details>
        <h2>About this artwork</h2><p className="muted">{nft.description}</p>
        <h2>Properties</h2>
        {nft.traits.length ? <dl className="traits">{nft.traits.map((trait, index) => <div key={trait.type + index}><dt>{trait.type}</dt><dd>{trait.value}</dd><small>{trait.rarity}% rarity</small></div>)}</dl> : <p className="muted">No properties added.</p>}
      </div>
    </div>
    <section className="section compact"><div className="section-heading"><h2>Demo ownership history</h2></div><div className="history-row"><span>Current owner</span><span className="mono">{shortAddress(nft.owner)}</span></div>{nft.creator.address && nft.creator.address !== nft.owner && <div className="history-row"><span>Original creator</span><span className="mono">{shortAddress(nft.creator.address)}</span></div>}</section>
    <section className="section compact"><div className="section-heading"><h2>Demo marketplace activity</h2></div><ActivityFeed nftId={id} filters={false}/></section>
    {more.length > 0 && <section className="section compact"><div className="section-heading"><h2>More from this collection</h2></div><NFTGrid items={more}/></section>}
    {preview && <Dialog title={nft.name} onClose={() => setPreview(false)} wide><div className="artwork modal-art"><Artwork nft={nft} eager/></div></Dialog>}
    {transaction && <Transaction nft={initialNFT ?? nft} kind={transaction} onClose={() => setTransaction(null)}/>}
  </div>;
}
