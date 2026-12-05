import type { Address, EIP1193Provider, Hex } from "viem";
import { BaseError, ContractFunctionRevertedError, TransactionReceiptNotFoundError, createPublicClient, createWalletClient, custom, getAddress, http, numberToHex, parseEventLogs } from "viem";
import { foundry, sepolia } from "viem/chains";
import { createSiweMessage } from "viem/siwe";
import { createTroveClient } from "@/backend/packages/api-client/src/index";
import type { ListingDto } from "@trove/shared";
import { troveMarketplaceAbi, troveNFTAbi } from "@/backend/packages/blockchain/src/abi/index";
import type { BrowserWallet } from "./wallets";

export const api = createTroveClient("");
export type ChainConfig = Awaited<ReturnType<typeof api.blockchain.config>>;
export type Session = Awaited<ReturnType<typeof api.auth.me>>;
export type WalletAccount = { walletAddress: Address; chainId: number };

export function imageUrl(uri: string | null, gateway: string) {
  if (!uri) return undefined;
  const path = uri.match(/^ipfs:\/\/([A-Za-z0-9-]+(?:\/[A-Za-z0-9._-]+)*)$/)?.[1];
  if (!path || path.split("/").some((part) => part === "." || part === "..")) return undefined;
  return /^localmock-[0-9a-f]{64}$/.test(path)
    ? "/api/v1/media/" + path : gateway + "/ipfs/" + path;
}

function chainFor(config: ChainConfig) {
  if (config.chainId === foundry.id) return foundry;
  if (config.chainId === sepolia.id) return sepolia;
  throw new Error("TROVE supports Anvil and Sepolia for testnet transactions.");
}

export function networkHint(config: ChainConfig | null, wallet: BrowserWallet) {
  if (wallet.phantom && config?.chainId === foundry.id) return "Phantom requires Sepolia. Choose a wallet with custom network support for local Anvil.";
  return null;
}

export async function matchesSession(config: ChainConfig, session: Session, provider: EIP1193Provider) {
  return matchesWallet(config, session.walletAddress, provider);
}

export async function readWallet(provider: EIP1193Provider): Promise<WalletAccount | null> {
  const wallet = createWalletClient({ transport: custom(provider, { retryCount: 0 }) });
  const [accounts, chainId] = await Promise.all([wallet.getAddresses(), wallet.getChainId()]);
  return accounts[0] ? { walletAddress: getAddress(accounts[0]), chainId } : null;
}

async function matchesWallet(config: ChainConfig, address: string, provider: EIP1193Provider) {
  const account = await readWallet(provider);
  return account?.chainId === config.chainId && account.walletAddress === getAddress(address);
}

export async function connectWallet(selection: BrowserWallet) {
  const wallet = createWalletClient({ transport: custom(selection.provider, { retryCount: 0 }) });
  await wallet.requestAddresses();
  const account = await readWallet(selection.provider);
  if (!account) throw new Error("Authorize an Ethereum account in " + selection.name + " and try again.");
  return account;
}

export async function switchNetwork(config: ChainConfig, selection: BrowserWallet) {
  const incompatible = networkHint(config, selection);
  if (incompatible) throw new Error(incompatible);
  const { provider } = selection;
  const chain = chainFor(config);
  const wallet = createWalletClient({ chain, transport: custom(provider, { retryCount: 0 }) });
  if (await wallet.getChainId() !== chain.id) {
    const chainId = numberToHex(chain.id);
    try {
      await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
      if (code === 4001) throw new Error("Network switch was declined in " + selection.name + ".");
      if (code === 4902 && chain.id === foundry.id && ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)) {
        await wallet.addChain({ chain });
        if (await wallet.getChainId() !== chain.id) await wallet.switchChain({ id: chain.id });
      } else if (selection.phantom && chain.id === sepolia.id) {
        throw new Error("In Phantom, turn on Testnet Mode in Developer Settings and choose Ethereum Sepolia.");
      } else {
        throw new Error("Switch " + selection.name + " to " + chain.name + " and try again.");
      }
    }
  }
  if (await wallet.getChainId() !== chain.id) throw new Error("Select " + chain.name + " in your wallet and try again.");
  return readWallet(provider);
}

export async function signIn(config: ChainConfig, selection: BrowserWallet, account: Address) {
  const { provider } = selection;
  const chain = chainFor(config);
  const wallet = createWalletClient({ chain, transport: custom(provider, { retryCount: 0 }) });
  if (!await matchesWallet(config, account, provider)) throw new Error("Select the account you want to sign in with on the configured testnet.");
  const { nonce } = await api.auth.nonce();
  const message = createSiweMessage({
    address: account, chainId: chain.id, domain: window.location.host, uri: window.location.origin,
    version: "1", nonce, statement: "Sign in to TROVE.",
  });
  if (!await matchesWallet(config, account, provider)) throw new Error("The selected wallet changed before sign-in.");
  const signature = await wallet.signMessage({ account, message });
  if (!await matchesWallet(config, account, provider)) throw new Error("The selected wallet changed during sign-in.");
  return api.auth.verify(message, signature);
}

function publicRpc(config: ChainConfig) {
  const chain = chainFor(config);
  const url = chain.id === sepolia.id
    ? process.env.NEXT_PUBLIC_TROVE_SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com"
    : undefined;
  return createPublicClient({ chain, transport: http(url), cacheTime: 0 });
}

export async function readBalance(config: ChainConfig, account: WalletAccount) {
  const client = publicRpc(config);
  if (await client.getChainId() !== account.chainId) throw new Error("The read RPC is on the wrong network.");
  return client.getBalance({ address: account.walletAddress });
}

export async function sendTestnetTransaction(
  config: ChainConfig, session: Session, provider: EIP1193Provider, target: string, data: Hex, notice: (status: string) => void, value?: bigint,
) {
  const chain = chainFor(config);
  const transport = custom(provider, { retryCount: 0 });
  const wallet = createWalletClient({ chain, transport });
  const publicClient = publicRpc(config);
  const account = getAddress(session.walletAddress);
  if (!await matchesSession(config, session, provider)) {
    throw new Error("Switch to your signed-in account and the configured testnet.");
  }
  const to: Address = getAddress(target);
  await publicClient.call({ account, to, data, value });
  if (!await matchesSession(config, session, provider)) {
    throw new Error("The selected wallet changed before approval. Reconnect and try again.");
  }
  const hash = await wallet.sendTransaction({ account, to, data, value });
  notice("Submitted " + hash + " · waiting for confirmation");
  const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000, onReplaced(replacement) {
    notice("Replacement transaction · " + replacement.transaction.hash);
  } });
  if (receipt.status !== "success") throw new Error("The transaction reverted on-chain.");
  const transaction = await publicClient.getTransaction({ hash: receipt.transactionHash });
  if (!transaction.to || getAddress(transaction.to) !== to || getAddress(transaction.from) !== account ||
      transaction.input !== data || transaction.value !== (value ?? BigInt(0))) {
    throw new Error("The wallet transaction was cancelled or replaced by a different action.");
  }
  return receipt.transactionHash;
}

export async function hasListingApproval(
  config: ChainConfig, session: Session, provider: EIP1193Provider, collection: Address, tokenId: bigint, marketplace: Address,
) {
  if (!await matchesSession(config, session, provider)) {
    throw new Error("Switch to your signed-in account and the configured testnet.");
  }
  const client = createPublicClient({ chain: chainFor(config), transport: custom(provider) });
  const [approved, operator] = await Promise.all([
    client.readContract({ address: collection, abi: troveNFTAbi, functionName: "getApproved", args: [tokenId] }),
    client.readContract({ address: collection, abi: troveNFTAbi, functionName: "isApprovedForAll", args: [getAddress(session.walletAddress), marketplace] }),
  ]);
  return getAddress(approved) === marketplace || operator;
}

export class ListingChangedError extends Error {
  constructor() {
    super("This listing changed. Review the latest price and availability before buying.");
  }
}

export async function preparePurchase(config: ChainConfig, selection: BrowserWallet, account: WalletAccount, preview: ListingDto) {
  if (preview.chainId !== config.chainId || !config.marketplace ||
      getAddress(preview.marketplaceAddress) !== getAddress(config.marketplace)) throw new ListingChangedError();
  const buyer = account.walletAddress;
  if (!await matchesWallet(config, buyer, selection.provider)) throw new Error("Check the selected buyer account and network.");
  const marketplace = getAddress(config.marketplace);
  const collection = getAddress(preview.nft.collectionAddress);
  const tokenId = BigInt(preview.nft.tokenId);
  const listingId = BigInt(preview.onChainListingId);
  const amount = BigInt(preview.priceWei);
  const seller = getAddress(preview.sellerAddress);
  const client = publicRpc(config);
  if (await client.getChainId() !== config.chainId) throw new Error("The read RPC is on the wrong network.");
  const [listing, balance] = await Promise.all([
    client.readContract({ address: marketplace, abi: troveMarketplaceAbi, functionName: "getListing", args: [listingId] }),
    client.getBalance({ address: buyer }),
  ]);
  if (!listing.active || listing.listingId !== listingId || listing.price !== amount ||
      getAddress(listing.collection) !== collection || getAddress(listing.seller) !== seller || listing.tokenId !== tokenId) {
    throw new ListingChangedError();
  }
  if (seller === buyer) throw new Error("Use a different wallet to buy your own listing.");
  if (balance < amount) throw new Error("Insufficient ETH for the listing price.");
  const request = { address: marketplace, abi: troveMarketplaceAbi, functionName: "buyNFT",
    args: [listingId, amount], account: buyer, value: amount } as const;
  try {
    // The deployed purchase function checks owner, ownership version, approval and pause state.
    const [, gas, fees] = await Promise.all([
      client.simulateContract(request),
      client.estimateContractGas(request),
      client.estimateFeesPerGas(),
    ]);
    const { maxFeePerGas, maxPriorityFeePerGas } = fees;
    const fee = gas * maxFeePerGas;
    if (balance < amount + fee) throw new Error("Insufficient ETH for the listing price and estimated network fee.");
    return { config, buyer, marketplace, collection, tokenId, listingId, seller, amount, fee,
      request: { ...request, gas, maxFeePerGas, maxPriorityFeePerGas, type: "eip1559" as const } };
  } catch (error) {
    const revert = error instanceof BaseError && error.walk((cause) => cause instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      if (["ListingNotActive", "StaleListing", "NotApproved", "PriceMismatch"].includes(revert.data?.errorName ?? "")) throw new ListingChangedError();
      throw new Error("Purchase unavailable · " + (revert.data?.errorName ?? "Marketplace rejected the transaction"));
    }
    throw error;
  }
}

export type PreparedPurchase = Awaited<ReturnType<typeof preparePurchase>>;
export type PurchaseIntent = Pick<PreparedPurchase, "buyer" | "marketplace" | "collection" | "tokenId" | "listingId" | "seller" | "amount">;
export class PurchaseVerificationError extends Error {}

export async function submitPurchase(purchase: PreparedPurchase, selection: BrowserWallet) {
  const { config, buyer, request } = purchase;
  const chain = chainFor(config);
  const wallet = createWalletClient({ chain, transport: custom(selection.provider, { retryCount: 0 }) });
  if (!await matchesWallet(config, buyer, selection.provider)) throw new Error("The buyer account or network changed. Review the purchase again.");
  return wallet.writeContract({ ...request, account: buyer, chain });
}

export async function verifyPurchase(config: ChainConfig, purchase: PurchaseIntent, hash: Hex, onHash: (replacement: Hex) => void) {
  const client = publicRpc(config);
  if (await client.getChainId() !== config.chainId) throw new Error("The read RPC is on the wrong network.");
  const receipt = await client.waitForTransactionReceipt({ hash, timeout: 120_000, onReplaced(replacement) {
    onHash(replacement.transaction.hash);
  } });
  if (receipt.status !== "success") throw new PurchaseVerificationError("The purchase reverted on-chain.");
  const sold = parseEventLogs({ abi: troveMarketplaceAbi, eventName: "NFTSold",
    logs: receipt.logs.filter((log) => getAddress(log.address) === purchase.marketplace) });
  if (!sold.some(({ args }) => args.listingId === purchase.listingId && getAddress(args.buyer) === purchase.buyer &&
      getAddress(args.seller) === purchase.seller && getAddress(args.collection) === purchase.collection &&
      args.tokenId === purchase.tokenId && args.price === purchase.amount)) {
    throw new PurchaseVerificationError("The transaction did not execute this purchase. It may have been replaced or cancelled.");
  }
  const [owner, listing, block] = await Promise.all([
    client.readContract({ address: purchase.collection, abi: troveNFTAbi, functionName: "ownerOf", args: [purchase.tokenId], blockNumber: receipt.blockNumber }),
    client.readContract({ address: purchase.marketplace, abi: troveMarketplaceAbi, functionName: "getListing", args: [purchase.listingId], blockNumber: receipt.blockNumber }),
    client.getBlock({ blockNumber: receipt.blockNumber, includeTransactions: false }),
  ]);
  if (block.hash !== receipt.blockHash) throw new Error("The purchase block changed. Check the transaction again.");
  if (getAddress(owner) !== purchase.buyer || listing.active) {
    throw new PurchaseVerificationError("The sale could not be verified against canonical NFT ownership and listing state.");
  }
  return { hash: receipt.transactionHash, blockNumber: receipt.blockNumber, blockHash: receipt.blockHash };
}

export async function purchaseFinality(config: ChainConfig, receipt: Awaited<ReturnType<typeof verifyPurchase>>) {
  const client = publicRpc(config);
  try {
    const block = await client.getBlock({ blockNumber: receipt.blockNumber });
    if (block.hash !== receipt.blockHash) return "orphaned";
    const current = await client.getTransactionReceipt({ hash: receipt.hash });
    if (current.blockHash !== receipt.blockHash) return "orphaned";
    const finalized = await client.getBlock({ blockTag: "finalized" });
    return finalized.number >= receipt.blockNumber ? "finalized" : "mined";
  } catch (error) {
    if (error instanceof TransactionReceiptNotFoundError) return "orphaned";
    throw error;
  }
}
