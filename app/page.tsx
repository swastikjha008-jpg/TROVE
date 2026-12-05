import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Compass, Gem, WandSparkles } from "lucide-react";
import { Component as Hero } from "@/components/ui/modren-and-stunning-hero-section";
import { FeaturedCarousel } from "@/components/collections/collections";
import { HomeGallery } from "@/components/home/gallery";
import { Network, Price } from "@/components/brand/marks";
import { collections } from "@/lib/data/market";

const features = [
  { title: "Discover", text: "Explore curated collections from independent digital artists.", icon: Compass, href: "/explore" },
  { title: "Collect", text: "Build a collection that reflects your taste and interests.", icon: Gem, href: "/collections" },
  { title: "Create", text: "Turn your artwork into a digital collectible in the TROVE studio.", icon: WandSparkles, href: "/create" },
];

export default function HomePage() {
  return <>
    <Hero/>
    <section className="shell section">
      <div className="section-heading"><div><p className="eyebrow">Featured collections</p><h2>Curated for the curious.</h2></div><Link className="text-link" href="/collections">All collections <ArrowUpRight size={16}/></Link></div>
      <FeaturedCarousel/>
    </section>
    <section className="shell section">
      <div className="section-heading"><div><p className="eyebrow">Trending collections</p><h2>Making waves.</h2></div><Link className="text-link" href="/activity">Marketplace activity <ArrowUpRight size={16}/></Link></div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th scope="col">Collection</th><th scope="col">Floor price</th><th scope="col">Demo volume</th><th scope="col">24h change</th></tr></thead><tbody>
        {collections.map((collection, index) => <tr key={collection.slug}><td><Link className="table-item" href={"/collections/" + collection.slug}><span className="rank">{index + 1}</span><Image src={collection.avatar} alt="" width={44} height={44}/><span>{collection.name}<small>{collection.creator.name}</small></span></Link></td>
          <td><Price value={collection.floor}/></td><td><Price value={collection.volume}/></td><td className={collection.change > 0 ? "positive" : "negative"}>{collection.change > 0 ? "+" : ""}{collection.change}%</td></tr>)}
      </tbody></table></div>
    </section>
    <section className="shell section">
      <div className="section-heading"><div><p className="eyebrow">The marketplace</p><h2>Find your next treasure.</h2></div><Link className="text-link" href="/explore">Explore NFTs <ArrowUpRight size={16}/></Link></div>
      <HomeGallery/>
    </section>
    <section className="shell section">
      <div className="section-heading"><div><p className="eyebrow">How TROVE works</p><h2>Your art. Your ownership.</h2></div></div>
      <div className="feature-grid">{features.map(({ title, text, icon: Icon, href }) => <Link className="feature" href={href} key={title}><Icon size={25}/><h3>{title}</h3><p>{text}</p><ArrowUpRight className="feature-arrow" size={18}/></Link>)}</div>
    </section>
    <section className="shell section creator-section"><div className="creator-banner">
      <Network label="Ethereum Sepolia · Demo"/><h2>Create something extraordinary.</h2><p>Bring your imagination on-chain.</p><Link className="button primary" href="/create">Start Creating <ArrowUpRight size={17}/></Link>
    </div></section>
  </>;
}
