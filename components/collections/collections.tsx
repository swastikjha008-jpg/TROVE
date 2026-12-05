"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState, useRef } from "react";
import { Price } from "@/components/brand/marks";
import { collections, featuredCollections, marketplace } from "@/lib/data/market";

/* Split-panel artwork, cross-fade and slide navigation adapted from 21st.dev's Elegant Carousel. */
export function FeaturedCarousel() {
  const [index, setIndex] = useState(0);
  const touch = useRef<number | null>(null);
  const reduced = useReducedMotion();
  const slide = featuredCollections[index];
  const go = (step: number) => setIndex((current) => (current + step + featuredCollections.length) % featuredCollections.length);
  return <div className="carousel" role="region" aria-roledescription="carousel" aria-label="Featured collections"
    onTouchStart={(event) => { touch.current = event.touches[0].clientX; }}
    onTouchEnd={(event) => { if (touch.current === null) return; const distance = event.changedTouches[0].clientX - touch.current; if (Math.abs(distance) > 60) go(distance < 0 ? 1 : -1); touch.current = null; }}>
    <div className="carousel-inner">
      <div className="carousel-copy">
        <motion.div key={slide.slug} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .25 }} aria-live="polite">
          <p className="eyebrow" style={{ color: slide.accent }}>{slide.creator.name}</p>
          <h3>{slide.name}</h3>
          <p className="muted">{slide.description}</p>
          <Link className="text-link" href={"/collections/" + slide.slug}>View collection <ArrowUpRight size={16}/></Link>
        </motion.div>
        <div className="carousel-controls"><button type="button" className="icon-button" aria-label="Previous collection" onClick={() => go(-1)}><ArrowLeft size={19}/></button>
          <button type="button" className="icon-button" aria-label="Next collection" onClick={() => go(1)}><ArrowRight size={19}/></button></div>
      </div>
      <div className="carousel-art">
        {featuredCollections.map((collection, pos) => <div key={collection.slug} className={index === pos ? "carousel-slide shown" : "carousel-slide"} aria-hidden={index !== pos}>
          <Image src={collection.cover} alt={collection.alt} fill unoptimized sizes="(max-width: 700px) 100vw, 55vw"/>
        </div>)}
      </div>
    </div>
    <div className="carousel-tabs">{featuredCollections.map((collection, pos) =>
      <button key={collection.slug} type="button" aria-pressed={pos === index} onClick={() => setIndex(pos)}>{collection.name}</button>)}</div>
  </div>;
}

export function CollectionGrid() {
  const [sort, setSort] = useState("Trending");
  const sorted = [...collections].sort((a, b) => sort === "Newest" ? b.added - a.added : b.volume - a.volume);
  return <>
    <div className="collection-toolbar"><select aria-label="Sort collections" value={sort} onChange={(event) => setSort(event.target.value)}><option>Trending</option><option>Newest</option></select></div>
    <div className="collection-grid">{sorted.map((collection) => <Link href={"/collections/" + collection.slug} key={collection.slug} className="collection-card">
      <div className="collection-image"><Image src={collection.cover} alt={collection.alt} fill unoptimized sizes="(max-width: 700px) 100vw, 50vw"/></div>
      <div className="collection-copy"><div className="collection-avatar"><Image src={collection.avatar} alt={collection.avatarAlt} width={52} height={52}/></div>
        <div className="collection-heading"><h2>{collection.name}</h2><ArrowUpRight size={20}/></div>
        <p className="muted">By {collection.creator.name} · {marketplace.items(collection.slug).length} works</p>
        <p>{collection.description}</p><dl className="stats"><div><dt>Floor</dt><dd><Price value={collection.floor}/></dd></div><div><dt>Demo volume</dt><dd><Price value={collection.volume}/></dd></div></dl>
      </div></Link>)}</div>
  </>;
}
