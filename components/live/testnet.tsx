"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { encodeFunctionData, formatEther, getAddress, parseEther } from "viem";
import type { ActivityDto, CollectionDto, ListingDto, NftDto, UserDto } from "@trove/shared";
import { troveCollectionFactoryAbi, troveMarketplaceAbi, troveNFTAbi } from "@/backend/packages/blockchain/src/abi/index";
import { EthMark, Network } from "@/components/brand/marks";
import { Dialog } from "@/components/ui/dialog";
import { api, imageUrl, type ChainConfig, type Session } from "@/lib/live/client";
import { catalogImage, catalogTrait, type CatalogDraft } from "@/lib/live/catalog";
import { message, useTestnetWallet, WalletPicker, type Action, type Execute, type ListArtwork } from "./wallet-session";
import { shortAddress } from "@/lib/data/market";
import { PurchaseReview, PurchaseStatus, usePurchase } from "./purchase";

const views = ["Listings", "Collections", "Activity", "Account", "Create"] as const;
type View = typeof views[number];
type Bookmark = { id: string; nftId: string; nft: NftDto | null };
type AccountInfo = { profile: UserDto; owned: NftDto[]; listings: ListingDto[]; favorites: Bookmark[] };
function Artwork({ nft, gateway }: { nft: NftDto; gateway: string }) {
  const source = imageUrl(nft.imageURI, gateway);
  return <div className="artwork">
    {source ? <Image src={source} alt={nft.name ?? "Token " + nft.tokenId} fill sizes="(max-width: 700px) 50vw, 25vw" unoptimized/>
      : <div className="draft-placeholder">Metadata {nft.metadataStatus.toLowerCase()}</div>}
  </div>;
}

function WithPrice({ priceWei }: { priceWei: string }) {
  return <span className="price"><EthMark/>{formatEther(BigInt(priceWei))} ETH</span>;
}

export function TestnetMarketplace({ gateway, showWallet = false, draft }: { gateway: string; showWallet?: boolean; draft?: CatalogDraft }) {
  const [view, setView] = useState<View>(draft ? "Create" : "Listings");
  const walletState = useTestnetWallet(showWallet);
  const { config, connected, balanceWei, authenticated, selectedWallet, epoch, error, notice, busy, run, execute, listArtwork,
    setError, setWalletOpen, walletOpen, signOut, authenticate, disconnect, switchChain } = walletState;
  const purchase = usePurchase("marketplace", walletState);
  const wrongNetwork = !!connected && !!config && connected.chainId !== config.chainId;

  return <>
    <div className="section-heading">
      <div className="actions">
        <Network label={config?.chainId === 31337 ? "Anvil local testnet" : config?.chainId === 11155111 ? "Ethereum Sepolia" : "Ethereum testnet"}/>
        {connected && <span className="mono">{selectedWallet?.name} · {shortAddress(connected.walletAddress)}</span>}
        {balanceWei !== null && <span className="muted">{formatEther(balanceWei)} ETH</span>}
      </div>
      <div className="actions">
        <Link className="button ghost" href="/explore">Demo catalog</Link>
        <button className={connected ? "button ghost" : "button primary"} disabled={busy} onClick={() => { setError(""); setWalletOpen(true); }}>
          {connected ? "Switch wallet" : "Connect browser wallet"}
        </button>
        {wrongNetwork && <button className="button ghost" disabled={busy} onClick={switchChain}>
          {config?.chainId === 11155111 ? "Switch to Sepolia" : "Switch to Anvil"}
        </button>}
        {connected && !wrongNetwork && !authenticated && <button className="button ghost" disabled={busy || !config} onClick={authenticate}>Sign in with Ethereum</button>}
        {authenticated && <button className="button ghost" disabled={busy} onClick={signOut}>Sign out</button>}
        {selectedWallet && <button className="button ghost" disabled={busy} onClick={disconnect}>Disconnect</button>}
      </div>
    </div>
    <div className="pills" role="group" aria-label="Testnet marketplace views">{views.map((item) =>
      <button key={item} type="button" aria-pressed={view === item} onClick={() => { setView(item); setError(""); }}>{item}</button>)}</div>
    {error && !walletOpen && view !== "Listings" && <p className="negative" role="alert">{error}</p>}
    {notice && <p className="muted" role="status" style={{ overflowWrap: "anywhere" }}>{notice}</p>}
    <PurchaseStatus state={purchase}/>
    {view === "Listings" && <Listings gateway={gateway} wallet={walletState} purchase={purchase}/>}
    {view === "Collections" && <Collections gateway={gateway} epoch={epoch}/>}
    {view === "Activity" && <Activity epoch={epoch}/>}
    {view === "Account" && (authenticated ? <Account key={authenticated.walletAddress} session={authenticated} config={config} gateway={gateway}
      busy={busy} epoch={epoch} execute={execute} listArtwork={listArtwork} run={run}/> :
      <div className="empty"><p>Sign in to view your indexed NFTs, listings and favorites.</p></div>)}
    {view === "Create" && (authenticated && config ? <Create config={config} session={authenticated} busy={busy} execute={execute} run={run} epoch={epoch} draft={draft}/> :
      <div className="empty"><p>Sign in to create a testnet collection or mint artwork.</p></div>)}
    <WalletPicker state={walletState}/>
  </>;
}

function Listings({ gateway, wallet, purchase }: {
  gateway: string; wallet: ReturnType<typeof useTestnetWallet>; purchase: ReturnType<typeof usePurchase>;
}) {
  const { config, connected, authenticated, busy, epoch, run, setError, setWalletOpen, walletOpen } = wallet;
  const error = walletOpen ? "" : wallet.error;
  const clearError = () => setError("");
  const [page, load] = usePage<ListingDto>();
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  const [sort, setSort] = useState<"recent" | "price_asc" | "price_desc">("recent");
  const [detail, setDetail] = useState<ListingDto | null>(null);
  const isSeller = !!detail && detail.sellerAddress.toLowerCase() === connected?.walletAddress.toLowerCase();
  const wrongNetwork = !!connected && !!config && connected.chainId !== config.chainId;
  const purchasedId = purchase.progress ? purchase.pending?.id : undefined;
  const indexed = purchase.progress?.indexed;
  const loader = useCallback((cursor?: string) => api.marketplace.listings({ q: query || undefined, sort, limit: 24, cursor }), [query, sort]);
  useEffect(() => load(loader), [load, loader, epoch, indexed]);
  const refresh = () => { setDetail(null); load(loader); };
  return <>
    {error && !detail && <p className="negative" role="alert">{error}</p>}
    <form className="explore-toolbar" onSubmit={(event) => { event.preventDefault(); setQuery(term.trim()); }}>
      <input className="search-field" aria-label="Search testnet listings" placeholder="Artwork name" maxLength={100} value={term} onChange={(event) => setTerm(event.target.value)}/>
      <select aria-label="Sort testnet listings" value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
        <option value="recent">Recently listed</option><option value="price_asc">Price low to high</option><option value="price_desc">Price high to low</option>
      </select>
      <button className="button ghost">Search</button>
    </form>
    <Results summary="No indexed active listings found." page={page}>
      <div className="nft-grid">{page.items.filter((listing) => listing.id !== purchasedId).map((listing) => <article className="nft-card" key={listing.id}>
        <Artwork nft={listing.nft} gateway={gateway}/>
        <div className="card-copy"><button className="card-title" onClick={() => { clearError(); setDetail(listing); }}>{listing.nft.name ?? "Token " + listing.nft.tokenId}</button>
          <div className="card-price"><WithPrice priceWei={listing.priceWei}/></div>
        </div>
      </article>)}</div>
    </Results>
    {page.cursor && <button className="button ghost drawer-apply" disabled={page.loading} onClick={() => load(loader, page.cursor)}>Load more</button>}
    {detail && detail.id !== purchase.pending?.id && !purchase.review && !walletOpen &&
      <Dialog title={detail.nft.name ?? "Token " + detail.nft.tokenId} onClose={() => { if (!busy) { clearError(); setDetail(null); } }} wide>
      <div className="modal-art"><Artwork nft={detail.nft} gateway={gateway}/></div>
      <p>{detail.nft.description}</p><p>Seller {shortAddress(detail.sellerAddress)}</p><WithPrice priceWei={detail.priceWei}/>
      <div className="actions drawer-apply">
        <button type="button" className="button primary"
          disabled={busy || !purchase.ready || (!!purchase.pending && !purchase.progress) ||
            (!!connected && !wrongNetwork && !isSeller && (!detail.executable || config?.chainId !== detail.chainId))}
          onClick={() => {
            if (!connected || isSeller && !wrongNetwork) setWalletOpen(true);
            else if (wrongNetwork) wallet.switchChain();
            else purchase.openReview(detail, refresh);
          }}>
          {!connected ? "Connect Wallet" : wrongNetwork ? (config?.chainId === 11155111 ? "Switch to Sepolia" : "Switch to Anvil") :
            isSeller ? "Switch to a Buyer Wallet" : detail.executable ? "Buy Now" : "No Longer Available"}
        </button>
        <button className="button ghost" disabled={!authenticated || busy} onClick={() => run(async () => {
          await api.favorites.add(detail.nft.chainId, detail.nft.collectionAddress, detail.nft.tokenId);
          setDetail(null);
        })}>Save favorite</button>
      </div>
      {isSeller && <p className="muted">You’re connected as the seller. Use a different account to buy this listing.</p>}
      {error && <p className="negative" role="alert">{error}</p>}
    </Dialog>}
    {purchase.review && !walletOpen && <PurchaseReview state={purchase} wallet={wallet} refresh={refresh}
      name={purchase.review.listing.nft.name ?? "Token " + purchase.review.listing.nft.tokenId}
      artwork={<Artwork nft={purchase.review.listing.nft} gateway={gateway}/>}/>}
  </>;
}

type Page<T> = { items: T[]; cursor: string | null; error: string; loading: boolean };
type Loader<T> = (cursor?: string) => Promise<{ items: T[]; nextCursor: string | null }>;
const collectionLoader: Loader<CollectionDto> = (cursor) => api.collections.list({ cursor });
const activityLoader: Loader<ActivityDto> = (cursor) => api.marketplace.activity({ cursor });

function usePage<T>() {
  const [state, setState] = useState<Page<T>>({ items: [], cursor: null, error: "", loading: true });
  const generation = useRef(0);
  const load = useCallback((loader: Loader<T>, cursor?: string | null) => {
    const current = ++generation.current;
    void loader(cursor ?? undefined).then((result) => {
      if (current !== generation.current) return;
      setState((previous) => ({ items: cursor ? [...previous.items, ...result.items] : result.items, cursor: result.nextCursor, error: "", loading: false }));
    }).catch((cause) => {
      if (current === generation.current) setState((previous) => ({ ...previous, loading: false, error: message(cause) }));
    });
    return () => { if (current === generation.current) generation.current++; };
  }, []);
  return [state, load] as const;
}

function Results<T>({ page, summary, children }: { page: Page<T>; summary: string; children: React.ReactNode }) {
  if (page.error) return <p className="negative" role="alert">{page.error}</p>;
  if (page.loading) return <p className="muted" role="status">Loading indexed records…</p>;
  return page.items.length ? children : <div className="empty"><p>{summary}</p></div>;
}

function Collections({ gateway, epoch }: { gateway: string; epoch: number }) {
  const [page, load] = usePage<CollectionDto>();
  const [selected, change] = useState<CollectionDto | null>(null);
  const [art, loadArt] = usePage<NftDto>();
  useEffect(() => load(collectionLoader), [load, epoch]);
  useEffect(() => selected ? loadArt((cursor) => api.nfts.list({ collection: selected.contractAddress, cursor })) : undefined, [selected, loadArt, epoch]);
  return <>
    <Results page={page} summary="No indexed collections yet.">
      <div className="pills" role="group" aria-label="Indexed collections">{page.items.map((collection) => <button key={collection.contractAddress}
        aria-pressed={selected?.contractAddress === collection.contractAddress} onClick={() => change(collection)}>{collection.name} · {collection.symbol}</button>)}</div>
    </Results>
    {page.cursor && <button className="button ghost" onClick={() => load(collectionLoader, page.cursor)}>Load more collections</button>}
    {selected && <section className="section compact">
      <h2>{selected.name}</h2><p className="mono muted">{selected.contractAddress}</p>
      <Results page={art} summary="This collection has no indexed artwork yet.">
        <div className="nft-grid">{art.items.map((nft) => <article className="nft-card" key={nft.id}>
          <Artwork nft={nft} gateway={gateway}/><div className="card-copy">{nft.name ?? "Token " + nft.tokenId}</div>
        </article>)}</div>
      </Results>
      {art.cursor && <button className="button ghost drawer-apply" onClick={() => loadArt((cursor) => api.nfts.list({ collection: selected.contractAddress, cursor }), art.cursor)}>Load more artworks</button>}
    </section>}
  </>;
}

function Activity({ epoch }: { epoch: number }) {
  const [page, load] = usePage<ActivityDto>();
  useEffect(() => load(activityLoader), [load, epoch]);
  return <>
    <Results page={page} summary="No indexed activity yet.">
      <div className="table-scroll"><table className="data-table">
        <thead><tr><th scope="col">Event</th><th scope="col">Transaction</th><th scope="col">Block</th><th scope="col">Time</th></tr></thead>
        <tbody>{page.items.map((row) => <tr key={row.transactionHash + row.logIndex}>
          <td>{row.type}</td><td className="mono" title={row.transactionHash}>{shortAddress(row.transactionHash)}</td>
          <td>{row.blockNumber}</td><td>{new Date(row.timestamp).toLocaleString()}</td>
        </tr>)}</tbody>
      </table></div>
    </Results>
    {page.cursor && <button className="button ghost drawer-apply" onClick={() => load(activityLoader, page.cursor)}>Load more</button>}
  </>;
}

function toPrice(input: FormDataEntryValue | null) {
  const value = typeof input === "string" ? input.trim() : "";
  if (!/^(\d{1,12}(\.\d{1,18})?|\.\d{1,18})$/.test(value)) throw new Error("Enter a positive ETH amount with up to 18 decimal places.");
  const price = parseEther(value);
  if (price <= BigInt(0)) throw new Error("Enter a price greater than zero.");
  return price;
}

function Account({ session, config, gateway, busy, epoch, execute, listArtwork, run }: {
  session: Session; config: ChainConfig | null; gateway: string; busy: boolean; epoch: number; execute: Execute;
  listArtwork: ListArtwork; run: Action;
}) {
  const [info, setInfo] = useState<AccountInfo | null>(null);
  const [failure, setFailure] = useState("");
  const [pendingListings, setPendingListings] = useState<string[]>([]);
  const address = session.walletAddress;
  const marketplace = config?.marketplace;
  useEffect(() => {
    let active = true;
    void Promise.all([api.users.get(address), api.users.owned(address), api.users.listings(address), api.favorites.list()])
      .then(([profile, owned, listings, favorites]) => {
        if (!active) return;
        setInfo({ profile, owned: owned.items, listings: listings.items, favorites: favorites.items });
        setPendingListings((pending) => pending.length
          ? pending.filter((id) => !listings.items.some((listing) => listing.nft.id === id && listing.status === "ACTIVE"))
          : pending);
        setFailure("");
      })
      .catch((cause) => { if (active) setFailure(message(cause)); });
    return () => { active = false; };
  }, [address, epoch]);
  const edit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    run(async () => { await api.users.updateMe({ displayName: String(fields.get("name")).trim() || null, bio: String(fields.get("bio")).trim() || null }); });
  };
  if (failure) return <p className="negative" role="alert">{failure}</p>;
  if (!info) return <p role="status">Loading your testnet account…</p>;
  const activeListings = info.listings.filter((listing) => listing.status === "ACTIVE");
  const salePrices = new Map(activeListings.filter((listing) => listing.executable).map((listing) => [listing.nft.id, listing.priceWei]));
  return <div className="create-grid">
    <div>
      <form className="form-stack" key={info.profile.displayName + "|" + info.profile.bio} onSubmit={edit}>
        <label>Display name<input name="name" maxLength={50} defaultValue={info.profile.displayName ?? ""}/></label>
        <label>Bio<textarea name="bio" maxLength={500} defaultValue={info.profile.bio ?? ""}/></label>
        <button className="button primary" disabled={busy}>Save testnet profile</button>
      </form>
      <button className="button ghost drawer-apply" disabled={busy || !marketplace} onClick={() => run(async () => {
        if (marketplace) await execute(marketplace, encodeFunctionData({ abi: troveMarketplaceAbi, functionName: "withdrawProceeds" }));
      })}>Withdraw sale proceeds</button>
      <section className="section compact"><h2>Favorites</h2>
        {info.favorites.map((favorite) => <div className="history-row" key={favorite.id}>
          <span>{favorite.nft?.name ?? favorite.nftId}</span><button className="button ghost" disabled={busy} onClick={() => run(async () => { await api.favorites.remove(favorite.id); })}>Remove</button>
        </div>)}
        {!info.favorites.length && <p className="muted">No favorites yet.</p>}
      </section>
    </div>
    <div>
      <h2>Owned artwork</h2>
      {!info.owned.length && <p className="muted">No indexed NFTs for this wallet.</p>}
      {info.owned.map((nft) => <details key={nft.id}>
        <summary>{nft.name ?? "Token " + nft.tokenId}</summary>
        <div className="review-art"><Artwork nft={nft} gateway={gateway}/></div>
        {salePrices.has(nft.id) ? <p>Listed for {formatEther(BigInt(salePrices.get(nft.id)!))} ETH. Manage it under Your listings.</p> :
          pendingListings.includes(nft.id) ? <p role="status">Listing confirmed. Updating the marketplace…</p> :
          <form className="form-stack" onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          run(async () => {
            const price = toPrice(fields.get("price"));
            await listArtwork(nft.collectionAddress, BigInt(nft.tokenId), price);
            setPendingListings((pending) => [...pending, nft.id]);
          });
        }}>
          <label>Listing price (ETH)<input required name="price" inputMode="decimal" placeholder="0.001"/></label>
          <p className="muted">Your wallet will ask for approval if this NFT needs it, then ask you to confirm the listing.</p>
          <button className="button primary" disabled={busy || !marketplace}>{busy ? "Check your wallet…" : "List NFT"}</button>
        </form>}
      </details>)}
      <section className="section compact"><h2>Your listings</h2>
        {!activeListings.length && <p className="muted">No active listings.</p>}
        {activeListings.map((item) => <details key={item.id}>
          <summary>{item.nft.name ?? "Token " + item.nft.tokenId} · {formatEther(BigInt(item.priceWei))} ETH</summary>
          <form className="form-stack" onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            run(async () => {
              if (!marketplace) throw new Error("The marketplace contract is unavailable.");
              await execute(marketplace, encodeFunctionData({ abi: troveMarketplaceAbi, functionName: "updateListingPrice", args: [BigInt(item.onChainListingId), toPrice(fields.get("price"))] }));
            });
          }}>
            <label>New price (ETH)<input name="price" inputMode="decimal" required/></label>
            <div className="actions"><button className="button primary" disabled={busy || !item.executable}>Update price</button>
              <button type="button" className="button ghost" disabled={busy} onClick={() => run(async () => {
                if (!marketplace) throw new Error("The marketplace contract is unavailable.");
                await execute(marketplace, encodeFunctionData({ abi: troveMarketplaceAbi, functionName: "cancelListing", args: [BigInt(item.onChainListingId)] }));
              })}>Cancel listing</button></div>
          </form>
        </details>)}
      </section>
    </div>
  </div>;
}

function Create({ config, session, execute, run, busy, epoch, draft }: {
  config: ChainConfig; session: Session; execute: Execute; run: Action; busy: boolean; epoch: number; draft?: CatalogDraft;
}) {
  const [collections, setCollections] = useState<CollectionDto[]>([]);
  const [kind, setKind] = useState<"mint" | "collection">(draft ? "mint" : "collection");
  const address = session.walletAddress;
  useEffect(() => {
    let active = true;
    const find = async () => {
      const owned: CollectionDto[] = [];
      let cursor: string | null = null;
      do {
        const result = await api.collections.list({ limit: 100, cursor: cursor ?? undefined });
        owned.push(...result.items.filter((item) => item.creatorAddress.toLowerCase() === address.toLowerCase()));
        cursor = result.nextCursor;
      } while (cursor && active);
      if (active) setCollections(owned);
    };
    void find().catch(() => { if (active) setCollections([]); });
    return () => { active = false; };
  }, [address, epoch]);
  if (draft && (config.chainId !== 11155111 || getAddress(draft.publisher) !== getAddress(address))) {
    return <div className="empty"><p>Connect the TROVE catalog publisher wallet to publish this artwork.</p></div>;
  }
  const catalogMint = kind === "mint" ? draft : undefined;
  return <>
    {draft && <p className="muted">Publish {draft.name} to Sepolia. After minting, open Account and select List NFT under Owned artwork.</p>}
    <div className="pills" role="group" aria-label="Creator actions">
      <button type="button" aria-pressed={kind === "collection"} onClick={() => setKind("collection")}>Create a collection</button>
      <button type="button" aria-pressed={kind === "mint"} onClick={() => setKind("mint")}>Mint an NFT</button>
    </div>
    <form className="form-stack" key={kind} onSubmit={(event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      run(async () => {
        const collection = kind === "mint" ? collections.find((item) => item.contractAddress === fields.get("collection")) : undefined;
        if (kind === "mint" && !collection) throw new Error("Choose an indexed collection you created.");
        if (kind === "collection" && !config.collectionFactory) throw new Error("The collection factory is unavailable.");
        const file = catalogMint ? await catalogImage(catalogMint.art) : fields.get("artwork");
        if (!(file instanceof Blob) || !file.size) throw new Error("Choose an artwork image.");
        if (config.maxUploadSizeMb && file.size > config.maxUploadSizeMb * 1024 ** 2) {
          throw new Error("Artwork must be " + config.maxUploadSizeMb + " MB or smaller.");
        }
        const name = catalogMint?.name ?? String(fields.get("name")).trim();
        const description = catalogMint?.description ?? String(fields.get("description")).trim();
        const recipient = catalogMint ? getAddress(String(fields.get("recipient")).trim()) : getAddress(address);
        const artwork = await api.uploads.artwork(file);
        const metadata = await api.uploads.metadata({
          name, description, image: artwork.uri, category: catalogMint?.category,
          attributes: catalogMint ? [{ trait_type: catalogTrait, value: catalogMint.id }] : [],
        });
        if (collection) {
          await execute(collection.contractAddress, encodeFunctionData({ abi: troveNFTAbi, functionName: "mint", args: [recipient, metadata.uri] }));
        } else if (config.collectionFactory) {
          await execute(config.collectionFactory, encodeFunctionData({ abi: troveCollectionFactoryAbi, functionName: "createCollection",
            args: [name, String(fields.get("symbol")).trim(), metadata.uri, BigInt(500)] }));
        }
      });
    }}>
      <label>{kind === "mint" ? "Artwork name" : "Collection name"}<input name="name" required maxLength={kind === "collection" ? 64 : 100} defaultValue={catalogMint?.name} readOnly={!!catalogMint}/></label>
      {kind === "collection" ? <label>Symbol<input name="symbol" required maxLength={12} pattern="[A-Za-z0-9]+"/></label> :
        <label>Collection<select name="collection" required><option value="">Choose an indexed collection</option>{collections.map((item) =>
          <option key={item.contractAddress} value={item.contractAddress}>{item.name}</option>)}</select></label>}
      <label>Description<textarea name="description" rows={4} maxLength={2000} defaultValue={catalogMint?.description} readOnly={!!catalogMint}/></label>
      {catalogMint && <label>Seller wallet address<input name="recipient" defaultValue={address} required pattern="0x[0-9a-fA-F]{40}"/></label>}
      {catalogMint && <p className="muted">The seller wallet will own the NFT and sign the listing. Use a different wallet to buy it.</p>}
      {catalogMint ? <p className="muted">The selected catalog image will be used for this NFT.</p> :
        <label>{kind === "collection" ? "Cover art" : "Artwork"}<input name="artwork" type="file" accept="image/png,image/jpeg,image/webp,image/gif" required/></label>}
      {catalogMint && !collections.length && <p className="muted">Create a collection first. It will appear here after indexing.</p>}
      <button className="button primary" disabled={busy || (kind === "mint" && !collections.length)}>{kind === "mint" ? "Upload and mint" : "Upload and create collection"}</button>
    </form>
  </>;
}
