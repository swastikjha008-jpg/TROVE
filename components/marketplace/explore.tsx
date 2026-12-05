"use client";

import { Grid2X2, Grid3X3, Search, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { useDemo } from "@/components/state/demo";
import { Dialog } from "@/components/ui/dialog";
import { NFTGrid } from "@/components/marketplace/cards";
import { categories, collections, marketplace, nfts, type MarketplaceFilters } from "@/lib/data/market";

const initial: MarketplaceFilters = { query: "", category: "", collection: "", status: "", min: "", max: "" };
const sorts = ["Recently listed", "Price: low to high", "Price: high to low"] as const;

function Filters({ value, change, reset }: { value: MarketplaceFilters; change: (key: keyof MarketplaceFilters, value: string) => void; reset: () => void }) {
  return <div className="filter-fields">
    <label>Category<select value={value.category} onChange={(event) => change("category", event.target.value)}><option value="">All categories</option>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
    <label>Collection<select value={value.collection} onChange={(event) => change("collection", event.target.value)}><option value="">All collections</option>{collections.map((collection) => <option key={collection.slug} value={collection.slug}>{collection.name}</option>)}<option value="independent">Independent</option></select></label>
    <label>Listing status<select value={value.status} onChange={(event) => change("status", event.target.value)}><option value="">Any status</option><option value="listed">Listed</option><option value="unlisted">Unlisted</option></select></label>
    <fieldset><legend>Price range in ETH</legend><div className="range">
      <input aria-label="Minimum ETH" placeholder="Min" type="number" min="0" step="any" value={value.min} onChange={(event) => change("min", event.target.value)}/>
      <input aria-label="Maximum ETH" placeholder="Max" type="number" min="0" step="any" value={value.max} onChange={(event) => change("max", event.target.value)}/>
    </div></fieldset>
    <button type="button" className="button ghost" onClick={reset}>Reset filters</button>
  </div>;
}

export function Explore({ query }: { query: string }) {
  const { preferences } = useDemo();
  const [filters, setFilters] = useState({ ...initial, query });
  const [sort, setSort] = useState<typeof sorts[number]>(sorts[0]);
  const [limit, setLimit] = useState(12);
  const [spacious, setSpacious] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const search = filters.query.trim().toLowerCase();
  const results = [...preferences.created, ...nfts].map((nft) =>
    preferences.collected.includes(nft.id) ? { ...nft, listed: false } : nft
  ).filter((nft) => {
    const text = [nft.name, marketplace.collection(nft.collection)?.name ?? "Independent", nft.category, nft.creator.name].join(" ").toLowerCase();
    return text.includes(search) && (!filters.category || filters.category === nft.category) &&
      (!filters.collection || filters.collection === nft.collection) && (!filters.status || (filters.status === "listed") === nft.listed) &&
      (!filters.min || (nft.listed && nft.price >= Number(filters.min))) && (!filters.max || (nft.listed && nft.price <= Number(filters.max)));
  }).sort((a, b) => {
    if (sort === sorts[0]) return Number(b.listed) - Number(a.listed) || b.added - a.added;
    if (a.listed !== b.listed) return Number(b.listed) - Number(a.listed);
    return sort === sorts[1] ? a.price - b.price : b.price - a.price;
  });

  const reset = () => { setFilters(initial); setLimit(12); };
  const change = (key: keyof MarketplaceFilters, value: string) => { setFilters((current) => ({ ...current, [key]: value })); setLimit(12); };
  return <>
    <div className="explore-toolbar">
      <label className="search-box search-field"><Search size={18}/><input aria-label="Search NFTs" value={filters.query} onChange={(event) => change("query", event.target.value)} placeholder="Search artwork, collections, and creators"/></label>
      <button className="button ghost filters-desktop" type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={16}/> Filters</button>
      <button className="button ghost filters-mobile" type="button" onClick={() => setDrawer(true)}><SlidersHorizontal size={16}/> Filters</button>
      <select aria-label="Sort NFTs" value={sort} onChange={(event) => {setSort(event.target.value as typeof sort); setLimit(12);}}>{sorts.map((option) => <option key={option}>{option}</option>)}</select>
      <div className="grid-options"><button className="icon-button" type="button" aria-label="Compact grid" aria-pressed={!spacious} onClick={() => setSpacious(false)}><Grid3X3 size={17}/></button>
        <button className="icon-button" type="button" aria-label="Spacious grid" aria-pressed={spacious} onClick={() => setSpacious(true)}><Grid2X2 size={17}/></button></div>
    </div>
    <div className={filtersOpen ? "market-layout has-filters" : "market-layout"}>
      {filtersOpen && <aside className="filter-panel" aria-label="Marketplace filters"><Filters value={filters} change={change} reset={reset}/></aside>}
      <div className="market-results">
        <p className="result-count" role="status">{results.length} {results.length === 1 ? "artwork" : "artworks"}</p>
        {results.length ? <NFTGrid items={results.slice(0, limit)} spacious={spacious}/> :
          <div className="empty"><Search size={28}/><h2>No artworks found</h2><p>Try another search or adjust your filters.</p><button type="button" className="button ghost" onClick={reset}>Reset filters</button></div>}
        {results.length > limit && <div className="load-more"><button className="button ghost" type="button" onClick={() => setLimit(limit + 12)}>Load more</button></div>}
      </div>
    </div>
    {drawer && <Dialog title="Marketplace filters" onClose={() => setDrawer(false)}><Filters value={filters} change={change} reset={reset}/><button type="button" className="button primary drawer-apply" onClick={() => setDrawer(false)}>Show {results.length} results</button></Dialog>}
  </>;
}
