/**
 * Deploys to a running Anvil node and writes deployments/31337.json.
 * Uses Anvil's unlocked accounts, so no private key is read or stored.
 * Pass --seed to also create demo data.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPublicClient, createWalletClient, http, type Address } from 'viem';
import { exportDeployment } from './export-deployment.js';

const rpc = process.env.ETHEREUM_RPC_URL ?? 'http://127.0.0.1:8545';
const client = createPublicClient({ transport: http(rpc) });
if ((await client.getChainId()) !== 31337)
  throw new Error('deploy-local only targets Anvil (31337)');

const accounts = (await createWalletClient({ transport: http(rpc) }).getAddresses()) as Address[];
const [deployer, treasury] = accounts as [Address, Address];
const manifestPath = 'packages/contracts/deployments/31337.json';

// Safe to re-run: keep the existing deployment if its code is still on chain.
if (existsSync(manifestPath)) {
  const old = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if ((await client.getCode({ address: old.marketplace })) !== undefined) {
    console.log('Contracts already deployed; nothing to do');
    process.exit(0);
  }
}

const forge = (script: string, env: Record<string, string>) =>
  execFileSync(
    'forge',
    ['script', script, '--rpc-url', rpc, '--broadcast', '--unlocked', '--sender', deployer],
    { cwd: 'packages/contracts', stdio: 'inherit', env: { ...process.env, ...env } },
  );

forge('script/Deploy.s.sol:Deploy', {
  MARKETPLACE_FEE_RECIPIENT: treasury,
  MARKETPLACE_ADMIN: deployer,
});

const manifest = exportDeployment(31337, treasury, deployer);

if (process.argv.includes('--seed')) {
  // Same directory and CID scheme as the local storage adapter.
  const dir = process.env.LOCAL_STORAGE_DIR ?? join(tmpdir(), 'trove-ipfs');
  mkdirSync(dir, { recursive: true });
  const store = (data: Buffer) => {
    const cid = `localmock-${createHash('sha256').update(data).digest('hex')}`;
    writeFileSync(join(dir, cid), data);
    return `ipfs://${cid}`;
  };
  const image = store(
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    ),
  );
  const tokenURI = store(
    Buffer.from(
      JSON.stringify({
        name: 'Local Demo Relic',
        description: 'Anvil seed data. Not a real or pinned asset.',
        image,
        category: 'Demo',
        attributes: [{ trait_type: 'Network', value: 'Anvil' }],
      }),
    ),
  );
  forge('script/SeedLocal.s.sol:SeedLocal', {
    COLLECTION_FACTORY_ADDRESS: manifest.factory,
    MARKETPLACE_CONTRACT_ADDRESS: manifest.marketplace,
    SEED_CREATOR: deployer,
    SEED_TOKEN_URI: tokenURI,
  });
}
console.log(
  `\nAdd to .env:\nCOLLECTION_FACTORY_ADDRESS=${manifest.factory}\nMARKETPLACE_CONTRACT_ADDRESS=${manifest.marketplace}\nDEPLOYMENT_START_BLOCK=${manifest.startBlock}`,
);
