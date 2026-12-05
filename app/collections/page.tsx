import { CollectionGrid } from "@/components/collections/collections";
import { PageHeader } from "@/components/layout/page-header";
export const metadata = { title: "Collections", description: "Explore the original digital art collections curated for TROVE." };

export default function CollectionsPage() {
  return <div className="shell page"><PageHeader label="Collections" title="Curated collections." description="Browse pixel portraits, illustrated avatars, digital sculptures, and celestial landscapes."/><CollectionGrid/></div>;
}
