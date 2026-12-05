import { useSyncExternalStore } from "react";
import type { EIP1193Provider } from "viem";

type InjectedProvider = EIP1193Provider & {
  isPhantom?: boolean; isMetaMask?: boolean; isRabby?: boolean; isCoinbaseWallet?: boolean; isBraveWallet?: boolean; providers?: unknown[];
};
export type BrowserWallet = {
  id: string; identity: string; name: string; provider: InjectedProvider; phantom: boolean;
  disconnect?: () => Promise<void>;
};
type Announcement = { info?: { uuid?: unknown; rdns?: unknown; name?: unknown }; provider?: unknown };

const empty: BrowserWallet[] = [];
const announcements = new Map<string, BrowserWallet>();
const subscribers = new Set<() => void>();
let snapshot = empty;
let listening = false;

function isProvider(value: unknown): value is InjectedProvider {
  return typeof value === "object" && value !== null && "request" in value && typeof value.request === "function";
}

function legacyProvider(provider: InjectedProvider, index: number): BrowserWallet {
  const name = provider.isPhantom ? "Phantom" : provider.isRabby ? "Rabby" :
    provider.isCoinbaseWallet ? "Coinbase Wallet" : provider.isBraveWallet ? "Brave Wallet" :
    provider.isMetaMask ? "MetaMask" : "Browser wallet";
  return { id: "legacy-" + index, identity: "legacy-" + name, name, provider, phantom: !!provider.isPhantom };
}

function update() {
  const browser = window as Window & { ethereum?: InjectedProvider; phantom?: { ethereum?: unknown } };
  const wallets = [...announcements.values()];
  const providers = new Set(wallets.map(({ provider }) => provider));
  const phantom = browser.phantom?.ethereum;
  if (isProvider(phantom) && !providers.has(phantom) && !wallets.some((wallet) => wallet.phantom)) {
    wallets.push({ id: "legacy-phantom", identity: "legacy-Phantom", name: "Phantom", provider: phantom, phantom: true });
    providers.add(phantom);
  }
  const fallbacks = Array.isArray(browser.ethereum?.providers) ? browser.ethereum.providers : [browser.ethereum];
  for (const [index, provider] of fallbacks.entries()) {
    if (isProvider(provider) && !providers.has(provider)) {
      const wallet = legacyProvider(provider, index);
      if (!wallet.phantom || !wallets.some((entry) => entry.phantom)) wallets.push(wallet);
      providers.add(provider);
    }
  }
  if (wallets.length === snapshot.length && wallets.every((wallet, i) =>
    wallet.id === snapshot[i].id && wallet.provider === snapshot[i].provider)) return;
  snapshot = wallets;
  subscribers.forEach((listener) => listener());
}

function receive(event: Event) {
  const { info, provider } = (event as CustomEvent<Announcement | undefined>).detail ?? {};
  if (!info || typeof info.uuid !== "string" || typeof info.name !== "string" || typeof info.rdns !== "string" ||
    !info.name.trim() || !isProvider(provider) || announcements.has(info.uuid)) return;
  const name = info.name.trim().slice(0, 64);
  const identity = info.rdns.toLowerCase().slice(0, 253);
  announcements.set(info.uuid, { id: "announced-" + info.uuid, identity, name, provider,
    phantom: !!provider.isPhantom || identity === "app.phantom" || name.toLowerCase() === "phantom" });
  update();
}

export function discoverWallets() {
  if (!listening) {
    window.addEventListener("eip6963:announceProvider", receive);
    window.addEventListener("ethereum#initialized", update);
    window.addEventListener("focus", update);
    listening = true;
  }
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  update();
}

function subscribe(listener: () => void) {
  subscribers.add(listener);
  discoverWallets();
  const delayedDiscovery = [250, 1_000, 2_000].map((delay) => window.setTimeout(discoverWallets, delay));
  return () => {
    delayedDiscovery.forEach((timer) => window.clearTimeout(timer));
    subscribers.delete(listener);
    if (!subscribers.size && listening) {
      window.removeEventListener("eip6963:announceProvider", receive);
      window.removeEventListener("ethereum#initialized", update);
      window.removeEventListener("focus", update);
      listening = false;
    }
  };
}

export function useBrowserWallets() {
  return useSyncExternalStore(subscribe, () => snapshot, () => empty);
}
