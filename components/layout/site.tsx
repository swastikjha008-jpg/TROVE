"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, CircleDot, Copy, LogOut, Menu, Search, Wallet } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Brand, Network, Price } from "@/components/brand/marks";
import { connect, disconnect, useDemo, wallets } from "@/components/state/demo";
import { Dialog } from "@/components/ui/dialog";
import { collections, nfts, shortAddress } from "@/lib/data/market";

const navigation = [["Explore", "/explore"], ["Collections", "/collections"], ["Create", "/create"], ["Activity", "/activity"], ["Testnet", "/testnet"]];

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState("");
  const { preferences, walletOpen, setWalletOpen, notify } = useDemo();
  const { wallet } = preferences;
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !event.repeat) {
        event.preventDefault();
        if (!document.querySelector('[role="dialog"][data-state="open"]')) setSearch(true);
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, []);
  const matching = query.trim() ? [...preferences.created, ...nfts].filter((nft) =>
    (nft.name + " " + collections.find((collection) => collection.slug === nft.collection)?.name + " " + nft.category).toLowerCase().includes(query.trim().toLowerCase())).slice(0, 5) : [];
  function submit(event: FormEvent) {
    event.preventDefault();
    router.push("/explore" + (query.trim() ? "?q=" + encodeURIComponent(query.trim()) : ""));
    setSearch(false);
    setMenu(false);
  }
  return <>
    <a className="skip-link" href="#content">Skip to content</a>
    <header className="site-header"><div className="shell header-inner">
      <Brand />
      <nav aria-label="Main navigation" className={menu ? "main-nav open" : "main-nav"}>
        {navigation.map(([name, href]) => <Link key={href} href={href} aria-current={pathname.startsWith(href) ? "page" : undefined} onClick={() => setMenu(false)}>{name}</Link>)}
        <Link className="mobile-profile" href="/profile" onClick={() => setMenu(false)}>My Collection</Link>
      </nav>
      <div className="header-actions">
        <button type="button" className="icon-button header-search" onClick={() => setSearch(true)} aria-label="Search marketplace"><Search size={17} /></button>
        <Link href="/profile" className="button ghost profile-link">My Collection</Link>
        <Link className="button wallet-button" href="/testnet?wallet=1" onClick={(event) => {
          if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
            const handled = !window.dispatchEvent(new Event("trove:choose-wallet", { cancelable: true }));
            if (handled) event.preventDefault();
          }
        }}><Wallet size={16}/><span>Connect Wallet</span></Link>
        <button type="button" className="icon-button mobile-toggle" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Toggle navigation"><Menu size={20}/></button>
      </div>
    </div></header>
    {search && <Dialog title="Search the marketplace" onClose={() => setSearch(false)}>
      <form className="search-box" onSubmit={submit}><Search size={18}/><input data-initial-focus aria-label="Search artwork or collections" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Artwork, collections, or categories" /><button className="button primary">Search</button></form>
      {matching.length > 0 && <ul className="search-results">{matching.map((nft) => <li key={nft.id}><Link href={"/nft/" + nft.id} onClick={() => setSearch(false)}>{nft.name}<ArrowUpRight size={16}/></Link></li>)}</ul>}
      {!query && <p className="muted">Search for a work by name, collection, or category.</p>}
    </Dialog>}
    {walletOpen && <Dialog title={wallet ? "Your demo wallet" : "Connect a demo wallet"} onClose={() => setWalletOpen(false)}>
      <Network label="Ethereum Sepolia · Demo" />
      <p><Link className="text-link" href="/testnet" onClick={() => setWalletOpen(false)}>Use an Ethereum wallet on Testnet <ArrowUpRight size={15}/></Link></p>
      {wallet ? <>
        <dl className="wallet-data"><div><dt>Wallet</dt><dd>{wallet.provider}</dd></div><div><dt>Address</dt><dd className="mono">{shortAddress(wallet.address)}</dd></div><div><dt>Demo balance</dt><dd><Price value={wallet.balance}/></dd></div></dl>
        <div className="actions"><button type="button" className="button ghost" onClick={async () => { try { await navigator.clipboard.writeText(wallet.address); notify("Demo address copied."); } catch { notify("Clipboard unavailable."); } }}><Copy size={15}/> Copy address</button>
          <Link href="/profile" className="button ghost" onClick={() => setWalletOpen(false)}>View profile</Link>
          <button type="button" className="button ghost" onClick={() => { disconnect(); setWalletOpen(false); notify("Demo wallet disconnected."); }}><LogOut size={15}/> Disconnect</button></div>
      </> : <>
        <p className="muted">Choose a wallet to simulate connecting on Sepolia. This demo runs entirely in your browser.</p>
        <div className="wallet-options">{wallets.map((provider) => <button type="button" key={provider} className="button ghost" onClick={() => { connect(provider); notify(provider + " connected in demo mode."); }}>
          <Wallet size={18}/>{provider}<ArrowUpRight size={16}/>
        </button>)}</div>
      </>}
    </Dialog>}
  </>;
}

export function SiteFooter() {
  return <footer className="footer"><div className="shell">
    <div className="footer-top"><div><Brand/><p>Digital treasures, reimagined.</p></div>
      <nav aria-label="Footer navigation">{navigation.map(([name, href]) => <Link key={href} href={href}>{name}</Link>)}</nav>
      <Network label="Ethereum Sepolia · Demo" />
    </div>
    <div className="footer-word" aria-hidden="true">TROVE</div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} TROVE</span><span><CircleDot size={13}/> Demo artwork, prices and marketplace activity</span></div>
  </div></footer>;
}
