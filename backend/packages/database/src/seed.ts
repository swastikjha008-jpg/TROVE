/** Repeatable local seed. Seeds off-chain profile data only; chain data comes from the indexer. */
import { createDb } from './index.js';

const db = createDb(process.env.DATABASE_URL ?? 'postgresql://trove:trove@127.0.0.1:5432/trove');
const walletAddress = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266'; // Public Anvil account #0
await db.user.upsert({
  where: { walletAddress },
  update: {},
  create: {
    walletAddress,
    displayName: 'Local Demo Creator',
    bio: 'Anvil seed data. Not a real user.',
  },
});
await db.$disconnect();
console.log('Seeded local demo profile');
