import type { Category, Collection } from "./market";
import { characterVault } from "./character-vault";

type Artwork = { id: string; name: string; category: Category; alt: string };
export type AvatarEdition = {
  collection: Omit<Collection, "added" | "cover" | "alt" | "avatar" | "avatarAlt">;
  artworks: Artwork[];
  extension: "jpg" | "svg";
};
const archiveWorks: Artwork[] = [
  { id: "prism-shades", name: "Prism Shades", category: "Collectibles", alt: "Cartoon portrait with lavender hair, mirrored shades, and a mint hoodie" },
  { id: "blue-breaker", name: "Blue Breaker", category: "Collectibles", alt: "Cartoon portrait in dark wraparound sunglasses against a blue background" },
  { id: "yellow-stage", name: "Yellow Stage", category: "Art", alt: "Painted portrait with theatrical clown makeup and a yellow backdrop" },
  { id: "cyan-shroud", name: "Cyan Shroud", category: "Collectibles", alt: "Hooded skeleton with cyan sunglasses on a bright blue background" },
  { id: "shadow-pixel", name: "Shadow Pixel", category: "Pixel Art", alt: "Monochrome pixel portrait with a pink cheek and a black hood" },
  { id: "neon-headliner", name: "Neon Headliner", category: "Pixel Art", alt: "Spiky-haired pixel portrait in pink glasses against a violet grid" },
  { id: "marshals-cat", name: "Marshal’s Cat", category: "Pixel Art", alt: "Calico cat in a red military coat, rendered in pixels" },
  { id: "stormcaller", name: "Stormcaller", category: "Collectibles", alt: "Illustrated ape with white hair framed by cyan lightning" },
  { id: "red-web", name: "Red Web", category: "Collectibles", alt: "Red masked portrait against a web pattern on blue" },
  { id: "daydream-chip", name: "Daydream Chip", category: "Collectibles", alt: "Illustrated ape in a pink visor and hoodie under white clouds" },
  { id: "yellow-beak", name: "Yellow Beak", category: "Pixel Art", alt: "Yellow pixel duck on a deep teal background" },
  { id: "violet-cap", name: "Violet Cap", category: "Collectibles", alt: "Illustrated skull wearing a violet baseball cap" },
  { id: "chef-shades", name: "Chef Shades", category: "Pixel Art", alt: "Pixel portrait in a white chef hat and sunglasses against yellow" },
  { id: "bit-icons", name: "Bit Icons", category: "Pixel Art", alt: "Four pixel icons on a blue field, including a portrait, a shield, and a coin" },
  { id: "peach-dojo", name: "Peach Dojo", category: "Collectibles", alt: "White-haired illustrated ape against a peach patterned background" },
  { id: "frostline", name: "Frostline", category: "Pixel Art", alt: "Ape in a purple beanie and hoodie before a snowy pixel landscape" },
  { id: "lime-lounger", name: "Lime Lounger", category: "Pixel Art", alt: "Bright green pixel reptile with black sunglasses" },
  { id: "golden-snarl", name: "Golden Snarl", category: "Pixel Art", alt: "Angular gold pixel dog on a muted blue background" },
  { id: "cyan-collar", name: "Cyan Collar", category: "Collectibles", alt: "Illustrated skull with a bucket hat and bright cyan collar" },
  { id: "orbit-pastry", name: "Orbit Pastry", category: "Art", alt: "Playful hooded character surrounded by floating pastries on pink" },
];
const pixelWorks: Artwork[] = [
  { id: "moss-mechanic", name: "Moss Mechanic", category: "Pixel Art", alt: "Teal pixel axolotl with coral gills and yellow work overalls" },
  { id: "bubble-courier", name: "Bubble Courier", category: "Pixel Art", alt: "Lavender pixel pigeon in a coral courier jacket" },
  { id: "cinder-scout", name: "Cinder Scout", category: "Pixel Art", alt: "Orange pixel red panda with a turquoise scarf and climbing goggles" },
  { id: "signal-diver", name: "Signal Diver", category: "Pixel Art", alt: "Blue-green pixel diving robot with a luminous visor and antenna" },
  { id: "taffy-pilot", name: "Taffy Pilot", category: "Pixel Art", alt: "Pink pixel moth with lilac wings and a violet flight jacket" },
  { id: "moon-operator", name: "Moon Operator", category: "Pixel Art", alt: "Cream pixel rabbit with a purple headset and red bomber jacket" },
];

export const avatarEditions: AvatarEdition[] = [
  {
    collection: {
      slug: "avatar-archive", name: "Avatar Archive", creator: { name: "TROVE Archive" },
      description: "A selection of supplied character artwork, from crisp pixel portraits to illustrated avatars.",
      floor: .08, volume: 46.8, change: 7.3, accent: "#8ee5df",
    },
    artworks: archiveWorks,
    extension: "jpg",
  },
  {
    collection: {
      slug: "pixel-parade", name: "Pixel Parade", creator: { name: "TROVE Studio" },
      description: "Original pixel portraits of couriers, pilots, and other characters from the same imaginary city.",
      floor: .14, volume: 31.4, change: 5.2, accent: "#f5aee4",
    },
    artworks: pixelWorks,
    extension: "svg",
  },
  characterVault,
];
