export const catalogTrait = "TROVE Catalog ID";

export type CatalogDraft = {
  id: string;
  name: string;
  description: string;
  art: string;
  category: string;
  publisher: string;
};

export async function catalogImage(path: string) {
  if (!path.startsWith("/nfts/")) throw new Error("Choose a TROVE catalog image.");
  const response = await fetch(path, { credentials: "same-origin" });
  if (!response.ok) throw new Error("Could not load the catalog artwork.");
  const artwork = await response.blob();
  if (artwork.type !== "image/svg+xml") return artwork;

  const image = new Image();
  const url = URL.createObjectURL(artwork);
  try {
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The browser could not prepare the artwork.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      (file) => file ? resolve(file) : reject(new Error("The browser could not export the artwork.")), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}
