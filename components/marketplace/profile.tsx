"use client";

import Image from "next/image";
import Link from "next/link";
import { Copy, Pencil } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Network } from "@/components/brand/marks";
import { ActivityFeed } from "@/components/marketplace/activity";
import { NFTGrid } from "@/components/marketplace/cards";
import { useDemo, saveProfile } from "@/components/state/demo";
import { Dialog } from "@/components/ui/dialog";
import { demoAddress, nfts, shortAddress } from "@/lib/data/market";

const tabs = ["Collected", "Created", "Listed", "Favorites", "Activity"] as const;

export function Profile() {
  const { preferences, notify } = useDemo();
  const [tab, setTab] = useState<typeof tabs[number]>("Collected");
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState(preferences.profile);
  const { name, bio } = preferences.profile;
  const items = {
    Collected: nfts.filter((nft) => nft.owner === demoAddress || preferences.collected.includes(nft.id)).map((nft) => preferences.collected.includes(nft.id) ? { ...nft, listed: false } : nft),
    Created: preferences.created,
    Listed: [...preferences.created, ...nfts].filter((nft) => nft.owner === demoAddress && nft.listed),
    Favorites: [...preferences.created, ...nfts].filter((nft) => preferences.favorites.includes(nft.id)),
  };
  const finish = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.name.trim()) return;
    saveProfile({ name: draft.name.trim(), bio: draft.bio.trim() });
    setEdit(false);
    notify("Profile saved.");
  };
  return <div className="shell page">
    <div className="profile-banner"><Image src="/nfts/celestial-archive-4.svg" alt="" fill unoptimized sizes="100vw"/></div>
    <div className="profile-intro">
      <div className="profile-avatar"><Image src="/brand/trove-symbol.svg" alt="" width={49} height={49}/></div>
      <button className="button ghost edit-profile" type="button" onClick={() => { setDraft(preferences.profile); setEdit(true); }}><Pencil size={15}/> Edit profile</button>
      <Network label="Ethereum Sepolia · Demo"/><h1>{name}</h1><p className="muted">{bio}</p>
      <button type="button" className="button ghost mono" onClick={async () => { try { await navigator.clipboard.writeText(demoAddress); notify("Demo address copied."); } catch { notify("Clipboard unavailable."); } }}><Copy size={15}/>{shortAddress(demoAddress)}</button>
    </div>
    <section className="section compact" aria-label="My collection">
      <div className="pills" role="group" aria-label="Profile views">{tabs.map((item) => <button type="button" aria-pressed={tab === item} key={item} onClick={() => setTab(item)}>{item}</button>)}</div>
      {tab === "Activity" ? <ActivityFeed/> : items[tab].length ? <NFTGrid items={items[tab]}/> : <div className="empty"><h2>No {tab.toLowerCase()} artworks yet</h2><Link className="button ghost" href={tab === "Created" ? "/create" : "/explore"}>{tab === "Created" ? "Create an NFT" : "Explore marketplace"}</Link></div>}
    </section>
    {edit && <Dialog title="Edit demo profile" onClose={() => setEdit(false)}><form className="form-stack" onSubmit={finish}>
      <label>Display name<input required maxLength={45} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })}/></label>
      <label>Bio<textarea rows={4} maxLength={160} value={draft.bio} onChange={(event) => setDraft({ ...draft, bio: event.target.value })}/></label>
      <button className="button primary">Save profile</button>
    </form></Dialog>}
  </div>;
}
