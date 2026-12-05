import type { TrovePublicClient } from '@trove/blockchain';
import type { PrismaClient } from '@trove/database';
import { describe, expect, it, vi } from 'vitest';
import { Indexer } from '../src/indexer.js';

describe('finalized indexer policy', () => {
  it('keeps the checkpoint when the finality RPC is unavailable', async () => {
    const getBlock = vi.fn().mockRejectedValue(new Error('finalized block unavailable'));
    const getLogs = vi.fn();
    const cursor = vi.fn().mockResolvedValue(null);
    const transaction = vi.fn();
    const indexer = new Indexer(
      {
        indexerCursor: { findUnique: cursor },
        $transaction: transaction,
      } as unknown as PrismaClient,
      { getBlockNumber: async () => 100n, getBlock, getLogs } as unknown as TrovePublicClient,
      {
        chainId: 11155111,
        factory: '0x0000000000000000000000000000000000000001',
        marketplace: '0x0000000000000000000000000000000000000002',
        startBlock: 1n,
        batchSize: 100,
        confirmationDepth: 1,
        finalityMode: 'finalized',
        maxReorgDepth: 256,
      },
      { info: vi.fn(), warn: vi.fn() },
    );

    await expect(indexer.syncOnce()).rejects.toThrow('finalized block unavailable');
    expect(getBlock).toHaveBeenCalledWith({ blockTag: 'finalized' });
    expect(getLogs).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });
});
