import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { decodeFunctionData, encodeAbiParameters, encodeEventTopics, encodeFunctionResult, parseAbi, parseEther } from "viem";

const playwright = process.env.PLAYWRIGHT_CORE_PATH;
const { chromium } = await import(playwright ? pathToFileURL(resolve(playwright)).href : "playwright-core");
const origin = process.env.TROVE_TEST_URL ?? "http://localhost:3091";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname), "This fixture requires local TROVE");
const rpcUrl = process.env.NEXT_PUBLIC_TROVE_SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";
const manifest = JSON.parse(await readFile(new URL("../backend/packages/contracts/deployments/11155111.json", import.meta.url)));
const { marketplace, factory } = manifest;
const seller = "0x0000000000000000000000000000000000000002";
const buyer = "0x0000000000000000000000000000000000000003";
const collection = "0x0000000000000000000000000000000000000004";
const id = "character-vault-sunband";
const priceWei = parseEther("0.001");
const hash = "0x" + "11".repeat(32);
const blockHash = "0x" + "22".repeat(32);
const short = (account) => account.slice(0, 6) + "…" + account.slice(-4);
const config = { chainId: 11155111, marketplace, collectionFactory: factory };
const abi = parseAbi([
  "struct Listing { uint256 listingId; address collection; uint256 tokenId; address seller; uint256 price; bool active; uint256 ownershipVersion; uint16 feeBps; address feeRecipient; uint256 createdAt; }",
  "function getListing(uint256 listingId) view returns (Listing)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function buyNFT(uint256 listingId, uint256 expectedPrice) payable",
  "event NFTSold(uint256 indexed listingId, address indexed buyer, address indexed seller, address collection, uint256 tokenId, uint256 price, uint256 marketplaceFee, uint256 royalty, address royaltyRecipient)",
]);
const envelope = (data) => ({ success: true, data, meta: {} });
const listing = {
  id: "listing", onChainListingId: "1", chainId: 11155111, marketplaceAddress: marketplace,
  sellerAddress: seller, priceWei: String(priceWei), status: "ACTIVE", executable: true,
  nft: { id: "sunband", creatorAddress: manifest.admin, collectionAddress: collection, tokenId: "1", ownerAddress: seller, name: "Sunband" },
};
const block = { number: "0xa", hash: blockHash, timestamp: "0x1", baseFeePerGas: "0x3b9aca00", transactions: [] };
const receipt = {
  from: buyer, to: marketplace, blockHash, blockNumber: block.number, transactionHash: hash, transactionIndex: "0x0",
  gasUsed: "0x186a0", cumulativeGasUsed: "0x186a0", effectiveGasPrice: "0x3b9aca00", status: "0x1", type: "0x2",
  logs: [{
    address: marketplace, blockNumber: block.number, blockHash, transactionHash: hash, transactionIndex: "0x0", logIndex: "0x0",
    topics: encodeEventTopics({ abi, eventName: "NFTSold", args: { listingId: 1n, buyer, seller } }),
    data: encodeAbiParameters(
      [{ type: "address" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "address" }],
      [collection, 1n, priceWei, 0n, 0n, seller],
    ),
  }],
};

let buyerTx;
let mined = false;
let indexed = false;
let signer = seller;
let logout = 0;
let connected = false;
let chainId = "0xaa36a7";
const errors = [];
const rpcMethods = [];
const browser = await chromium.launch({ executablePath: process.env.TROVE_BROWSER_EXECUTABLE, headless: true });
const page = await browser.newPage();
page.on("pageerror", (error) => errors.push(error.message));

try {
  await page.exposeFunction("requestWallet", async (wallet, { method, params }) => {
    assert.equal(wallet, "Phantom", "Brave Wallet must not receive Phantom requests");
    if (method === "eth_chainId") return chainId;
    if (method === "wallet_switchEthereumChain") { chainId = params[0].chainId; return null; }
    if (method === "eth_requestAccounts") { connected = true; return [signer]; }
    if (method === "eth_accounts") return connected ? [signer] : [];
    if (method === "eth_sendTransaction") { buyerTx = params[0]; return hash; }
    throw new Error("Unexpected wallet request: " + method);
  });
  await page.addInitScript(() => {
    function provider(name) {
      const listeners = new Map();
      return {
        request: (input) => window.requestWallet(name, input),
        on: (event, callback) => listeners.set(event, callback),
        removeListener: (event, callback) => { if (listeners.get(event) === callback) listeners.delete(event); },
        emit: (event, payload) => listeners.get(event)?.(payload),
      };
    }
    const phantom = provider("Phantom");
    const brave = provider("Brave Wallet");
    window.phantom = { ethereum: phantom };
    window.ethereum = brave;
    window.emitWallet = phantom.emit;
    window.addEventListener("eip6963:requestProvider", () => {
      for (const [wallet, name, rdns] of [[brave, "Brave Wallet", "com.brave.wallet"], [phantom, "Phantom", "app.phantom"]]) {
        const uuid = name === "Phantom" ? "0f766a3e-a566-4a92-8412-8edc8407e35e" : "6aee0002-8565-40b7-bd3d-fe0c91a46e12";
        window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: { info: { uuid, name, rdns }, provider: wallet } }));
      }
    });
  });

  await page.route("**/api/catalog/" + id, (route) =>
    route.fulfill({ json: { publisher: manifest.admin, listing: indexed ? null : listing, owner: indexed ? buyer : seller } }));
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/blockchain/config")) return route.fulfill({ json: envelope(config) });
    if (path.endsWith("/auth/me") && !logout) return route.fulfill({ json: envelope({ walletAddress: seller, csrfToken: "fixture" }) });
    if (path.endsWith("/auth/me")) return route.fulfill({ status: 401, json: { success: false, error: { code: "UNAUTHENTICATED", message: "Sign in required" } } });
    if (path.endsWith("/auth/logout")) { logout++; return route.fulfill({ json: envelope({ loggedOut: true }) }); }
    if (path.includes("/transactions/")) return route.fulfill({ json: envelope({ hash, status: indexed ? "indexed" : "confirmed" }) });
    throw new Error("Unexpected backend request: " + path);
  });
  await page.route((url) => url.origin === new URL(rpcUrl).origin, async (route) => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const request = route.request().postDataJSON();
    const fixture = ({ id: rpcId, method, params }) => {
      rpcMethods.push(method);
      let result;
      if (method === "eth_chainId") result = "0xaa36a7";
      else if (method === "eth_getBalance") result = "0x" + parseEther("1").toString(16);
      else if (method === "eth_estimateGas") result = "0x186a0";
      else if (method === "eth_maxPriorityFeePerGas") result = "0x3b9aca00";
      else if (method === "eth_getBlockByNumber") result = mined ? block : { ...block, number: "0x9" };
      else if (method === "eth_blockNumber") result = mined ? block.number : "0x9";
      else if (method === "eth_getTransactionReceipt") result = mined ? receipt : null;
      else if (method === "eth_getTransactionByHash") result = buyerTx ? {
        hash, from: buyer, to: marketplace, input: buyerTx.data, value: buyerTx.value,
        gas: buyerTx.gas, maxFeePerGas: buyerTx.maxFeePerGas, maxPriorityFeePerGas: buyerTx.maxPriorityFeePerGas,
        nonce: "0x0", chainId: "0xaa36a7", type: "0x2",
        blockHash: mined ? blockHash : null, blockNumber: mined ? block.number : null,
        transactionIndex: mined ? "0x0" : null,
      } : null;
      else if (method === "eth_call") {
        const { functionName } = decodeFunctionData({ abi, data: params[0].data });
        if (functionName === "getListing") result = encodeFunctionResult({ abi, functionName, result: {
          listingId: 1n, collection, tokenId: 1n, seller, price: priceWei, active: !mined, ownershipVersion: 1n,
          feeBps: 250, feeRecipient: seller, createdAt: 1n,
        } });
        if (functionName === "ownerOf") result = encodeFunctionResult({ abi, functionName, result: mined ? buyer : seller });
        if (functionName === "buyNFT") result = "0x";
      }
      assert.notEqual(result, undefined, "Unexpected RPC method: " + method);
      return { jsonrpc: "2.0", id: rpcId, result };
    };
    await route.fulfill({ headers, json: Array.isArray(request) ? request.map(fixture) : fixture(request) });
  });

  const panel = page.getByRole("region", { name: "Sepolia listing" });
  await page.goto(origin + "/nft/" + id, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await panel.getByRole("button", { name: "Connect Wallet", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Connect a browser wallet" });
  await picker.getByRole("button", { name: "Brave Wallet", exact: true }).waitFor();
  await picker.getByRole("button", { name: "Phantom", exact: true }).click();
  await panel.getByText("Phantom · " + short(seller), { exact: true }).waitFor();
  await panel.getByRole("button", { name: "Switch to a Buyer Wallet" }).waitFor();
  assert.equal(buyerTx, undefined);

  signer = buyer;
  await page.evaluate((account) => window.emitWallet("accountsChanged", [account]), buyer);
  await panel.getByText("Phantom · " + short(buyer), { exact: true }).waitFor();

  chainId = "0x1";
  await page.evaluate(() => window.emitWallet("chainChanged", "0x1"));
  await panel.getByRole("button", { name: "Switch to Sepolia" }).click();
  await panel.getByRole("button", { name: "Buy Now" }).click();

  const review = page.getByRole("dialog", { name: "Buy Sunband" });
  await review.getByText("Estimated total", { exact: true }).waitFor();
  await review.getByText(buyer, { exact: true }).waitFor();
  assert.equal(logout, 1);

  signer = seller;
  await page.evaluate((account) => window.emitWallet("accountsChanged", [account]), seller);
  await review.waitFor({ state: "hidden" });
  await panel.getByRole("button", { name: "Switch to a Buyer Wallet" }).waitFor();
  assert.equal(buyerTx, undefined);
  signer = buyer;
  await page.evaluate((account) => window.emitWallet("accountsChanged", [account]), buyer);
  await panel.getByRole("button", { name: "Buy Now" }).click();
  await review.getByRole("button", { name: "Confirm purchase" }).click();
  await panel.getByRole("status").getByText("Purchase Pending", { exact: true }).waitFor();
  assert.equal(buyerTx.from.toLowerCase(), buyer);
  assert.equal(buyerTx.to.toLowerCase(), marketplace.toLowerCase());
  assert.equal(BigInt(buyerTx.value), priceWei);
  assert.deepEqual(decodeFunctionData({ abi, data: buyerTx.data }), { functionName: "buyNFT", args: [1n, priceWei] });

  await page.reload({ waitUntil: "domcontentloaded" });
  await panel.getByRole("status").getByText("Purchase Pending", { exact: true }).waitFor();
  mined = true;
  await panel.getByText("Purchase Successful · indexing", { exact: true }).waitFor({ timeout: 25_000 });
  await panel.getByText(short(buyer), { exact: true }).last().waitFor();
  indexed = true;
  await panel.getByText("Purchase finalized and indexed", { exact: true }).waitFor({ timeout: 25_000 });
  connected = false;
  await page.evaluate(() => window.emitWallet("accountsChanged", []));
  await panel.getByRole("button", { name: "Connect Wallet", exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS: Brave and Phantom discovery, seller block, account and network changes, seller logout, buyer calldata and receipt recovery after reload.");
} catch (error) {
  console.error("Browser alerts:", await page.getByRole("alert").allTextContents());
  console.error("Page errors:", errors);
  console.error("Checkout:", await page.getByRole("region", { name: "Sepolia listing" }).allTextContents());
  console.error("Recent RPC methods:", rpcMethods.slice(-24));
  throw error;
} finally {
  await browser.close();
}
