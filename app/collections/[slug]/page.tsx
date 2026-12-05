import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Price, Network } from "@/components/brand/marks";
import { CollectionNFTGrid } from "@/components/marketplace/cards";
import { collections, marketplace } from "@/lib/data/market";
type Props = { params: Promise<{ slug: string }> };
export function generateStaticParams() { return collections.map(({ slug }) => ({ slug })); }
export async function generateMetadata({ params }: Props) {
  const collection = marketplace.collection((await params).slug);
  return { title: collection?.name ?? "Collection", description: collection?.description };
}

export default async function CollectionPage({ params }: Props) {
  const { slug } = await params;
  const collection = marketplace.collection(slug);
  if (!collection) notFound();
  const items = marketplace.items(slug);
  return <div className="shell page">
    <Link href="/collections" className="text-link back-link"><ArrowLeft size={17}/> Collections</Link>
    <div className="collection-hero"><Image src={collection.cover} alt={collection.alt} fill priority unoptimized sizes="100vw"/></div>
    <div className="collection-detail-head">
      <Image className="detail-avatar" src={collection.avatar} alt={collection.avatarAlt} width={88} height={88}/>
      <Network label="Ethereum Sepolia · Demo"/>
      <h1>{collection.name}</h1><p className="muted">By {collection.creator.name}</p><p>{collection.description}</p>
      <dl className="stats"><div><dt>Artworks</dt><dd>{items.length}</dd></div><div><dt>Floor price</dt><dd><Price value={collection.floor}/></dd></div><div><dt>Demo volume</dt><dd><Price value={collection.volume}/></dd></div></dl>
    </div>
    <section className="section compact"><div className="section-heading"><h2>Artworks</h2></div><CollectionNFTGrid slug={slug} items={items}/></section>
  </div>;
}
