"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import { encodeFunctionData, getAddress } from "viem";
import { TroveApiError } from "@/backend/packages/api-client/src/index";
import { troveMarketplaceAbi, troveNFTAbi } from "@/backend/packages/blockchain/src/abi/index";
import { Dialog } from "@/components/ui/dialog";
import { api, connectWallet, hasListingApproval, matchesSession, networkHint, readBalance, readWallet, sendTestnetTransaction, signIn, switchNetwork, type ChainConfig, type Session, type WalletAccount } from "@/lib/live/client";
import { discoverWallets, useBrowserWallets, type BrowserWallet } from "@/lib/live/wallets";
import { getWalletConnect, walletConnectEnabled, walletConnectId } from "@/lib/live/wallet-connect";

export type Action = (work: () => Promise<void>) => void;
export type Execute = (target: string, data: Hex, value?: bigint) => Promise<void>;
export type ListArtwork = (collectionAddress: string, tokenId: bigint, price: bigint) => Promise<void>;

const walletKey = "trove-testnet-wallet";

function rememberWallet(wallet?: BrowserWallet) {
  try {
    if (wallet) sessionStorage.setItem(walletKey, wallet.identity);
    else sessionStorage.removeItem(walletKey);
  } catch {}
}

export function message(error: unknown) {
  if (error && typeof error === "object" && "shortMessage" in error && typeof error.shortMessage === "string") return error.shortMessage;
  return error instanceof Error ? error.message : "The request could not be completed.";
}

export function useTestnetWallet(showWallet = false) {
  const [config, setConfig] = useState<ChainConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [selectedWallet, setSelectedWallet] = useState<BrowserWallet | null>(null);
  const [walletAccount, setWalletAccount] = useState<WalletAccount | null>(null);
  const [walletChecked, setWalletChecked] = useState(false);
  const [balance, setBalance] = useState<{ account: WalletAccount; wei: bigint } | null>(null);
  const [walletOpen, setWalletOpen] = useState(showWallet);
  const wallets = useBrowserWallets();
  const [epoch, setEpoch] = useState(0);
  const refreshData = useCallback(() => setEpoch((previous) => previous + 1), []);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingIndexHash, setPendingIndexHash] = useState<Hex | null>(null);
  const activeAction = useRef(false);
  const sessionRevision = useRef(0);
  const walletLogout = useRef<Promise<void> | null>(null);
  const logoutWallet = useCallback(() => {
    sessionRevision.current++;
    walletLogout.current ??= api.auth.logout()
      .then(() => {})
      .catch((cause: unknown) => {
        if (!(cause instanceof TroveApiError && cause.status === 401)) throw cause;
      })
      .finally(() => { walletLogout.current = null; });
    return walletLogout.current;
  }, []);

  useEffect(() => {
    let active = true;
    const revision = sessionRevision.current;
    void api.blockchain.config().then((value) => { if (active) setConfig(value); })
      .catch((cause) => { if (active) setError(message(cause)); });
    void api.auth.me().then((value) => { if (active && revision === sessionRevision.current) setSession(value); })
      .catch((cause) => { if (active && cause instanceof TroveApiError && cause.status !== 401) setError(message(cause)); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (selectedWallet) return;
    let saved: string | null = null;
    try { saved = sessionStorage.getItem(walletKey); } catch {}
    let active = true;
    const restore = async () => {
      const candidates = wallets.filter((wallet) => wallet.identity === saved);
      const candidate = saved === walletConnectId && walletConnectEnabled && config?.chainId === 11155111
        ? await getWalletConnect(false) : candidates.length === 1 ? candidates[0] : null;
      if (candidate && active && !activeAction.current) setSelectedWallet(candidate);
    };
    void restore().catch(() => {});
    return () => { active = false; };
  }, [config, selectedWallet, wallets]);

  useEffect(() => {
    const wallet = selectedWallet?.provider;
    if (!wallet) return;
    let active = true;
    let revision = 0;
    let retry: ReturnType<typeof setTimeout>;
    const update = (account: WalletAccount | null) => {
      setWalletAccount((previous) => previous?.walletAddress === account?.walletAddress &&
        previous?.chainId === account?.chainId ? previous : account);
      setWalletChecked(true);
    };
    const sync = (expected?: { address?: string; chainId?: number }) => {
      const current = ++revision;
      clearTimeout(retry);
      const read = async (attempt: number) => {
        const account = await readWallet(wallet).catch(() => null);
        if (!active || revision !== current) return;
        const matches = (!expected?.address || account?.walletAddress.toLowerCase() === expected.address.toLowerCase()) &&
          (!expected?.chainId || account?.chainId === expected.chainId);
        if (matches) update(account);
        else if (attempt < 3) retry = setTimeout(() => { void read(attempt + 1); }, 250);
        else update(null);
      };
      void read(0);
    };
    const accountsChanged = (accounts: string[]) => {
      setError("");
      if (accounts.length === 0) disconnect();
      else {
        setWalletChecked(false);
        setWalletAccount(null);
        sync({ address: accounts[0] });
      }
    };
    const chainChanged = (chain: string) => {
      setWalletChecked(false);
      setWalletAccount(null);
      sync({ chainId: Number(chain) });
    };
    const disconnect = () => {
      revision++;
      clearTimeout(retry);
      update(null);
    };
    const focus = () => { sync(); };
    const visible = () => { if (document.visibilityState === "visible") focus(); };
    wallet.on?.("accountsChanged", accountsChanged);
    wallet.on?.("chainChanged", chainChanged);
    wallet.on?.("disconnect", disconnect);
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", visible);
    sync();
    return () => {
      active = false;
      clearTimeout(retry);
      wallet.removeListener?.("accountsChanged", accountsChanged);
      wallet.removeListener?.("chainChanged", chainChanged);
      wallet.removeListener?.("disconnect", disconnect);
      window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [selectedWallet]);

  const connected = selectedWallet ? walletAccount : null;
  useEffect(() => {
    if (!connected || config?.chainId !== connected.chainId) return;
    let active = true;
    void readBalance(config, connected).then((wei) => {
      if (active) setBalance({ account: connected, wei });
    }).catch(() => {});
    return () => { active = false; };
  }, [config, connected, epoch]);

  const authenticated = connected && config?.chainId === connected.chainId && session &&
    session.walletAddress.toLowerCase() === connected.walletAddress.toLowerCase() ? session : null;
  useEffect(() => {
    if (!walletChecked || !selectedWallet || !session || authenticated) return;
    void logoutWallet().then(() => {
      setSession((current) => current === session ? null : current);
    }).catch((cause) => setError(message(cause)));
  }, [authenticated, logoutWallet, selectedWallet, session, walletChecked]);

  useEffect(() => {
    const open = (event: Event) => {
      event.preventDefault();
      setWalletOpen(true);
    };
    window.addEventListener("trove:choose-wallet", open);
    return () => window.removeEventListener("trove:choose-wallet", open);
  }, []);

  useEffect(() => {
    if (!pendingIndexHash) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      const result = await api.blockchain.transaction(pendingIndexHash).catch(() => null);
      if (!active) return;
      if (result?.status === "indexed" || result?.status === "reverted") {
        const status = result.status === "indexed" ? "Indexed" : "Transaction reverted";
        setNotice((current) => current.includes(pendingIndexHash) ? status + " · " + pendingIndexHash : current);
        setPendingIndexHash((current) => current === pendingIndexHash ? null : current);
        setEpoch((previous) => previous + 1);
        return;
      }
      timer = setTimeout(check, 4_000);
    };
    void check();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [pendingIndexHash]);

  const run: Action = (work) => {
    if (activeAction.current) return;
    activeAction.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    void work().then(() => setEpoch((previous) => previous + 1)).catch((cause) => setError(message(cause))).finally(() => {
      activeAction.current = false;
      setBusy(false);
    });
  };
  const execute: Execute = async (target, data, value) => {
    if (!config || !authenticated || !selectedWallet) throw new Error("Sign in with your selected testnet account first.");
    const hash = await sendTestnetTransaction(config, authenticated, selectedWallet.provider, target, data, setNotice, value);
    setNotice("Confirmed on-chain · TROVE will refresh after indexing · " + hash);
    setPendingIndexHash(hash);
  };
  const listArtwork: ListArtwork = async (collectionAddress, tokenId, price) => {
    if (!config?.marketplace || !authenticated || !selectedWallet) throw new Error("Sign in with your selected testnet account first.");
    const collection = getAddress(collectionAddress);
    const marketplace = getAddress(config.marketplace);
    if (!await hasListingApproval(config, authenticated, selectedWallet.provider, collection, tokenId, marketplace)) {
      setNotice("Approve this NFT in " + selectedWallet.name + " to allow TROVE to sell it.");
      await execute(collection, encodeFunctionData({ abi: troveNFTAbi, functionName: "approve", args: [marketplace, tokenId] }));
    }
    setNotice("Confirm the listing in " + selectedWallet.name + ".");
    await execute(marketplace, encodeFunctionData({ abi: troveMarketplaceAbi, functionName: "listNFT", args: [collection, tokenId, price] }));
  };
  const closeWallet = () => {
    setWalletOpen(false);
    const url = new URL(window.location.href);
    if (url.searchParams.has("wallet")) {
      url.searchParams.delete("wallet");
      window.history.replaceState(null, "", url);
    }
  };
  const selectWallet = (wallet: BrowserWallet, next: WalletAccount) => {
    rememberWallet(wallet);
    setSelectedWallet(wallet);
    setWalletAccount(next);
    setWalletChecked(true);
    closeWallet();
  };
  const connect = (wallet: BrowserWallet) => run(async () => {
    const details = config ?? await api.blockchain.config();
    setConfig(details);
    const incompatibility = networkHint(details, wallet);
    if (incompatibility) throw new Error(incompatibility);
    selectWallet(wallet, await connectWallet(wallet));
  });
  const connectRemote = () => run(async () => {
    if (config?.chainId !== 11155111) throw new Error("WalletConnect requires Ethereum Sepolia.");
    closeWallet();
    const wallet = await getWalletConnect(true);
    const account = wallet && await readWallet(wallet.provider);
    if (!wallet || !account) throw new Error("Authorize a Sepolia account in your WalletConnect wallet.");
    selectWallet(wallet, account);
  });

  const switchChain = () => run(async () => {
    if (!config || !selectedWallet) throw new Error("Connect a wallet first.");
    setWalletAccount(await switchNetwork(config, selectedWallet));
  });
  const authenticate = () => run(async () => {
    if (!config || !selectedWallet || !connected) throw new Error("Connect a wallet first.");
    sessionRevision.current++;
    if (walletLogout.current || session) {
      await logoutWallet();
      setSession(null);
    }
    setNotice("Sign the TROVE sign-in message in " + selectedWallet.name + ".");
    const next = await signIn(config, selectedWallet, connected.walletAddress);
    if (!await matchesSession(config, next, selectedWallet.provider).catch(() => false)) {
      await logoutWallet();
      throw new Error("The wallet changed during sign-in. Sign in with the current account.");
    }
    setSession(next);
    setNotice("Signed in · " + next.walletAddress);
  });

  const signOut = () => run(async () => {
    await logoutWallet();
    setSession(null);
  });
  const disconnect = () => run(async () => {
    rememberWallet();
    setSelectedWallet(null);
    setWalletAccount(null);
    setWalletChecked(false);
    if (session || walletLogout.current) await logoutWallet();
    setSession(null);
    await selectedWallet?.disconnect?.();
  });
  return { config, connected, balanceWei: balance?.account === connected ? balance.wei : null, authenticated, selectedWallet,
    walletOpen, wallets, epoch, error, notice, busy,
    setError, setNotice, setWalletOpen, run, execute, listArtwork, closeWallet, connect, switchChain, authenticate,
    connectRemote, disconnect, signOut, refreshData };
}

export function WalletPicker({ state, buyer }: {
  state: ReturnType<typeof useTestnetWallet>;
  buyer?: boolean;
}) {
  const { walletOpen, closeWallet, setError, busy, wallets, config, connect, connectRemote, error } = state;
  if (!walletOpen) return null;
  return <Dialog title="Connect a browser wallet" onClose={() => { if (!busy) { setError(""); closeWallet(); } }}>
      <p>{buyer ? "Select a different account in your wallet extension, then connect it here." : "Choose an Ethereum wallet detected in this browser."}</p>
      {wallets.length ? <div className="wallet-options browser-wallet-options">{wallets.map((wallet) => {
        const hint = networkHint(config, wallet);
        return <div key={wallet.id}>
          <button type="button" className="button ghost" disabled={busy || !!hint} onClick={() => connect(wallet)}>{wallet.name}</button>
          {hint && <p className="muted">{hint}</p>}
          {!hint && wallet.phantom && config?.chainId === 11155111 && <p className="muted">Enable Testnet Mode and select Ethereum Sepolia in Phantom.</p>}
        </div>;
      })}</div> : <p className="muted">No Ethereum wallet detected. Open this page in a browser with your wallet extension enabled.</p>}
      {walletConnectEnabled && config?.chainId === 11155111 &&
        <button type="button" className="button ghost" disabled={busy} onClick={connectRemote}>WalletConnect</button>}
      {error && <p className="negative" role="alert">{error}</p>}
      {busy && <p role="status">Check your wallet to continue.</p>}
      <button type="button" className="button ghost drawer-apply" disabled={busy} onClick={discoverWallets}>Detect again</button>
    </Dialog>;
}
