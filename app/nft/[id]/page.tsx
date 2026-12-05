import { notFound } from "next/navigation";
import { NFTDetail } from "@/components/marketplace/detail";
import { marketplace, nfts } from "@/lib/data/market";
type Props = { params: Promise<{ id: string }> };
export function generateStaticParams() { return nfts.map(({ id }) => ({ id })); }
export async function generateMetadata({ params }: Props) {
  const nft = marketplace.nft((await params).id);
  return { title: nft?.name ?? "Demo artwork", description: nft?.description };
}
export default async function NFTPage({ params }: Props) {
  const { id } = await params;
  const initial = marketplace.nft(id);
  if (!initial && !/^local-[\da-f-]{36}$/.test(id)) notFound();
  return <NFTDetail id={id} initial={initial}/>;
}
