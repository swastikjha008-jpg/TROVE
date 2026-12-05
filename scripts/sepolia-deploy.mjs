import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, encodeDeployData, formatEther, getAddress, http, isAddress } from "viem";
import { sepolia } from "viem/chains";

const root = fileURLToPath(new URL("../", import.meta.url));
const port = 3101;
const origin = "http://localhost:" + port;
const manifestPath = resolve(root, "backend/packages/contracts/deployments/11155111.json");
const progressPath = resolve(root, ".qa/sepolia-deployment.json");
const rpc = process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";
const client = createPublicClient({ chain: sepolia, transport: http(rpc, { timeout: 12_000 }) });
const nonce = randomBytes(24).toString("hex");

async function loadJson(path, fallback) {
  try { return JSON.parse(await readFile(path, "utf8")); }
  catch (error) { if (error.code === "ENOENT" && fallback !== undefined) return fallback; throw error; }
}
async function saveJson(path, data) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path + ".tmp", JSON.stringify(data, null, 2) + "\n", "utf8");
  await rename(path + ".tmp", path);
}

const contracts = await Promise.all(["TroveCollectionFactory", "TroveMarketplace"].map(async (name) => {
  const path = resolve(root, "backend/packages/contracts/out", name + ".sol", name + ".json");
  const override = process.env.TROVE_CONTRACT_ARTIFACT_DIR;
  const artifact = await loadJson(override ? resolve(override, name === "TroveCollectionFactory" ? "Factory.json" : "Marketplace.json") : path);
  const bytecode = artifact.bytecode?.object;
  if (!/^0x[0-9a-f]+$/i.test(bytecode) || !Array.isArray(artifact.abi)) throw Error("Invalid Foundry artifact for " + name);
  return { name, abi: artifact.abi, bytecode };
}));
const deployment = await loadJson(manifestPath, null);
let progress = await loadJson(progressPath, { transactions: [], pending: null });
if (await client.getChainId() !== sepolia.id) throw Error("The RPC endpoint is not Ethereum Sepolia.");
let writing = false;

function nextDeployment(account) {
  if (deployment || progress.transactions.length >= contracts.length) throw Error("TROVE already has a completed Sepolia deployment.");
  const address = getAddress(account);
  if (progress.account && address !== progress.account) throw Error("Reconnect the wallet that started this deployment.");
  const step = progress.transactions.length;
  const contract = contracts[step];
  const args = step === 0 ? [] : [progress.transactions[0].address, address, address];
  return { name: contract.name, data: encodeDeployData({ abi: contract.abi, bytecode: contract.bytecode, args }) };
}

async function settlePending() {
  if (!progress.pending) return;
  const { hash } = progress.pending;
  let receipt;
  try { receipt = await client.getTransactionReceipt({ hash }); }
  catch (error) { if (error.name === "TransactionReceiptNotFoundError") return; throw error; }
  if (receipt.status !== "success") {
    const updated = { ...progress, pending: null };
    await saveJson(progressPath, updated);
    progress = updated;
    throw Error("The deployment transaction reverted. You can retry this step.");
  }
  const transaction = await client.getTransaction({ hash });
  const expected = nextDeployment(progress.account);
  if (!receipt.contractAddress || transaction.to !== null || getAddress(transaction.from) !== progress.account ||
      transaction.input.toLowerCase() !== expected.data.toLowerCase() || !await client.getCode({ address: receipt.contractAddress })) {
    throw Error("The receipt does not match the prepared TROVE contract deployment.");
  }
  const address = getAddress(receipt.contractAddress);
  const transactions = [...progress.transactions, { contract: expected.name, address, hash, block: Number(receipt.blockNumber) }];
  if (transactions.length === 2) {
    const abi = contracts[1].abi;
    const [factory, feeRecipient, owner, fee] = await Promise.all(
      ["factory", "feeRecipient", "owner", "marketplaceFeeBps"].map((functionName) => client.readContract({ address, abi, functionName })),
    );
    if (getAddress(factory) !== transactions[0].address || getAddress(feeRecipient) !== progress.account ||
        getAddress(owner) !== progress.account || Number(fee) !== 250) {
      throw Error("Deployment checks failed for the factory, owner, fee recipient, or fee.");
    }
    await saveJson(manifestPath, {
      chainId: sepolia.id, factory: transactions[0].address, marketplace: address,
      startBlock: transactions[0].block, feeRecipient: progress.account, admin: progress.account, transactions,
    });
    console.log("Confirmed both contracts. Saved", manifestPath);
  }
  const updated = { ...progress, transactions, pending: null };
  await saveJson(progressPath, updated);
  progress = updated;
}

async function input(req) {
  let data = "";
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 2048) throw Error("Request is too large.");
  }
  return JSON.parse(data);
}

const page = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TROVE Sepolia deployment</title>
<style>
:root{color-scheme:dark;background:#0c0b13;color:#f5f3fb;font:16px/1.6 system-ui}
main{max-width:640px;margin:9vh auto;padding:2rem;border:1px solid #3a2c55;border-radius:18px;background:#171320}
h1{line-height:1.13;font-size:clamp(2rem,6vw,3rem);margin:.4em 0}.tag{color:#c9afff}button{font:inherit;background:#b99afa;border:0;border-radius:9px;color:#160f24;padding:.75em 1em;cursor:pointer;font-weight:700}
button:disabled{opacity:.55;cursor:default}li,[role=status]{overflow-wrap:anywhere}a{color:#ceb4ff}
@media(max-width:700px){main{margin:1rem;padding:1.35rem}}
</style>
<main><p class="tag">Ethereum Sepolia · Chain 11155111</p><h1>Deploy TROVE</h1>
<p>Phantom will ask you to approve two transactions, one for the collection factory and one for the marketplace. The wallet you connect will be the marketplace administrator and fee recipient.</p>
<ol><li id="factory">Collection factory</li><li id="marketplace">Marketplace</li></ol>
<button type="button" id="approve">Connect Phantom</button>
<p id="status" role="status" aria-live="polite">Checking deployment progress…</p>
</main><script src="/deploy.js"></script></html>`;

const script = `
const approve = document.getElementById("approve");
const status = document.getElementById("status");
const token = ${JSON.stringify(nonce)};
const keys = ["factory", "marketplace"];
let wallet, account, timer, finalized = false;
const tell = (message) => { status.textContent = message; };
async function post(path, data = {}) {
  const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json", "x-trove-setup": token }, body: JSON.stringify(data) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
function show(state) {
  const labels = ["Collection factory", "Marketplace"];
  keys.forEach((id, index) => {
    const tx = state.transactions[index];
    const row = document.getElementById(id);
    row.replaceChildren(labels[index]);
    if (tx) {
      const link = document.createElement("a");
      link.href = "https://sepolia.etherscan.io/address/" + tx.address;
      link.textContent = tx.address;
      row.append(" · confirmed · ", link);
    }
  });
  finalized = state.transactions.length === 2;
  approve.disabled = finalized || !!state.pending;
  approve.textContent = finalized ? "Deployment confirmed" : account ? "Review " + labels[state.transactions.length].toLowerCase() + " deployment" : "Connect Phantom";
  if (finalized) tell("Both transactions are confirmed. Return to Codex so the TROVE backend can switch to Sepolia.");
  else if (state.pending) {
    tell("Waiting for Sepolia confirmation · " + state.pending.hash);
    clearTimeout(timer);
    timer = setTimeout(refresh, 5500);
  } else tell(account ? "Connected · " + account + ". Review the next transaction in Phantom." : "Enable Testnet Mode and select Ethereum Sepolia in Phantom.");
}
async function refresh() {
  try { show(await post("/state")); }
  catch (error) { tell(error.message); approve.disabled = finalized; clearTimeout(timer); timer = setTimeout(refresh, 8000); }
}
approve.addEventListener("click", async () => {
  approve.disabled = true;
  try {
    if (!account) {
      wallet = window.phantom?.ethereum || (window.ethereum?.isPhantom ? window.ethereum : null);
      if (!wallet) throw new Error("Open this page in the browser where your Phantom extension is enabled.");
      await wallet.request({ method: "eth_requestAccounts" });
      if (Number(await wallet.request({ method: "eth_chainId" })) !== 11155111) {
        throw new Error("In Phantom, open Developer Settings, enable Testnet Mode, and choose Ethereum Sepolia.");
      }
      [account] = await wallet.request({ method: "eth_accounts" });
      if (!account) throw new Error("Choose a funded Sepolia account in Phantom.");
      await refresh();
      return;
    }
    if (Number(await wallet.request({ method: "eth_chainId" })) !== 11155111) throw new Error("Switch Phantom back to Ethereum Sepolia.");
    const [active] = await wallet.request({ method: "eth_accounts" });
    if (active?.toLowerCase() !== account.toLowerCase()) throw new Error("Switch back to the wallet that started this deployment.");
    const plan = await post("/prepare", { account });
    tell("Approve " + plan.name + " in Phantom. Estimated gas fee: " + plan.fee + " Sepolia ETH.");
    const hash = await wallet.request({ method: "eth_sendTransaction", params: [{ from: account, data: plan.data, value: "0x0" }] });
    tell("Submitted · " + hash);
    try { await post("/record", { account, hash }); }
    catch (error) { tell("Transaction submitted · " + hash + ". Send this hash to Codex if progress does not update."); return; }
    await refresh();
  } catch (error) { tell(error.message); approve.disabled = finalized; }
});
void refresh();
`;

function respond(res, code, content, type = "application/json") {
  res.writeHead(code, {
    "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  });
  res.end(type === "application/json" ? JSON.stringify(content) : content);
}

const server = createServer(async (req, res) => {
  const path = req.url;
  if (req.method === "GET" && path === "/") return respond(res, 200, page, "text/html; charset=utf-8");
  if (req.method === "GET" && path === "/deploy.js") return respond(res, 200, script, "text/javascript; charset=utf-8");
  if (req.method !== "POST" || req.headers.origin !== origin || req.headers["x-trove-setup"] !== nonce) {
    return respond(res, 403, { error: "Open the deployment page at " + origin + "." });
  }
  if (writing) return respond(res, 409, { error: "A deployment check is running. Try again shortly." });
  writing = true;
  try {
    if (path === "/state") {
      await settlePending();
      return respond(res, 200, deployment ?? progress);
    }
    const body = await input(req);
    if (!isAddress(body.account)) throw Error("Select a valid Ethereum wallet.");
    const account = getAddress(body.account);
    const plan = nextDeployment(account);
    if (path === "/prepare") {
      if (progress.pending) throw Error("Wait for the previous transaction to confirm.");
      const [gas, fees, funds] = await Promise.all([
        client.estimateGas({ account, data: plan.data }),
        client.estimateFeesPerGas(),
        client.getBalance({ address: account }),
      ]);
      const cost = gas * fees.maxFeePerGas;
      if (funds < cost) throw Error("The selected wallet needs more Sepolia ETH to deploy this contract.");
      return respond(res, 200, { ...plan, fee: formatEther(cost) });
    }
    if (path === "/record") {
      if (progress.pending || !/^0x[0-9a-fA-F]{64}$/.test(body.hash)) throw Error("Invalid or duplicate transaction.");
      const updated = { ...progress, account, pending: { hash: body.hash } };
      await saveJson(progressPath, updated);
      progress = updated;
      return respond(res, 200, progress);
    }
    return respond(res, 404, { error: "Unknown deployment action." });
  } catch (error) {
    return respond(res, 400, { error: error.shortMessage || error.message || "Deployment check failed." });
  } finally { writing = false; }
});
server.listen(port, "127.0.0.1", () => console.log("Phantom Sepolia deployment page:", origin));
