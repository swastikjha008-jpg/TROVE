import { avatarEditions } from "./avatar-editions";
import studioEditions from "./studio-editions.json";

export const categories = ["Art", "Pixel Art", "Photography", "Generative", "Collectibles", "3D"] as const;
export type Category = typeof categories[number];
export type Creator = { name: string; address?: string };
export type NFTTrait = { type: string; value: string; rarity: number };
export type Listing = { price: number; listed: boolean };
export type NFT = Listing & {
  id: string; name: string; collection: string; category: Category; art: string; alt: string;
  description: string; creator: Creator; owner: string; added: number; traits: NFTTrait[];
  custom?: boolean; source?: "supplied-archive";
};
export type Collection = {
  slug: string; name: string; creator: Creator; description: string; cover: string; alt: string;
  avatar: string; avatarAlt: string;
  floor: number; volume: number; change: number; added: number; accent: string;
};
export const eventTypes = ["Sale", "Listing", "Mint", "Transfer"] as const;
export type EventType = typeof eventTypes[number];
export type MarketplaceActivity = { id: string; type: EventType; nft: NFT; amount?: number; from: string; to: string; at: number };
export type MarketplaceFilters = { query: string; category: string; collection: string; status: string; min: string; max: string };
export type TransactionState = "idle" | "pending" | "success" | "rejected";

export const demoAddress = "0x7A94322f098a689aF510D01E23946FBa94CB39D2";
export const shortAddress = (value: string) => value.length > 12 ? value.slice(0, 6) + "…" + value.slice(-4) : value;
export const artistAddress = "0x6D204792Ea004DAAC6391E9843CCB58ab8A2eF01";
const editions = [
  ["celestial-archive", "Celestial Archive", "Iris Vale", "Quiet transmissions from the edge of the observable universe.", "#c2affb", "Violet and copper celestial landscapes", 1.42, 138.4, 18.6],
  ["void-objects", "Void Objects", "Studio Null", "A collection of impossible metallic forms sculpted in the dark.", "#aebbe7", "Sculptural metal forms with silver highlights", 0.84, 96.2, 12.3],
  ["etherborn", "Etherborn", "Raster Sable", "After-hours portraits from a city that exists only in pixels.", "#dc9df2", "Pixel-art portraits in neon and shadow", 0.12, 82.7, 8.4],
  ["lost-realms", "Lost Realms", "Mira Sol", "Distant places remembered through shadow, light, and weather.", "#efba94", "Atmospheric landscapes with layered mountains", 0.36, 64.9, -3.2],
] as const;

type StudioEdition = { count: number; medium: Category; subject: string; alt: string; coverAlt: string; names: string[] };
const studio: Record<string, StudioEdition> = studioEditions as Record<string, StudioEdition>;
const collectionArtwork = (slug: string) => ({
  cover: `/collections/${slug}/cover.svg`,
  avatar: `/collections/${slug}/avatar.svg`,
  alt: studio[slug].coverAlt,
  avatarAlt: slug === "character-vault" ? "Illustrated portrait of Cristiano Ronaldo" : "",
});

const originalCollections: Collection[] = editions.map(([slug, name, artist, description, accent, , floor, volume, change], index) => ({
  slug, name, creator: { name: artist, address: artistAddress }, description, accent, floor, volume, change, added: index,
  ...collectionArtwork(slug),
}));

const avatarPath = (collection: string, artwork: string, extension: string) => `/nfts/${collection}/${artwork}.${extension}`;
const avatarCollections: Collection[] = avatarEditions.map(({ collection }, index) => ({
  ...collection,
  added: originalCollections.length + index,
  ...collectionArtwork(collection.slug),
}));

export const collections = [...originalCollections, ...avatarCollections];
export const featuredCollections = [...avatarCollections].reverse().concat(originalCollections);

const titles = [
  ["Event Horizon", "The Pale Signal", "Solar Wound", "Blue Hour", "Static Bloom", "Orbital Remains"],
  ["Soft Singularity", "Fold Study", "Fluid Relic", "Chrome Fossil", "Mirror Vessel", "Silent Knot"],
  ["Warden", "Ghost Signal", "Night Courier", "Sable Twin", "Neon Seer", "Rain Operator"],
  ["The Violet Pass", "Last Light", "Obsidian Coast", "Valley of Glass", "Stillwater", "Dawn Keep"],
];
const styles: Category[][] = [
  ["Generative", "Art", "Art", "Photography", "Generative", "Art"],
  ["3D", "3D", "Collectibles", "3D", "3D", "3D"],
  ["Pixel Art", "Collectibles", "Pixel Art", "Pixel Art", "Pixel Art", "Pixel Art"],
  ["Art", "Photography", "Photography", "Art", "Generative", "Art"],
];

const originalNFTs: NFT[] = originalCollections.flatMap((collection, row) => titles[row].map((name, index) => {
  const id = collection.slug + "-" + (index + 1);
  return {
    id, name, collection: collection.slug, category: styles[row][index], art: "/nfts/" + id + ".svg",
    alt: name + ", " + editions[row][5].toLowerCase(), description: collection.description + " Edition " + (index + 1) + " of six original studies.",
    creator: collection.creator, owner: index === 0 ? demoAddress : artistAddress,
    added: (5 - index) * 4 + row, listed: index !== 5, price: Number((collection.floor + index * (row === 0 ? 0.61 : 0.16)).toFixed(2)),
    traits: [
      { type: "Medium", value: styles[row][index], rarity: 16 + index * 3 },
      { type: "Edition", value: String(index + 1).padStart(2, "0"), rarity: 16.7 },
      { type: "Palette", value: ["Obsidian", "Violet", "Copper", "Cobalt", "Iridescent", "Silver"][index], rarity: 16.7 },
    ],
  };
}));

const avatarNFTs: NFT[] = avatarEditions.flatMap(({ collection, artworks, extension }) => artworks.map((artwork, index) => {
  const imported = extension === "jpg";
  return {
    ...artwork,
    id: collection.slug + "-" + artwork.id,
    collection: collection.slug,
    art: avatarPath(collection.slug, artwork.id, extension),
    description: artwork.alt + ". " + (imported ? "Artwork from the supplied archive. Original creator uncredited." : "An original portrait from the Pixel Parade collection."),
    creator: imported ? { name: "Uncredited" } : collection.creator,
    owner: artistAddress,
    listed: true,
    price: Number((collection.floor + index * .04).toFixed(2)),
    traits: imported ? [] : [{ type: "Edition", value: String(index + 1).padStart(2, "0"), rarity: 16.7 }],
    source: imported ? "supplied-archive" as const : undefined,
  };
})).map((nft, index) => ({ ...nft, added: originalNFTs.length + index }));

const series = ["Dusk", "Copper", "Echo", "Prism", "Glacier", "Ember", "Silver"];
const studioNFTs: NFT[] = collections.flatMap((collection, collectionIndex) => {
  const { count, medium, subject, alt, names } = studio[collection.slug];
  return Array.from({ length: count }, (_, index) => {
    const number = String(index + 1).padStart(2, "0");
    const title = names[index % names.length];
    return {
      id: `${collection.slug}-studio-${number}`,
      name: count === 1 ? title : series[Math.floor(index / names.length)] + " " + title,
      collection: collection.slug, category: medium, art: `/nfts/studio/${collection.slug}/${number}.svg`, alt,
      description: subject + " " + number + " in the TROVE Studio series for " + collection.name + ".",
      creator: { name: "TROVE Studio" }, owner: artistAddress,
      added: originalNFTs.length + avatarNFTs.length + index * collections.length + collectionIndex,
      listed: true, price: Number((collection.floor + .04 + (index % 12) * .035).toFixed(2)),
      traits: [{ type: "Studio study", value: number, rarity: Number((100 / count).toFixed(1)) }],
    };
  });
});

export const nfts: NFT[] = [...originalNFTs, ...avatarNFTs, ...studioNFTs];

export const activity: MarketplaceActivity[] = originalNFTs.slice(0, 16).map((nft, index) => ({
  id: "event-" + index, type: eventTypes[index % 4], nft, amount: index % 4 < 2 ? nft.price : undefined,
  from: artistAddress, to: index % 2 ? artistAddress : demoAddress, at: (index + 1) * 11,
}));

export const marketplace = {
  collection: (slug: string) => collections.find((collection) => collection.slug === slug),
  nft: (id: string) => nfts.find((nft) => nft.id === id),
  items: (slug: string) => nfts.filter((nft) => nft.collection === slug),
  events: (id: string) => activity.filter((event) => event.nft.id === id),
};

