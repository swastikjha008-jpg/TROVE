import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createPublicClient, getAddress, http, keccak256, parseAbi } from "viem";
import { sepolia } from "viem/chains";

const manifest = JSON.parse(await readFile(new URL("../backend/packages/contracts/deployments/11155111.json", import.meta.url)));
const client = createPublicClient({
  chain: sepolia,
  transport: http(process.env.ETHEREUM_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com"),
});
const market = parseAbi([
  "function factory() view returns (address)",
  "function paused() view returns (bool)",
  "struct Listing { uint256 listingId; address collection; uint256 tokenId; address seller; uint256 price; bool active; uint256 ownershipVersion; uint16 feeBps; address feeRecipient; uint256 createdAt; }",
  "function getListing(uint256 listingId) view returns (Listing)",
]);

assert.equal(await client.getChainId(), manifest.chainId);
const blockNumber = await client.getBlockNumber();
for (const [contract, address] of [["TroveCollectionFactory", manifest.factory], ["TroveMarketplace", manifest.marketplace]]) {
  const code = await client.getCode({ address, blockNumber });
  assert.ok(code?.length > 2, contract + " is missing bytecode");
  const artifact = await readFile(new URL("../backend/packages/contracts/out/" + contract + ".sol/" + contract + ".json", import.meta.url), "utf8")
    .then(JSON.parse).catch((error) => { if (error.code !== "ENOENT") throw error; });
  let matchesLocal = null;
  if (artifact) {
    const runtime = artifact.deployedBytecode;
    const normalize = (value) => {
      const bytes = value.slice(2).toLowerCase().split("");
      for (const { start, length } of Object.values(runtime.immutableReferences ?? {}).flat()) {
        bytes.fill("0", start * 2, (start + length) * 2);
      }
      return bytes.join("");
    };
    matchesLocal = normalize(code) === normalize(runtime.object);
    if (!matchesLocal) process.exitCode = 1;
  }
  console.log(JSON.stringify({ contract, address, codeHash: keccak256(code), matchesLocal }));
}
const query = { address: manifest.marketplace, abi: market, blockNumber };
const factory = await client.readContract({ ...query, functionName: "factory" });
assert.equal(getAddress(factory), getAddress(manifest.factory));

if (process.argv[2]) {
  const listing = await client.readContract({ ...query, functionName: "getListing", args: [BigInt(process.argv[2])] });
  assert.equal(listing.listingId, BigInt(process.argv[2]));
  const tokenAbi = parseAbi([
    "function ownerOf(uint256) view returns (address)",
    "function getApproved(uint256) view returns (address)",
    "function isApprovedForAll(address,address) view returns (bool)",
    "function ownershipVersion(uint256) view returns (uint256)",
  ]);
  const token = { address: listing.collection, abi: tokenAbi, blockNumber };
  const [owner, approval, operatorApproval, version, registered, paused] = await Promise.all([
    client.readContract({ ...token, functionName: "ownerOf", args: [listing.tokenId] }),
    client.readContract({ ...token, functionName: "getApproved", args: [listing.tokenId] }),
    client.readContract({ ...token, functionName: "isApprovedForAll", args: [listing.seller, manifest.marketplace] }),
    client.readContract({ ...token, functionName: "ownershipVersion", args: [listing.tokenId] }),
    client.readContract({ address: factory, blockNumber, abi: parseAbi(["function isRegisteredCollection(address) view returns (bool)"]),
      functionName: "isRegisteredCollection", args: [listing.collection] }),
    client.readContract({ ...query, functionName: "paused" }),
  ]);
  const approved = getAddress(approval) === getAddress(manifest.marketplace) || operatorApproval;
  console.log(JSON.stringify({
    blockNumber: String(blockNumber), listingId: String(listing.listingId), tokenId: String(listing.tokenId),
    collection: listing.collection, seller: listing.seller, owner, priceWei: String(listing.price),
    active: listing.active, approved, executable: registered && !paused && listing.active && approved &&
      getAddress(owner) === getAddress(listing.seller) && version === listing.ownershipVersion,
  }));
}
