"use client";

import { createContext, useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast, Toaster } from "sonner";
import { demoAddress, type NFT } from "@/lib/data/market";

export const wallets = ["MetaMask", "Rabby", "Coinbase Wallet", "WalletConnect"] as const;
export type WalletState = { provider: typeof wallets[number]; address: string; balance: number };
type Profile = { name: string; bio: string };
export type Preferences = { favorites: string[]; wallet: WalletState | null; profile: Profile; created: NFT[]; collected: string[]; balance: number };
const empty: Preferences = { favorites: [], wallet: null, profile: { name: "The Collector", bio: "Collecting artwork at the edges of the internet." }, created: [], collected: [], balance: 7.25 };
const storageKey = "trove-demo-v1";
let cached: Preferences = empty;
let lastValue: string | null | undefined;
let volatile = false;
const subscribers = new Set<() => void>();

function snapshot() {
  if (volatile) return cached;
  try {
    const value = localStorage.getItem(storageKey);
    if (value !== lastValue) {
      lastValue = value;
      cached = value ? { ...empty, ...JSON.parse(value) } : empty;
    }
  } catch {}
  return cached;
}

function subscribe(listener: () => void) {
  subscribers.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => { subscribers.delete(listener); window.removeEventListener("storage", onStorage); };
}

function update(change: (preferences: Preferences) => Preferences) {
  cached = change(snapshot());
  try {
    const value = JSON.stringify(cached);
    localStorage.setItem(storageKey, value);
    lastValue = value;
    volatile = false;
  } catch { volatile = true; }
  subscribers.forEach((listener) => listener());
  return !volatile;
}

type Controls = { preferences: Preferences; walletOpen: boolean; setWalletOpen: (value: boolean) => void; notify: (value: string) => void };
const DemoContext = createContext<Controls | null>(null);
const notify = (message: string) => { toast(message); };

export function DemoProvider({ children }: { children: ReactNode }) {
  const preferences = useSyncExternalStore(subscribe, snapshot, () => empty);
  const [walletOpen, setWalletOpen] = useState(false);
  const state = useMemo(() => ({ preferences, walletOpen, setWalletOpen, notify }), [preferences, walletOpen]);

  return <DemoContext.Provider value={state}>
    {children}
    <Toaster theme="dark" closeButton/>
  </DemoContext.Provider>;
}

export function useDemo() {
  const state = useContext(DemoContext);
  if (!state) throw new Error("TROVE demo controls require DemoProvider.");
  return state;
}

export function toggleFavorite(id: string) {
  update((state) => ({ ...state, favorites: state.favorites.includes(id) ? state.favorites.filter((item) => item !== id) : [...state.favorites, id] }));
}

export function connect(provider: WalletState["provider"]) {
  update((state) => ({ ...state, wallet: { provider, address: demoAddress, balance: state.balance } }));
}

export function disconnect() { update((state) => ({ ...state, wallet: null })); }

export function saveProfile(profile: Profile) { update((state) => ({ ...state, profile })); }

export function mintNFT(nft: NFT) {
  return update((state) => ({ ...state, created: [nft, ...state.created] }));
}

export function purchaseNFT(nft: NFT) {
  let success = false;
  update((state) => {
    if (!state.wallet || state.wallet.balance < nft.price || state.collected.includes(nft.id) || nft.owner === demoAddress || !nft.listed) return state;
    success = true;
    const balance = Number((state.wallet.balance - nft.price).toFixed(4));
    return { ...state, balance, wallet: { ...state.wallet, balance }, collected: [...state.collected, nft.id] };
  });
  return success;
}
