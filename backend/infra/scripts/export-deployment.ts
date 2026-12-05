/** Build deployments/<chainId>.json from a real Forge broadcast. Never writes invented values. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

export function exportDeployment(chainId: number, feeRecipient: string, admin: string) {
  const run = JSON.parse(
    readFileSync(`packages/contracts/broadcast/Deploy.s.sol/${chainId}/run-latest.json`, 'utf8'),
  ) as {
    transactions: { contractName: string; contractAddress: string; hash: string }[];
    receipts: { transactionHash: string; blockNumber: string; status: string }[];
  };
  const transactions = run.transactions.map((tx) => {
    const receipt = run.receipts.find((r) => r.transactionHash === tx.hash);
    if (!receipt || Number(receipt.status) !== 1)
      throw new Error(`No successful receipt for ${tx.hash}`);
    return {
      contract: tx.contractName,
      address: tx.contractAddress,
      hash: tx.hash,
      block: Number(receipt.blockNumber),
    };
  });
  const find = (name: string) => {
    const tx = transactions.find((t) => t.contract === name);
    if (!tx) throw new Error(`${name} not found in broadcast`);
    return tx.address;
  };
  const manifest = {
    chainId,
    factory: find('TroveCollectionFactory'),
    marketplace: find('TroveMarketplace'),
    startBlock: Math.min(...transactions.map((t) => t.block)),
    feeRecipient,
    admin,
    transactions,
  };
  mkdirSync('packages/contracts/deployments', { recursive: true });
  writeFileSync(
    `packages/contracts/deployments/${chainId}.json`,
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  return manifest;
}

if (process.argv[1]?.endsWith('export-deployment.ts')) {
  const { CHAIN_ID, MARKETPLACE_FEE_RECIPIENT, MARKETPLACE_ADMIN } = process.env;
  if (!CHAIN_ID || !MARKETPLACE_FEE_RECIPIENT || !MARKETPLACE_ADMIN) {
    throw new Error('CHAIN_ID, MARKETPLACE_FEE_RECIPIENT and MARKETPLACE_ADMIN are required');
  }
  exportDeployment(Number(CHAIN_ID), MARKETPLACE_FEE_RECIPIENT, MARKETPLACE_ADMIN);
}
