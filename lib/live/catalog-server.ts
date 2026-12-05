import { isAddress } from "viem";
import { createTroveClient } from "@/backend/packages/api-client/src/index";
import manifest from "@/backend/packages/contracts/deployments/11155111.json";

export async function catalogDeployment() {
  const upstream = process.env.TROVE_API_URL;
  if (!upstream) return null;
  if (manifest.chainId !== 11155111 || !isAddress(manifest.admin) ||
      !isAddress(manifest.marketplace) || !isAddress(manifest.factory)) return null;
  const client = createTroveClient(upstream, (input, init) => fetch(input, { ...init, cache: "no-store" }));
  const config = await client.blockchain.config();
  if (config.chainId !== manifest.chainId ||
      config.marketplace?.toLowerCase() !== manifest.marketplace.toLowerCase() ||
      config.collectionFactory?.toLowerCase() !== manifest.factory.toLowerCase()) return null;
  return { client, publisher: manifest.admin };
}
