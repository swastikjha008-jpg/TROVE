import {
  createPublicClient,
  formatEther,
  http,
  type Address,
  type Chain,
  type PublicClient,
} from 'viem';
import { foundry, sepolia } from 'viem/chains';

export * from './abi/index.js';

export const chains: Record<31337 | 11155111, Chain> = { 31337: foundry, 11155111: sepolia };
export type SupportedChainId = keyof typeof chains;

export interface Deployment {
  chainId: number;
  factory: Address;
  marketplace: Address;
  startBlock: number;
  feeRecipient: Address;
  admin: Address;
  transactions: { contract: string; hash: string; block: number }[];
}

export function makePublicClient(chainId: number, rpcUrl: string): PublicClient {
  const chain = chains[chainId as SupportedChainId];
  if (!chain) throw new Error(`Unsupported chain ${chainId}`);
  return createPublicClient({
    chain,
    transport: http(rpcUrl, { retryCount: 3, timeout: 15_000 }),
    cacheTime: 0,
  });
}
export type TrovePublicClient = PublicClient;

/** Fail fast if the RPC endpoint is for a different chain. */
export async function assertChainId(client: TrovePublicClient, expected: number): Promise<void> {
  const actual = await client.getChainId();
  if (actual !== expected)
    throw new Error(`RPC chain ID ${actual} does not match configured ${expected}`);
}

export type TransactionStatus = 'unknown' | 'pending' | 'confirmed' | 'indexed' | 'reverted';
export const formatWei = (wei: bigint | string): string => formatEther(BigInt(wei));
