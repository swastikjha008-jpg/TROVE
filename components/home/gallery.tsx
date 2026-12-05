"use client";

import { useState } from "react";
import { NFTGrid } from "@/components/marketplace/cards";
import { categories, featuredCollections, marketplace, nfts } from "@/lib/data/market";

export function HomeGallery() {
  const [category, setCategory] = useState("All");
  const selected = category === "All" ? featuredCollections.flatMap((collection) => marketplace.items(collection.slug).slice(0, 2)) :
    nfts.filter((nft) => nft.category === category).sort((a, b) => b.added - a.added).slice(0, 8);
  return <>
    <div className="pills" role="group" aria-label="Artwork categories">{["All", ...categories].map((item) => <button type="button" key={item} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}</div>
    <NFTGrid items={selected}/>
  </>;
}
