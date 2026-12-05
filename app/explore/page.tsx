import { Explore } from "@/components/marketplace/explore";
import { PageHeader } from "@/components/layout/page-header";
export const metadata = { title: "Explore", description: "Browse digital art and demo ETH listings on the TROVE marketplace." };

export default async function ExplorePage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q : q?.[0] ?? "";
  return <div className="shell page">
    <PageHeader label="Marketplace" title="Explore the extraordinary." description="Browse original digital artwork and demonstration listings."/>
    <Explore key={query} query={query}/>
  </div>;
}
