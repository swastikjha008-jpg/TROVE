import { catalogDeployment } from "@/lib/live/catalog-server";
import { catalogTrait } from "@/lib/live/catalog";
import { marketplace } from "@/lib/data/market";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!marketplace.nft(id)) return Response.json({ error: "Unknown catalog artwork." }, { status: 404 });
  const headers = { "cache-control": "no-store" };
  try {
    const deployment = await catalogDeployment();
    if (!deployment) return Response.json({ publisher: null, owner: null, listing: null }, { headers });
    const query = { trait: catalogTrait + ":" + id, creator: deployment.publisher, limit: 1 };
    const [listings, tokens] = await Promise.all([
      deployment.client.marketplace.listings({ ...query, sort: "price_asc" }),
      deployment.client.nfts.list(query),
    ]);
    const listing = listings.items[0] ?? null;
    return Response.json({ publisher: deployment.publisher, owner: listing?.nft.ownerAddress ?? tokens.items[0]?.ownerAddress ?? null, listing }, { headers });
  } catch {
    return Response.json({ error: "Could not check Sepolia listings. Try again shortly." }, { status: 502, headers });
  }
}
