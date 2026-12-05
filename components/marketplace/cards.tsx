"use client";

import Image from "next/image";
import Link from "next/link";
import { Heart, ScanLine } from "lucide-react";
import { useState } from "react";
import { Price } from "@/components/brand/marks";
import { toggleFavorite, useDemo } from "@/components/state/demo";
import { Dialog } from "@/components/ui/dialog";
import { marketplace, type NFT } from "@/lib/data/market";

export function Artwork({ nft, eager = false }: { nft: NFT; eager?: boolean }) {
  return <Image src={nft.art} alt={nft.alt} fill unoptimized sizes="(max-width: 600px) 100vw, (max-width: 1050px) 50vw, 33vw" loading={eager ? "eager" : "lazy"}/>;
}

export function Favorite({ nft }: { nft: NFT }) {
  const { preferences } = useDemo();
  const active = preferences.favorites.includes(nft.id);
  return <button type="button" className={active ? "icon-button favorite active" : "icon-button favorite"} aria-pressed={active}
    aria-label={(active ? "Remove from favorites: " : "Favorite: ") + nft.name} onClick={() => toggleFavorite(nft.id)}>
    <Heart size={17} fill={active ? "currentColor" : "none"}/>
  </button>;
}

export function NFTCard({ nft: original }: { nft: NFT }) {
  const { preferences } = useDemo();
  const nft = preferences.collected.includes(original.id) ? { ...original, listed: false } : original;
  const [preview, setPreview] = useState(false);
  const href = "/nft/" + nft.id;
  return <article className="nft-card">
    <div className="card-media">
      <Link href={href} className="artwork" aria-label={"View " + nft.name}><Artwork nft={nft}/></Link>
      <Favorite nft={nft}/>
      <button type="button" className="button quick-view" aria-label={"Quick view " + nft.name} onClick={() => setPreview(true)}><ScanLine size={15}/> Quick view</button>
    </div>
    <div className="card-copy">
      <span className="muted">{marketplace.collection(nft.collection)?.name ?? "Independent"}</span>
      <Link href={href} className="card-title">{nft.name}</Link>
      <div className="card-price">{nft.listed ? <Price value={nft.price}/> : <span className="muted">Unlisted</span>}</div>
    </div>
    {preview && <Dialog title={nft.name} onClose={() => setPreview(false)} wide>
      <div className="artwork modal-art"><Artwork nft={nft} eager/></div>
      <div className="preview-bottom">{nft.listed && <Price value={nft.price}/>}<Link href={href} className="button primary" onClick={() => setPreview(false)}>View artwork</Link></div>
    </Dialog>}
  </article>;
}

export function NFTGrid({ items, spacious = false }: { items: NFT[]; spacious?: boolean }) {
  return <div className={spacious ? "nft-grid spacious" : "nft-grid"}>{items.map((nft) => <NFTCard key={nft.id} nft={nft}/>)}</div>;
}

export function CollectionNFTGrid({ slug, items }: { slug: string; items: NFT[] }) {
  const { preferences } = useDemo();
  return <NFTGrid items={[...preferences.created.filter((item) => item.collection === slug), ...items]}/>;
}
