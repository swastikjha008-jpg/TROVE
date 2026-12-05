import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/layout/page-header";
import { TestnetMarketplace } from "@/components/live/testnet";
import { catalogDeployment } from "@/lib/live/catalog-server";
import { marketplace } from "@/lib/data/market";

export const metadata = { title: "Testnet marketplace" };

export default async function TestnetPage({ searchParams }: { searchParams: Promise<{ wallet?: string; publish?: string }> }) {
  await connection();
  const enabled = !!process.env.TROVE_API_URL;
  const base = process.env.TROVE_IPFS_GATEWAY ?? "https://gateway.pinata.cloud";
  const gateway = new URL(base);
  const query = await searchParams;
  const artwork = query.publish ? marketplace.nft(query.publish) : undefined;
  const deployment = artwork ? await catalogDeployment().catch(() => null) : null;
  const draft = artwork && deployment ? {
    id: artwork.id, name: artwork.name, description: artwork.description,
    art: artwork.art, category: artwork.category, publisher: deployment.publisher,
  } : undefined;
  return <div className="shell page">
    <PageHeader label="Ethereum testnet" title="Testnet marketplace" description="Browse indexed collections and trade testnet artwork using an Ethereum wallet."/>
    {enabled ? <TestnetMarketplace key={draft?.id ?? "testnet"} gateway={gateway.origin} showWallet={query.wallet === "1"} draft={draft}/> : <div className="empty">
      <h2>Testnet services are offline</h2><p>Start the TROVE V2 services and configure TROVE_API_URL to connect.</p>
      <Link className="button primary" href="/explore">Browse demo artworks</Link>
    </div>}
  </div>;
}
